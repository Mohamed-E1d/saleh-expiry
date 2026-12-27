'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Barcode, Camera } from 'lucide-react';
import { api, type Batch, type Product } from '@/lib/api';
import { fmtDate, fmtNum } from '@/lib/format';
import { Field, FormError, Modal, Num, btnLime, inputCls } from './ui';

type Kind = 'sale' | 'waste' | 'adjustment' | 'return';
const KINDS: { value: Kind; label: string }[] = [
  { value: 'sale', label: 'بيع' },
  { value: 'waste', label: 'تلف' },
  { value: 'adjustment', label: 'تسوية' },
  { value: 'return', label: 'مرتجع' },
];

/**
 * تسجيل حركة واحدة من الداشبورد: امسح/اكتب الباركود (أو اسم المنتج)،
 * اختار بيع/تلف/تسوية/مرتجع والكمية — البيع FEFO، والتلف على أقرب دفعة
 * (أو اختار دفعة تانية من القايمة).
 */
export function QuickMovementModal({
  onClose,
  onDone,
}: {
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const [code, setCode] = useState('');
  const [product, setProduct] = useState<Product | null>(null);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [batchId, setBatchId] = useState('');
  const [kind, setKind] = useState<Kind>('sale');
  const [qty, setQty] = useState('');
  const [qtyUnit, setQtyUnit] = useState<'base' | 'pack'>('base');
  const [reason, setReason] = useState('');
  const [searching, setSearching] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [scanning, setScanning] = useState(false);

  useEffect(
    () => () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    },
    [],
  );

  async function lookup(value: string) {
    const q = value.trim();
    if (!q) return;
    setSearching(true);
    setError(null);
    try {
      const [products, foundBatches] = await Promise.all([
        api.products({ q }),
        api.batches({ q }),
      ]);
      const exact =
        products.find((p) => (p.barcode ?? '') === q || (p.packBarcode ?? '') === q) ??
        (products.length === 1 ? products[0] : null);
      // مسح باركود الكرتونة يحرّك كرتونة كاملة تلقائيًا.
      if (exact && (exact.packBarcode ?? '') === q && q) {
        setQtyUnit('pack');
        setQty('1');
      } else {
        setQtyUnit('base');
      }
      if (!exact) {
        setProduct(null);
        setBatches([]);
        setError(
          products.length > 1
            ? 'فيه أكتر من منتج مطابق — اكتب الباركود كامل أو اسم أدق'
            : 'مش لاقي منتج بالباركود/الاسم ده — اتأكد إنه متسجل وله باركود',
        );
        return;
      }
      const own = foundBatches
        .filter((b) => b.productId === exact.id && b.qty > 0)
        .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
      setProduct(exact);
      setBatches(own);
      setBatchId(own[0]?.id ?? '');
      if (own.length === 0) setError('المنتج موجود بس مفيش دفعات فيها كمية متبقية');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'حصل خطأ — حاول تاني');
    } finally {
      setSearching(false);
    }
  }

  async function startCamera() {
    setCameraError(null);
    const Detector = (
      window as unknown as {
        BarcodeDetector?: new (opts?: object) => {
          detect: (source: CanvasImageSource) => Promise<{ rawValue: string }[]>;
        };
      }
    ).BarcodeDetector;
    if (!Detector || !navigator.mediaDevices?.getUserMedia) {
      setCameraError('المتصفح ده مش بيدعم مسح الكاميرا — اكتب الباركود أو امسحه بقارئ خارجي');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setScanning(true);
      const video = videoRef.current;
      if (!video) return;
      video.srcObject = stream;
      await video.play();
      const detector = new Detector({ formats: ['ean_13', 'ean_8', 'code_128', 'upc_a', 'upc_e'] });
      const tick = async () => {
        if (!streamRef.current) return;
        try {
          const codes = await detector.detect(video);
          if (codes[0]?.rawValue) {
            stopCamera();
            setCode(codes[0].rawValue);
            void lookup(codes[0].rawValue);
            return;
          }
        } catch {
          // كمّل المحاولة
        }
        requestAnimationFrame(tick);
      };
      void tick();
    } catch {
      setCameraError('مش قادر أفتح الكاميرا — اسمح بالإذن أو اكتب الباركود');
      setScanning(false);
    }
  }

  function stopCamera() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setScanning(false);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!product) {
      await lookup(code);
      return;
    }
    const amount = Number(qty);
    if (!qty.trim() || !Number.isFinite(amount) || amount === 0) {
      setError('اكتب كمية صحيحة');
      return;
    }
    if (kind !== 'adjustment' && amount < 0) {
      setError('الكمية لازم تكون أكبر من صفر');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      if (kind === 'sale') {
        await api.sellProduct(product.id, { qty: amount, qtyUnit });
      } else {
        if (!batchId) throw new Error('اختار الدفعة الأول');
        await api.movement(batchId, {
          type: kind,
          qty: amount,
          qtyUnit,
          ...(reason.trim() ? { reason: reason.trim() } : {}),
        });
      }
      const label = KINDS.find((k) => k.value === kind)?.label;
      onDone(`اتسجّل ${label} ${fmtNum(amount)} ${qtyUnit === 'pack' ? product.packUnit ?? 'كرتونة' : product.unit} من «${product.name}»`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'حصل خطأ — حاول تاني');
      setSubmitting(false);
    }
  }

  return (
    <Modal title="تسجيل حركة" onClose={onClose}>
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <Field label="الباركود أو اسم المنتج" required hint="امسح بالكاميرا أو اكتب واضغط بحث">
          <div className="flex gap-2">
            <input
              className={`${inputCls} num`}
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                setProduct(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void lookup(code);
                }
              }}
              placeholder="6221234567890"
              autoFocus
            />
            <button
              type="button"
              onClick={() => void lookup(code)}
              disabled={searching}
              className="inline-flex flex-none items-center gap-1.5 rounded-xl bg-pine px-4 font-bold text-white disabled:opacity-50"
            >
              <Barcode size={17} /> {searching ? 'بدوّر…' : 'بحث'}
            </button>
            <button
              type="button"
              onClick={() => (scanning ? stopCamera() : void startCamera())}
              className="inline-flex flex-none items-center gap-1.5 rounded-xl bg-brand-soft px-4 font-bold text-lime-800"
              aria-label="مسح الباركود بالكاميرا"
            >
              <Camera size={17} /> {scanning ? 'وقف' : 'كاميرا'}
            </button>
          </div>
        </Field>
        {scanning ? (
          // eslint-disable-next-line jsx-a11y/media-has-caption
          <video ref={videoRef} className="w-full rounded-[14px] bg-black" playsInline muted />
        ) : null}
        {cameraError ? <p className="text-[13px] font-bold text-amber-700">{cameraError}</p> : null}

        {product ? (
          <div className="rounded-[13px] bg-brand-soft px-4 py-3 text-sm font-bold text-lime-800">
            {product.name} — متبقي <Num>{fmtNum(product.totalQty ?? batches.reduce((a, b) => a + b.qty, 0))}</Num>{' '}
            {product.unit}
            {batches[0] ? (
              <>
                {' '}· أقرب انتهاء <Num>{fmtDate(batches[0].expiryDate)}</Num>
              </>
            ) : null}
          </div>
        ) : null}

        <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="نوع الحركة">
          {KINDS.map((k) => (
            <button
              key={k.value}
              type="button"
              role="radio"
              aria-checked={kind === k.value}
              onClick={() => setKind(k.value)}
              className={`rounded-xl px-2 py-3 font-bold transition ${
                kind === k.value ? 'bg-pine text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {k.label}
            </button>
          ))}
        </div>

        {product && kind !== 'sale' && batches.length > 0 ? (
          <Field label="الدفعة" hint="الافتراضي أقرب دفعة انتهاءً">
            <select className={inputCls} value={batchId} onChange={(e) => setBatchId(e.target.value)}>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.batchCode ?? 'من غير كود'} — متبقي {fmtNum(b.qty)} {b.unit} — تنتهي {fmtDate(b.expiryDate)}
                </option>
              ))}
            </select>
          </Field>
        ) : null}
        {kind === 'sale' && product ? (
          <p className="-mt-2 text-[13px] text-gray-500">البيع هيتخصم FEFO من الأقرب انتهاءً تلقائياً.</p>
        ) : null}

        {product?.unitsPerPack ? (
          <Field label="الكمية بـ">
            <select className={inputCls} value={qtyUnit} onChange={(e) => setQtyUnit(e.target.value as 'base' | 'pack')}>
              <option value="base">{product.unit}</option>
              <option value="pack">{product.packUnit ?? 'كرتونة'} ({fmtNum(product.unitsPerPack)} {product.unit})</option>
            </select>
          </Field>
        ) : null}
        <Field label="الكمية" required hint={qtyUnit === 'pack' && product && Number(qty) > 0 ? `= ${fmtNum(Number(qty) * (product.unitsPerPack ?? 1))} ${product.unit}` : undefined}>
          <input
            className={inputCls}
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            type="number"
            step="any"
            inputMode="decimal"
            placeholder="1"
          />
        </Field>
        {kind === 'waste' || kind === 'return' ? (
          <Field label="السبب (اختياري)">
            <input
              className={inputCls}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={kind === 'waste' ? 'مثال: عبوة تالفة على الرف' : 'مثال: رجعت للمورد'}
            />
          </Field>
        ) : null}
        <FormError message={error} />
        <button type="submit" disabled={submitting || searching} className={`${btnLime} w-full`}>
          {submitting ? 'جاري التسجيل…' : product ? 'سجّل الحركة' : 'دوّر على المنتج'}
        </button>
      </form>
    </Modal>
  );
}
