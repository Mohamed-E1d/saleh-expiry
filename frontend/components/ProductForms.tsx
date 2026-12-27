'use client';

import { useRef, useState, type FormEvent } from 'react';
import { ImagePlus, Percent, Trash2, TriangleAlert, X } from 'lucide-react';
import { api, type Batch, type Product, type SellResult } from '@/lib/api';
import { fmtDate, fmtNum } from '@/lib/format';
import { dateError, positiveNumberError, requiredError } from '@/lib/validate';
import {
  DateField,
  Field,
  FormError,
  Modal,
  Money,
  Num,
  ProductThumb,
  btnGhost,
  btnLime,
  btnSmallDanger,
  inputCls,
} from './ui';

const CATEGORIES = [
  'ألبان ومبرّدات',
  'مجمّدات',
  'مشروبات',
  'حلويات وسناكس',
  'معلّبات',
  'لحوم ودواجن',
  'خضار وفاكهة',
  'مخبوزات',
  'عناية شخصية',
  'منظفات',
  'أخرى',
];

const UNITS = ['علبة', 'قطعة', 'كيس', 'عبوة', 'زجاجة', 'كيلو', 'لتر', 'كرتونة', 'برطمان'];

type Done = (message: string) => void;

function errMessage(err: unknown): string {
  return err instanceof Error ? err.message : 'حصل خطأ — حاول تاني';
}

function FormActions({
  submitting,
  submitLabel,
  onClose,
  danger = false,
}: {
  submitting: boolean;
  submitLabel: string;
  onClose: () => void;
  danger?: boolean;
}) {
  return (
    <div className="mt-2 flex gap-3">
      <button
        type="submit"
        disabled={submitting}
        className={
          danger
            ? 'inline-flex flex-1 items-center justify-center gap-2 rounded-[14px] bg-red-600 px-6 py-3 font-bold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50'
            : `${btnLime} flex-1`
        }
      >
        {submitting ? 'جاري الحفظ…' : submitLabel}
      </button>
      <button type="button" onClick={onClose} disabled={submitting} className={btnGhost}>
        إلغاء
      </button>
    </div>
  );
}

/** تصغير الصورة في المتصفح: أقصى 800px وJPEG قبل الرفع */
async function resizeImageToDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  const url = URL.createObjectURL(file);
  try {
    const img = bitmap ?? (await loadImage(url));
    const scale = Math.min(1, 800 / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('مش قادر أجهّز الصورة — جرّب صورة تانية');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img as CanvasImageSource, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', 0.85);
  } finally {
    URL.revokeObjectURL(url);
    bitmap?.close?.();
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('الملف ده مش صورة صالحة — اختار صورة JPG أو PNG'));
    img.src = src;
  });
}

/**
 * صورة المنتج: رفع ملف مباشر (معاينة + تصغير + رفع لـ /uploads/image)
 * أو رابط خارجي بديل.
 */
function ProductImageField({
  name,
  imageUrl,
  onChange,
  onUploadingChange,
}: {
  name: string;
  imageUrl: string;
  onChange: (url: string) => void;
  onUploadingChange: (uploading: boolean) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setUploadError(null);
    if (!file.type.startsWith('image/')) {
      setUploadError('الملف ده مش صورة — اختار صورة JPG أو PNG');
      return;
    }
    setUploading(true);
    onUploadingChange(true);
    try {
      const dataUrl = await resizeImageToDataUrl(file);
      setPreview(dataUrl);
      const uploaded = await api.uploadImage(dataUrl);
      onChange(uploaded.url);
      setPreview(null);
    } catch (err) {
      setUploadError(errMessage(err));
      setPreview(null);
    } finally {
      setUploading(false);
      onUploadingChange(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  const shown = preview ?? (imageUrl.trim() || null);

  return (
    <div className="min-w-0">
      <span className="mb-1.5 block text-sm font-bold text-gray-700">صورة المنتج (اختياري)</span>
      <div className="flex items-center gap-3">
        <ProductThumb
          name={name}
          imageUrl={shown}
          className="h-16 w-16 rounded-[14px] text-2xl"
        />
        <div className="flex min-w-0 flex-wrap gap-2">
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-[10px] bg-brand-soft px-3.5 py-2 text-[13px] font-bold text-lime-800 transition hover:bg-lime-200 disabled:opacity-50"
          >
            <ImagePlus size={15} />
            {uploading ? 'جاري رفع الصورة…' : shown ? 'غيّر الصورة' : 'ارفع صورة من الجهاز'}
          </button>
          {shown && !uploading ? (
            <button
              type="button"
              onClick={() => {
                onChange('');
                setPreview(null);
              }}
              className={btnSmallDanger}
            >
              <X size={14} /> شيل الصورة
            </button>
          ) : null}
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          aria-label="اختيار صورة المنتج"
          onChange={(e) => handleFile(e.target.files?.[0])}
        />
      </div>
      <p className="mt-1.5 text-xs text-gray-400">
        الصورة بتتصغّر تلقائياً قبل الرفع. أو الصق رابط صورة خارجي بدل الرفع:
      </p>
      <input
        className={`${inputCls} num mt-1.5`}
        value={imageUrl.startsWith('/api/') ? '' : imageUrl}
        onChange={(e) => onChange(e.target.value)}
        placeholder="https://… (رابط خارجي بديل)"
        aria-label="رابط صورة خارجي"
        dir="ltr"
        style={{ textAlign: 'right' }}
      />
      {uploadError ? (
        <p className="mt-1 text-[13px] font-bold text-red-700" role="alert">
          {uploadError}
        </p>
      ) : null}
    </div>
  );
}

interface ProductDraft {
  name: string;
  category: string;
  unit: string;
  barcode: string;
  packUnit: string;
  unitsPerPack: string;
  packBarcode: string;
  imageUrl: string;
}

function ProductFields({
  draft,
  setDraft,
  errors,
  onUploadingChange,
}: {
  draft: ProductDraft;
  setDraft: (d: ProductDraft) => void;
  errors: Partial<Record<keyof ProductDraft, string | null>>;
  onUploadingChange: (uploading: boolean) => void;
}) {
  const set = (patch: Partial<ProductDraft>) => setDraft({ ...draft, ...patch });
  return (
    <>
      <Field label="اسم المنتج" required error={errors.name}>
        <input
          className={inputCls}
          value={draft.name}
          onChange={(e) => set({ name: e.target.value })}
          placeholder="مثال: لبن كامل الدسم 1 لتر"
          autoFocus
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="التصنيف" required error={errors.category}>
          <input
            className={inputCls}
            value={draft.category}
            onChange={(e) => set({ category: e.target.value })}
            placeholder="ألبان ومبرّدات"
            list="saleh-categories"
          />
          <datalist id="saleh-categories">
            {CATEGORIES.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Field>
        <Field label="الوحدة الأساسية" required error={errors.unit}>
          <input
            className={inputCls}
            value={draft.unit}
            onChange={(e) => set({ unit: e.target.value })}
            placeholder="علبة"
            list="saleh-units"
          />
          <datalist id="saleh-units">
            {UNITS.map((u) => (
              <option key={u} value={u} />
            ))}
          </datalist>
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="الكرتونة فيها كام وحدة؟ (اختياري)" hint="مثال: 12 — عشان تدخل بالكرتونة وتتحسب بالعبوة">
          <input className={inputCls} value={draft.unitsPerPack} onChange={(e) => set({ unitsPerPack: e.target.value })} type="number" min="1" step="any" inputMode="decimal" placeholder="12" />
        </Field>
        <Field label="اسم وحدة التعبئة (اختياري)">
          <input className={inputCls} value={draft.packUnit} onChange={(e) => set({ packUnit: e.target.value })} placeholder="كرتونة" />
        </Field>
      </div>
      <Field
        label="الباركود (اختياري)"
        hint="لو كتبته هتقدر تدوّر على المنتج بمسح أو كتابة الباركود"
      >
        <input
          className={`${inputCls} num`}
          value={draft.barcode}
          onChange={(e) => set({ barcode: e.target.value })}
          inputMode="numeric"
          placeholder="6221234567890"
        />
      </Field>
      <Field label="باركود الكرتونة (اختياري)" hint="مختلف عن باركود العبوة — مسحه بيحرّك كرتونة كاملة">
        <input className={`${inputCls} num`} value={draft.packBarcode} onChange={(e) => set({ packBarcode: e.target.value })} inputMode="numeric" placeholder="6221234567891" />
      </Field>
      <ProductImageField
        name={draft.name}
        imageUrl={draft.imageUrl}
        onChange={(url) => set({ imageUrl: url })}
        onUploadingChange={onUploadingChange}
      />
    </>
  );
}

function validateProduct(draft: ProductDraft) {
  return {
    name: requiredError(draft.name, 'اسم المنتج'),
    category: requiredError(draft.category, 'التصنيف'),
    unit: requiredError(draft.unit, 'وحدة القياس'),
  };
}

export function ProductFormModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (product: Product) => void;
}) {
  const [draft, setDraft] = useState<ProductDraft>({
    name: '',
    category: '',
    unit: '',
    barcode: '',
    packUnit: '',
    unitsPerPack: '',
    packBarcode: '',
    imageUrl: '',
  });
  const [errors, setErrors] = useState<ReturnType<typeof validateProduct>>({
    name: null,
    category: null,
    unit: null,
  });
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const errs = validateProduct(draft);
    setErrors(errs);
    if (Object.values(errs).some(Boolean)) return;
    setSubmitting(true);
    setError(null);
    try {
      const product = await api.createProduct({
        name: draft.name.trim(),
        category: draft.category.trim(),
        unit: draft.unit.trim(),
        ...(draft.barcode.trim() ? { barcode: draft.barcode.trim() } : {}),
        ...(draft.unitsPerPack.trim() ? { unitsPerPack: Number(draft.unitsPerPack), packUnit: draft.packUnit.trim() || 'كرتونة' } : {}),
        ...(draft.packBarcode.trim() ? { packBarcode: draft.packBarcode.trim() } : {}),
        ...(draft.imageUrl.trim() ? { imageUrl: draft.imageUrl.trim() } : {}),
      });
      onCreated({ ...product, name: product?.name ?? draft.name.trim() });
    } catch (err) {
      setError(errMessage(err));
      setSubmitting(false);
    }
  }

  return (
    <Modal title="منتج جديد" onClose={onClose}>
      <p className="mb-4 text-sm leading-7 text-gray-500">
        سجّل المنتج، وبعدها على طول هنفتح لك فورم أول دفعة بتاريخ انتهائها.
      </p>
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <ProductFields
          draft={draft}
          setDraft={setDraft}
          errors={errors}
          onUploadingChange={setUploading}
        />
        <FormError message={error} />
        <FormActions
          submitting={submitting || uploading}
          submitLabel="سجّل المنتج وضيف أول دفعة"
          onClose={onClose}
        />
      </form>
    </Modal>
  );
}

export function EditProductModal({
  product,
  onClose,
  onDone,
}: {
  product: Product;
  onClose: () => void;
  onDone: Done;
}) {
  const [draft, setDraft] = useState<ProductDraft>({
    name: product.name,
    category: product.category,
    unit: product.unit,
    barcode: product.barcode ?? '',
    packUnit: product.packUnit ?? '',
    unitsPerPack: product.unitsPerPack ? String(product.unitsPerPack) : '',
    packBarcode: product.packBarcode ?? '',
    imageUrl: product.imageUrl ?? '',
  });
  const [errors, setErrors] = useState<ReturnType<typeof validateProduct>>({
    name: null,
    category: null,
    unit: null,
  });
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const errs = validateProduct(draft);
    setErrors(errs);
    if (Object.values(errs).some(Boolean)) return;
    setSubmitting(true);
    setError(null);
    try {
      await api.updateProduct(product.id, {
        name: draft.name.trim(),
        category: draft.category.trim(),
        unit: draft.unit.trim(),
        barcode: draft.barcode.trim() || null,
        packUnit: draft.packUnit.trim() || null,
        unitsPerPack: draft.unitsPerPack.trim() ? Number(draft.unitsPerPack) : null,
        packBarcode: draft.packBarcode.trim() || null,
        imageUrl: draft.imageUrl.trim() || null,
      });
      onDone(`اتعدّل المنتج «${draft.name.trim()}»`);
    } catch (err) {
      setError(errMessage(err));
      setSubmitting(false);
    }
  }

  return (
    <Modal title="تعديل المنتج" onClose={onClose}>
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <ProductFields
          draft={draft}
          setDraft={setDraft}
          errors={errors}
          onUploadingChange={setUploading}
        />
        <FormError message={error} />
        <FormActions
          submitting={submitting || uploading}
          submitLabel="احفظ التعديل"
          onClose={onClose}
        />
      </form>
    </Modal>
  );
}

export function DeleteProductModal({
  product,
  onClose,
  onDone,
}: {
  product: Product;
  onClose: () => void;
  onDone: Done;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await api.deleteProduct(product.id);
      onDone(`اتحذف المنتج «${product.name}» — حركاته لسه موجودة في السجل والتقارير`);
    } catch (err) {
      setError(errMessage(err));
      setSubmitting(false);
    }
  }

  return (
    <Modal title="حذف المنتج" onClose={onClose}>
      <div className="mb-5 flex gap-3 rounded-[13px] bg-red-50 px-4 py-3 text-sm leading-7 text-red-800">
        <Trash2 size={19} className="mt-1 flex-none" />
        <p>
          هتحذف «{product.name}» ودفعاته من القوائم والمتابعة. الحركات المسجّلة عليه (بيع وتلف
          ومرتجع) هتفضل موجودة في سجل الحركات والتقارير، فالأرقام القديمة مش هتتغيّر.
        </p>
      </div>
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <FormError message={error} />
        <FormActions
          submitting={submitting}
          submitLabel="أيوه، احذف المنتج"
          onClose={onClose}
          danger
        />
      </form>
    </Modal>
  );
}

interface BatchDraft {
  batchCode: string;
  qty: string;
  expiryDate: string;
  expiryText: string;
  productionDate: string;
  productionText: string;
  receivedDate: string;
  receivedText: string;
  supplierName: string;
  courierName: string;
  purchasePrice: string;
  salePrice: string;
  location: string;
  qtyUnit: 'base' | 'pack';
  priceUnit: 'base' | 'pack';
  unitsPerPack: string;
}

function BatchFields({
  draft,
  setDraft,
  errors,
  qtyLabel,
  detailsOpen = false,
  baseUnit = 'عبوة',
  packUnit = 'كرتونة',
  allowUnit = false,
}: {
  draft: BatchDraft;
  setDraft: (d: BatchDraft) => void;
  errors: Record<string, string | null>;
  qtyLabel: string;
  detailsOpen?: boolean;
  baseUnit?: string;
  packUnit?: string;
  allowUnit?: boolean;
}) {
  const set = (patch: Partial<BatchDraft>) => setDraft({ ...draft, ...patch });
  const hasDetailErrors = Boolean(
    errors.productionDate || errors.receivedDate || errors.purchasePrice || errors.salePrice,
  );
  return (
    <div className="flex flex-col gap-4">
      {/* الأساسي بس ظاهر: الانتهاء والكمية — استلام شحنة في ثواني */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="تاريخ الانتهاء" required error={errors.expiryDate} hint="DD/MM/YYYY أو اختار الشهر/السنة تحت">
          <DateField
            value={draft.expiryDate}
            ariaLabel="تاريخ الانتهاء"
            autoFocus
            onChange={(iso, raw) => set({ expiryDate: iso, expiryText: raw })}
          />
          <input
            type="month"
            aria-label="اختيار سريع: شهر وسنة الانتهاء"
            className={`${inputCls} num mt-2`}
            value={draft.expiryDate ? draft.expiryDate.slice(0, 7) : ''}
            onChange={(e) => {
              const [y, m] = e.target.value.split('-').map(Number);
              if (!y || !m) return;
              const lastDay = new Date(y, m, 0).getDate();
              const iso = `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
              set({ expiryDate: iso, expiryText: '' });
            }}
          />
        </Field>
        <Field label={qtyLabel} required error={errors.qty}>
          <input
            className={inputCls}
            value={draft.qty}
            onChange={(e) => set({ qty: e.target.value })}
            type="number"
            step="any"
            inputMode="decimal"
            placeholder="120"
          />
        </Field>
      </div>
      {allowUnit ? (
        <div className="rounded-[14px] border border-lime-200 bg-brand-soft/60 px-4 py-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="الكمية بـ">
              <select className={inputCls} value={draft.qtyUnit} onChange={(e) => set({ qtyUnit: e.target.value as 'base' | 'pack' })}>
                <option value="base">{baseUnit}</option>
                <option value="pack">{packUnit}</option>
              </select>
            </Field>
            <Field label="الأسعار لـ">
              <select className={inputCls} value={draft.priceUnit} onChange={(e) => set({ priceUnit: e.target.value as 'base' | 'pack' })}>
                <option value="base">{baseUnit} واحدة</option>
                <option value="pack">{packUnit} كاملة</option>
              </select>
            </Field>
            <Field label={`${packUnit} فيها كام ${baseUnit}؟`} error={errors.unitsPerPack}>
              <input className={inputCls} value={draft.unitsPerPack} onChange={(e) => set({ unitsPerPack: e.target.value })} type="number" min="1" step="any" inputMode="decimal" placeholder="12" />
            </Field>
          </div>
          {Number(draft.qty) > 0 && (draft.qtyUnit === 'base' || Number(draft.unitsPerPack) >= 1) ? (
            <p className="mt-2 text-sm font-bold leading-7 text-lime-800" role="status">
              معاينة: {fmtNum(Number(draft.qty))} {draft.qtyUnit === 'pack' ? packUnit : baseUnit}
              {draft.qtyUnit === 'pack' ? <> = {fmtNum(Number(draft.qty) * Number(draft.unitsPerPack))} {baseUnit}</> : null}
              {Number(draft.purchasePrice) > 0 ? (
                <> · قيمة الشراء {fmtNum((Number(draft.qty) * (draft.qtyUnit === 'pack' ? Number(draft.unitsPerPack) : 1) * Number(draft.purchasePrice)) / (draft.priceUnit === 'pack' ? Number(draft.unitsPerPack) || 1 : 1))} ج.م</>
              ) : null}
            </p>
          ) : null}
        </div>
      ) : null}
      <details open={detailsOpen || hasDetailErrors} className="rounded-[14px] border border-line bg-cream/60 px-4 py-3">
        <summary className="cursor-pointer font-bold text-pine">
          تفاصيل إضافية (اختياري) — كود الدفعة، الأسعار، المكان، المورد…
        </summary>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="كود الدفعة (اختياري)" error={errors.batchCode}>
            <input
              className={`${inputCls} num`}
              value={draft.batchCode}
              onChange={(e) => set({ batchCode: e.target.value })}
              placeholder="B-1042 — سيبه فاضي لو مفيش كود"
            />
          </Field>
          <Field label="المكان (اختياري)" error={errors.location} hint="الرف أو المخزن — الافتراضي «المحل»">
            <input
              className={inputCls}
              value={draft.location}
              onChange={(e) => set({ location: e.target.value })}
              placeholder="مثال: ثلاجة الألبان — رف 2"
            />
          </Field>
          <Field label="سعر الشراء (للوحدة، اختياري)" error={errors.purchasePrice}>
            <input
              className={inputCls}
              value={draft.purchasePrice}
              onChange={(e) => set({ purchasePrice: e.target.value })}
              type="number"
              step="any"
              inputMode="decimal"
              placeholder="15"
            />
          </Field>
          <Field label="سعر البيع (للوحدة، اختياري)" error={errors.salePrice}>
            <input
              className={inputCls}
              value={draft.salePrice}
              onChange={(e) => set({ salePrice: e.target.value })}
              type="number"
              step="any"
              inputMode="decimal"
              placeholder="20"
            />
          </Field>
          <Field label="تاريخ الإنتاج (اختياري)" error={errors.productionDate} hint="DD/MM/YYYY">
            <DateField
              value={draft.productionDate}
              ariaLabel="تاريخ الإنتاج"
              onChange={(iso, raw) => set({ productionDate: iso, productionText: raw })}
            />
          </Field>
          <Field label="تاريخ نزول الدفعة (اختياري)" error={errors.receivedDate} hint="DD/MM/YYYY">
            <DateField
              value={draft.receivedDate}
              ariaLabel="تاريخ نزول الدفعة"
              onChange={(iso, raw) => set({ receivedDate: iso, receivedText: raw })}
            />
          </Field>
          <Field label="الشركة الموردة (اختياري)" error={errors.supplierName}>
            <input
              className={inputCls}
              value={draft.supplierName}
              onChange={(e) => set({ supplierName: e.target.value })}
              placeholder="مثال: شركة النور للألبان"
            />
          </Field>
          <Field label="المندوب (اختياري)" error={errors.courierName}>
            <input
              className={inputCls}
              value={draft.courierName}
              onChange={(e) => set({ courierName: e.target.value })}
              placeholder="اسم المندوب اللي سلّم الدفعة"
            />
          </Field>
        </div>
      </details>
    </div>
  );
}

function validateBatch(draft: BatchDraft, qtyAllowZero = false) {
  const errors: Record<string, string | null> = {
    batchCode: null,
    qty: positiveNumberError(draft.qty, 'الكمية', { allowZero: qtyAllowZero }),
    expiryDate: dateError(draft.expiryDate, draft.expiryText, 'تاريخ الانتهاء'),
    productionDate: dateError(draft.productionDate, draft.productionText, 'تاريخ الإنتاج', false),
    receivedDate: dateError(draft.receivedDate, draft.receivedText, 'تاريخ نزول الدفعة', false),
    purchasePrice: draft.purchasePrice.trim() ? positiveNumberError(draft.purchasePrice, 'سعر الشراء', { allowZero: true }) : null,
    salePrice: draft.salePrice.trim() ? positiveNumberError(draft.salePrice, 'سعر البيع', { allowZero: true }) : null,
    location: null,
  };
  if ((draft.qtyUnit === 'pack' || draft.priceUnit === 'pack') && !(Number(draft.unitsPerPack) >= 1)) {
    errors.unitsPerPack = 'اكتب الكرتونة فيها كام عبوة عشان الحساب يبقى صح';
  }
  if (
    !errors.expiryDate &&
    !errors.productionDate &&
    draft.productionDate &&
    draft.expiryDate &&
    draft.productionDate > draft.expiryDate
  ) {
    errors.productionDate = 'تاريخ الإنتاج ما ينفعش يكون بعد تاريخ الانتهاء';
  }
  if (
    !errors.expiryDate &&
    !errors.receivedDate &&
    draft.receivedDate &&
    draft.expiryDate &&
    draft.receivedDate > draft.expiryDate
  ) {
    errors.receivedDate = 'تاريخ نزول الدفعة ما ينفعش يكون بعد تاريخ الانتهاء';
  }
  return errors;
}

export function BatchFormModal({
  products,
  initialProductId,
  onClose,
  onDone,
  onNeedProduct,
}: {
  products: Product[];
  initialProductId?: string;
  onClose: () => void;
  onDone: Done;
  onNeedProduct: () => void;
}) {
  const [productId, setProductId] = useState(
    initialProductId && products.some((p) => p.id === initialProductId)
      ? initialProductId
      : (products[0]?.id ?? ''),
  );
  const [draft, setDraft] = useState<BatchDraft>({
    batchCode: '',
    qty: '',
    expiryDate: '',
    expiryText: '',
    productionDate: '',
    productionText: '',
    receivedDate: '',
    receivedText: '',
    supplierName: '',
    courierName: '',
    purchasePrice: '',
    salePrice: '',
    location: '',
    qtyUnit: 'base',
    priceUnit: 'base',
    unitsPerPack: products.find((p) => p.id === initialProductId)?.unitsPerPack ? String(products.find((p) => p.id === initialProductId)?.unitsPerPack) : '',
  });
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const selectedProduct = products.find((p) => p.id === productId);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const errs = validateBatch(draft);
    if (!productId) errs.productId = 'اختار المنتج — مطلوب';
    setErrors(errs);
    if (Object.values(errs).some(Boolean)) return;
    setSubmitting(true);
    setError(null);
    try {
      await api.createBatch({
        productId,
        ...(draft.batchCode.trim() ? { batchCode: draft.batchCode.trim() } : {}),
        qty: Number(draft.qty),
        expiryDate: draft.expiryDate,
        ...(draft.productionDate ? { productionDate: draft.productionDate } : {}),
        ...(draft.receivedDate ? { receivedDate: draft.receivedDate } : {}),
        ...(draft.supplierName.trim() ? { supplierName: draft.supplierName.trim() } : {}),
        ...(draft.courierName.trim() ? { courierName: draft.courierName.trim() } : {}),
        purchasePrice: Number(draft.purchasePrice) || 0,
        salePrice: Number(draft.salePrice) || 0,
        location: draft.location.trim() || 'المحل',
        qtyUnit: draft.qtyUnit,
        priceUnit: draft.priceUnit,
        ...(draft.unitsPerPack.trim() ? { unitsPerPack: Number(draft.unitsPerPack) } : {}),
      });
      const product = products.find((p) => p.id === productId);
      onDone(`اتسجّلت دفعة${draft.batchCode.trim() ? ` ${draft.batchCode.trim()}` : ''} من «${product?.name ?? ''}»`);
    } catch (err) {
      setError(errMessage(err));
      setSubmitting(false);
    }
  }

  if (products.length === 0) {
    return (
      <Modal title="دفعة جديدة" onClose={onClose}>
        <p className="mb-5 leading-8 text-gray-600">
          لسه مفيش منتجات مسجّلة — سجّل المنتج الأول، وبعدين ضيف دفعاته بتواريخ انتهائها.
        </p>
        <button type="button" onClick={onNeedProduct} className={`${btnLime} w-full`}>
          سجّل منتج جديد
        </button>
      </Modal>
    );
  }

  return (
    <Modal title="دفعة جديدة" onClose={onClose}>
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <Field label="المنتج" required error={errors.productId}>
          <select
            className={inputCls}
            value={productId}
            onChange={(e) => {
              setProductId(e.target.value);
              const p = products.find((x) => x.id === e.target.value);
              setDraft({ ...draft, unitsPerPack: p?.unitsPerPack ? String(p.unitsPerPack) : draft.unitsPerPack });
            }}
            autoFocus={!initialProductId}
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} — {p.category}
              </option>
            ))}
          </select>
        </Field>
        <BatchFields draft={draft} setDraft={setDraft} errors={errors} qtyLabel="الكمية اللي وصلت" allowUnit baseUnit={selectedProduct?.unit ?? 'عبوة'} packUnit={selectedProduct?.packUnit ?? 'كرتونة'} />
        <FormError message={error} />
        <FormActions submitting={submitting} submitLabel="سجّل الدفعة" onClose={onClose} />
      </form>
    </Modal>
  );
}

export function EditBatchModal({
  batch,
  onClose,
  onDone,
}: {
  batch: Batch;
  onClose: () => void;
  onDone: Done;
}) {
  const [draft, setDraft] = useState<BatchDraft>({
    batchCode: batch.batchCode ?? '',
    qty: String(batch.qty),
    expiryDate: batch.expiryDate?.slice(0, 10) ?? '',
    expiryText: '',
    productionDate: batch.productionDate?.slice(0, 10) ?? '',
    productionText: '',
    receivedDate: batch.receivedDate?.slice(0, 10) ?? '',
    receivedText: '',
    supplierName: batch.supplierName ?? '',
    courierName: batch.courierName ?? '',
    purchasePrice: String(batch.purchasePrice),
    salePrice: String(batch.salePrice),
    location: batch.location ?? '',
    qtyUnit: 'base',
    priceUnit: 'base',
    unitsPerPack: batch.unitsPerPack ? String(batch.unitsPerPack) : '',
  });
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const errs = validateBatch(draft, true);
    setErrors(errs);
    if (Object.values(errs).some(Boolean)) return;
    setSubmitting(true);
    setError(null);
    try {
      await api.updateBatch(batch.id, {
        batchCode: draft.batchCode.trim(),
        qty: Number(draft.qty),
        expiryDate: draft.expiryDate,
        productionDate: draft.productionDate || null,
        receivedDate: draft.receivedDate || null,
        supplierName: draft.supplierName.trim(),
        courierName: draft.courierName.trim(),
        purchasePrice: Number(draft.purchasePrice) || 0,
        salePrice: Number(draft.salePrice) || 0,
        location: draft.location.trim() || 'المحل',
      });
      onDone(`اتعدّلت دفعة${draft.batchCode.trim() ? ` ${draft.batchCode.trim()}` : ''} من «${batch.productName}»`);
    } catch (err) {
      setError(errMessage(err));
      setSubmitting(false);
    }
  }

  return (
    <Modal title="تعديل الدفعة" onClose={onClose}>
      <p className="mb-4 text-sm leading-7 text-gray-500">
        {batch.productName}{batch.batchCode ? <> — دفعة <Num>{batch.batchCode}</Num></> : null}
      </p>
      <div className="mb-4 flex gap-2.5 rounded-[13px] border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-bold leading-7 text-amber-800">
        <TriangleAlert size={18} className="mt-1 flex-none" />
        <p>خد بالك: تعديل الكمية أو تاريخ الانتهاء بيتسجّل في سجل الحركات كتسوية، مش بيعدي بصمت.</p>
      </div>
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <BatchFields draft={draft} setDraft={setDraft} errors={errors} qtyLabel={`الكمية المتبقية (${batch.unit})`} detailsOpen baseUnit={batch.unit} packUnit={batch.packUnit ?? 'كرتونة'} />
        <FormError message={error} />
        <FormActions submitting={submitting} submitLabel="احفظ التعديل" onClose={onClose} />
      </form>
    </Modal>
  );
}

/** بيع على مستوى المنتج — الخصم FEFO تلقائي من الأقرب انتهاءً، وبنعرض التوزيع بعد التنفيذ */
export function SellProductModal({
  product,
  totalQty,
  onClose,
  onDone,
}: {
  product: Product;
  totalQty?: number;
  onClose: () => void;
  onDone: Done;
}) {
  const [qty, setQty] = useState('');
  const [qtyUnit, setQtyUnit] = useState<'base' | 'pack'>('base');
  const [note, setNote] = useState('');
  const [qtyError, setQtyError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SellResult | null>(null);

  const available = totalQty ?? product.totalQty;

  async function submit(e: FormEvent) {
    e.preventDefault();
    let err = positiveNumberError(qty, 'كمية البيع');
    const qtyBase = Number(qty) * (qtyUnit === 'pack' ? product.unitsPerPack ?? 1 : 1);
    if (!err && qtyUnit === 'pack' && !product.unitsPerPack) err = 'حدد الكرتونة فيها كام عبوة في المنتج الأول';
    if (!err && available !== undefined && qtyBase > available) {
      err = `الكمية أكبر من المتاح — المتبقي من «${product.name}» هو ${fmtNum(available)} ${product.unit} بس`;
    }
    setQtyError(err);
    if (err) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.sellProduct(product.id, {
        qty: Number(qty),
        qtyUnit,
        ...(note.trim() ? { note: note.trim() } : {}),
      });
      setResult(res);
    } catch (err2) {
      setError(errMessage(err2));
    } finally {
      setSubmitting(false);
    }
  }

  function finish() {
    onDone(
      `اتباع ${fmtNum(result?.totalQty ?? Number(qty))} ${product.unit} من «${product.name}» — اتخصم تلقائياً من الأقرب انتهاءً (FEFO)`,
    );
  }

  return (
    <Modal title={`بيع — ${product.name}`} onClose={result ? finish : onClose}>
      {result ? (
        <div>
          <div className="mb-4 rounded-[13px] border border-lime-200 bg-brand-soft px-4 py-3 text-sm font-bold leading-7 text-lime-800">
            اتخصم <Num>{fmtNum(result.totalQty)}</Num> {product.unit} تلقائياً من الأقرب انتهاءً
            الأول (FEFO):
          </div>
          <ul className="flex flex-col gap-2.5">
            {(result.allocations ?? []).map((a) => (
              <li
                key={a.batchId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-[13px] bg-cream px-4 py-3 text-sm"
              >
                <span className="font-bold">
                  اتخصم <Num>{fmtNum(a.qty)}</Num> {product.unit} {a.batchCode ? <>من دفعة <Num>{a.batchCode}</Num></> : 'من دفعة من غير كود'}
                </span>
                <span className="text-gray-500">
                  تنتهي <Num>{fmtDate(a.expiryDate)}</Num> · باقي فيها{' '}
                  <Num>{fmtNum(a.remainingQty)}</Num>
                </span>
              </li>
            ))}
          </ul>
          <button type="button" onClick={finish} className={`${btnLime} mt-5 w-full`}>
            تمام
          </button>
        </div>
      ) : (
        <form noValidate onSubmit={submit} className="flex flex-col gap-4">
          <p className="text-sm leading-7 text-gray-500">
            اكتب الكمية بس — النظام هيخصمها تلقائياً من الدفعة الأقرب انتهاءً الأول (FEFO)، ولو
            خلصت يكمّل من اللي بعدها.
            {available !== undefined ? (
              <>
                {' '}
                المتاح دلوقتي: <Num>{fmtNum(available)}</Num> {product.unit}.
              </>
            ) : null}
          </p>
          {product.unitsPerPack ? (
            <Field label="البيع بـ">
              <select className={inputCls} value={qtyUnit} onChange={(e) => setQtyUnit(e.target.value as 'base' | 'pack')}>
                <option value="base">{product.unit}</option>
                <option value="pack">{product.packUnit ?? 'كرتونة'} ({fmtNum(product.unitsPerPack)} {product.unit})</option>
              </select>
            </Field>
          ) : null}
          <Field label="كمية البيع" required error={qtyError} hint={qtyUnit === 'pack' && Number(qty) > 0 ? `= ${fmtNum(Number(qty) * (product.unitsPerPack ?? 1))} ${product.unit}` : undefined}>
            <input
              className={inputCls}
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              type="number"
              step="any"
              inputMode="decimal"
              placeholder="10"
              autoFocus
            />
          </Field>
          <Field label="ملحوظة (اختياري)">
            <input
              className={inputCls}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="مثال: طلبية فرع الجيزة"
            />
          </Field>
          <FormError message={error} />
          <FormActions submitting={submitting} submitLabel="نفّذ البيع (FEFO)" onClose={onClose} />
        </form>
      )}
    </Modal>
  );
}

const MOVEMENT_TYPES = [
  { value: 'sale', label: 'بيع', hint: 'الكمية اللي اتباعت من الدفعة دي بالذات' },
  { value: 'waste', label: 'تلف', hint: 'الكمية اللي اتشالت تالفة أو منتهية' },
  { value: 'return', label: 'مرتجع للمورد', hint: 'الكمية اللي رجعت للمورد من الدفعة دي' },
  { value: 'adjustment', label: 'تسوية', hint: 'تصحيح جرد — اكتب الفرق بالزائد أو الناقص' },
] as const;

type MovementKind = (typeof MOVEMENT_TYPES)[number]['value'];

export function MovementFormModal({
  batch,
  initialType,
  onClose,
  onDone,
}: {
  batch: Batch;
  initialType?: MovementKind;
  onClose: () => void;
  onDone: Done;
}) {
  const [type, setType] = useState<MovementKind>(
    initialType ?? (batch.status === 'expired' ? 'waste' : 'sale'),
  );
  const [qty, setQty] = useState('');
  const [qtyUnit, setQtyUnit] = useState<'base' | 'pack'>('base');
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('');
  const [qtyError, setQtyError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const needsReason = type === 'waste' || type === 'return';

  async function submit(e: FormEvent) {
    e.preventDefault();
    let err: string | null = null;
    if (!qty.trim()) err = 'الكمية مطلوبة';
    else if (!Number.isFinite(Number(qty))) err = 'الكمية لازم تكون رقم';
    else if (type === 'adjustment' && Number(qty) === 0)
      err = 'التسوية بصفر مش هتغيّر حاجة — اكتب الفرق بالزائد أو الناقص';
    else if (type !== 'adjustment' && Number(qty) <= 0) err = 'الكمية لازم تكون أكبر من صفر';
    else if (type !== 'adjustment' && Number(qty) * (qtyUnit === 'pack' ? batch.unitsPerPack ?? 1 : 1) > batch.qty)
      err = `الكمية أكبر من المتبقي في الدفعة — المتبقي ${fmtNum(batch.qty)} ${batch.unit} بس`;
    setQtyError(err);
    if (err) return;
    setSubmitting(true);
    setError(null);
    try {
      await api.movement(batch.id, {
        type,
        qty: Number(qty),
        qtyUnit,
        ...(note.trim() ? { note: note.trim() } : {}),
        ...(needsReason && reason.trim() ? { reason: reason.trim() } : {}),
      });
      const label = MOVEMENT_TYPES.find((t) => t.value === type)?.label;
      onDone(`اتسجّل ${label} ${qty} ${batch.unit} من دفعة${batch.batchCode ? ` ${batch.batchCode}` : ''}`);
    } catch (err2) {
      setError(errMessage(err2));
      setSubmitting(false);
    }
  }

  return (
    <Modal title={type === 'waste' ? 'تسجيل تلف' : 'حركة على الدفعة'} onClose={onClose}>
      <p className="mb-5 text-sm leading-7 text-gray-500">
        {batch.productName}{batch.batchCode ? <> — دفعة <Num>{batch.batchCode}</Num></> : null}، متبقي{' '}
        <Num>{fmtNum(batch.qty)}</Num> {batch.unit}، تنتهي <Num>{fmtDate(batch.expiryDate)}</Num>.
        للبيع العادي استخدم زرار «بيع» على المنتج نفسه عشان الخصم يبقى FEFO تلقائي.
      </p>
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="نوع الحركة">
          {MOVEMENT_TYPES.map((t) => (
            <button
              key={t.value}
              type="button"
              role="radio"
              aria-checked={type === t.value}
              onClick={() => setType(t.value)}
              className={`rounded-xl px-3 py-3 font-bold transition ${
                type === t.value
                  ? 'bg-pine text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {batch.unitsPerPack ? (
          <Field label="الكمية بـ">
            <select className={inputCls} value={qtyUnit} onChange={(e) => setQtyUnit(e.target.value as 'base' | 'pack')}>
              <option value="base">{batch.unit}</option>
              <option value="pack">{batch.packUnit ?? 'كرتونة'} ({fmtNum(batch.unitsPerPack)} {batch.unit})</option>
            </select>
          </Field>
        ) : null}
        <Field
          label="الكمية"
          required
          error={qtyError}
          hint={qtyUnit === 'pack' && Number(qty) > 0 ? `= ${fmtNum(Number(qty) * (batch.unitsPerPack ?? 1))} ${batch.unit}` : MOVEMENT_TYPES.find((t) => t.value === type)?.hint}
        >
          <input
            className={inputCls}
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            type="number"
            step="any"
            inputMode="decimal"
            placeholder="10"
            autoFocus
          />
        </Field>
        {needsReason ? (
          <Field
            label={type === 'waste' ? 'سبب التلف (اختياري)' : 'سبب المرتجع (اختياري)'}
            hint="بيظهر في سجل الحركات والتقارير"
          >
            <input
              className={inputCls}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={
                type === 'waste' ? 'مثال: انتهت الصلاحية على الرف' : 'مثال: عبوات تالفة من المورد'
              }
            />
          </Field>
        ) : null}
        <Field label="ملحوظة (اختياري)">
          <input
            className={inputCls}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="مثال: اتباعت بعرض نهاية اليوم"
          />
        </Field>
        <FormError message={error} />
        <FormActions submitting={submitting} submitLabel="سجّل الحركة" onClose={onClose} />
      </form>
    </Modal>
  );
}

export function OfferFormModal({
  batch,
  onClose,
  onDone,
}: {
  batch: Batch;
  onClose: () => void;
  onDone: Done;
}) {
  const [discount, setDiscount] = useState(
    String(batch.offerDiscount ?? batch.discountSuggestion ?? 20),
  );
  const [discountError, setDiscountError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const discountNum = Number(discount);
  const discountValid =
    discount.trim() !== '' && Number.isFinite(discountNum) && discountNum >= 1 && discountNum <= 90;
  const priceAfter = discountValid ? batch.salePrice * (1 - discountNum / 100) : null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!discountValid) {
      setDiscountError(
        discount.trim() === ''
          ? 'نسبة الخصم مطلوبة — اكتب رقم من 1 لـ90'
          : `نسبة الخصم لازم تكون من 1 لـ90% — «${discount}» بره النطاق ده، فالعرض ما اتسجّلش`,
      );
      return;
    }
    setDiscountError(null);
    setSubmitting(true);
    setError(null);
    try {
      await api.offer(batch.id, discountNum);
      onDone(`اتسجّل عرض ${discount}% على دفعة${batch.batchCode ? ` ${batch.batchCode}` : ''} من «${batch.productName}»`);
    } catch (err) {
      setError(errMessage(err));
      setSubmitting(false);
    }
  }

  async function cancelOffer() {
    setCancelling(true);
    setError(null);
    try {
      await api.cancelOffer(batch.id);
      onDone(`اتلغى العرض الشغّال على دفعة${batch.batchCode ? ` ${batch.batchCode}` : ''} من «${batch.productName}»`);
    } catch (err) {
      setError(errMessage(err));
      setCancelling(false);
    }
  }

  return (
    <Modal title="عرض خصم على الدفعة" onClose={onClose}>
      <p className="mb-5 text-sm leading-7 text-gray-500">
        {batch.productName}{batch.batchCode ? <> — دفعة <Num>{batch.batchCode}</Num></> : null}، متبقي{' '}
        <Num>{fmtNum(batch.qty)}</Num> {batch.unit} بسعر <Money value={batch.salePrice} />، تنتهي{' '}
        <Num>{fmtDate(batch.expiryDate)}</Num>
        {batch.discountSuggestion ? (
          <>
            {' '}
            — النظام بيقترح <Num>{fmtNum(batch.discountSuggestion)}%</Num>
          </>
        ) : null}
        {batch.offerDiscount ? (
          <>
            {' '}
            — وفيه عرض شغّال دلوقتي <Num>{fmtNum(batch.offerDiscount)}%</Num>
          </>
        ) : null}
      </p>
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <Field
          label="نسبة الخصم %"
          required
          error={discountError}
          hint="من 1 لـ90%"
        >
          <input
            className={inputCls}
            value={discount}
            onChange={(e) => {
              setDiscount(e.target.value);
              setDiscountError(null);
            }}
            type="number"
            step="any"
            inputMode="decimal"
            autoFocus
          />
        </Field>
        {priceAfter !== null ? (
          <div className="flex items-center gap-2 rounded-[13px] bg-brand-soft px-4 py-3 text-sm font-bold text-lime-800">
            <Percent size={17} />
            السعر بعد العرض: <Money value={Math.round(priceAfter * 100) / 100} /> بدل{' '}
            <Money value={batch.salePrice} />
          </div>
        ) : null}
        <FormError message={error} />
        <FormActions
          submitting={submitting}
          submitLabel={batch.offerDiscount ? 'عدّل العرض' : 'فعّل العرض'}
          onClose={onClose}
        />
        {batch.offerDiscount ? (
          <button
            type="button"
            onClick={cancelOffer}
            disabled={cancelling || submitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-[14px] bg-red-50 px-6 py-3 font-bold text-red-700 transition hover:bg-red-100 disabled:opacity-50"
          >
            <X size={17} />
            {cancelling ? 'جاري إلغاء العرض…' : `إلغاء العرض الشغّال (${fmtNum(batch.offerDiscount)}%)`}
          </button>
        ) : null}
      </form>
    </Modal>
  );
}

export function DeleteBatchModal({
  batch,
  onClose,
  onDone,
}: {
  batch: Batch;
  onClose: () => void;
  onDone: Done;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await api.deleteBatch(batch.id);
      onDone(`اتحذفت دفعة${batch.batchCode ? ` ${batch.batchCode}` : ''} من «${batch.productName}» — حركاتها لسه في السجل`);
    } catch (err) {
      setError(errMessage(err));
      setSubmitting(false);
    }
  }

  return (
    <Modal title="حذف الدفعة" onClose={onClose}>
      <div className="mb-5 flex gap-3 rounded-[13px] bg-red-50 px-4 py-3 text-sm leading-7 text-red-800">
        <Trash2 size={19} className="mt-1 flex-none" />
        <p>
          هتحذف دفعة{batch.batchCode ? <> <Num>{batch.batchCode}</Num></> : null} من «{batch.productName}» من القوائم والمتابعة،
          وفيها متبقي <Num>{fmtNum(batch.qty)}</Num> {batch.unit}. حركاتها هتفضل في سجل الحركات
          والتقارير. لو الدفعة اتباعت أو تلفت، سجّلها بيع/تلف بدل الحذف عشان التقارير تفضل صح.
        </p>
      </div>
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <FormError message={error} />
        <FormActions
          submitting={submitting}
          submitLabel="أيوه، احذف الدفعة"
          onClose={onClose}
          danger
        />
      </form>
    </Modal>
  );
}
