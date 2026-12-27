'use client';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Barcode,
  BellOff,
  BellRing,
  MapPin,
  Pencil,
  Percent,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  TriangleAlert,
  X,
} from 'lucide-react';
import { api, type Batch, type BatchStatus, type Product } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import { daysLeftLabel, fmtDate, fmtNum, statusMeta } from '@/lib/format';
import {
  BatchFormModal,
  DeleteBatchModal,
  DeleteProductModal,
  EditBatchModal,
  EditProductModal,
  MovementFormModal,
  OfferFormModal,
  ProductFormModal,
  SellProductModal,
} from '@/components/ProductForms';
import {
  Chip,
  EmptyState,
  ErrorState,
  FormError,
  Money,
  Num,
  PageHeader,
  ProductThumb,
  Skeleton,
  SuccessNote,
  btnLime,
  btnPrimary,
  btnSmall,
  btnSmallDanger,
  btnSmallPlain,
} from '@/components/ui';

const STATUS_FILTERS: { value: '' | BatchStatus; label: string }[] = [
  { value: '', label: 'الكل' },
  { value: 'critical', label: 'حرج' },
  { value: 'soon', label: 'هينتهي قريب' },
  { value: 'expired', label: 'منتهي' },
  { value: 'ok', label: 'آمن' },
];

type ModalState =
  | { kind: 'movement'; batch: Batch; initialType?: 'sale' | 'waste' | 'adjustment' | 'return' }
  | { kind: 'product' }
  | { kind: 'batch'; productId?: string }
  | { kind: 'sell'; product: Product; totalQty?: number }
  | { kind: 'editProduct'; product: Product }
  | { kind: 'deleteProduct'; product: Product }
  | { kind: 'editBatch'; batch: Batch }
  | { kind: 'offer'; batch: Batch }
  | { kind: 'delete'; batch: Batch }
  | null;

interface ProductGroup {
  product: Product;
  batches: Batch[];
  totalQty: number;
}

function ProductsContent() {
  const searchParams = useSearchParams();
  const [searchInput, setSearchInput] = useState(() => searchParams.get('q') ?? '');
  const [query, setQuery] = useState(() => searchParams.get('q') ?? '');
  const [status, setStatus] = useState<'' | BatchStatus>(() => {
    const v = searchParams.get('status');
    return v === 'expired' || v === 'critical' || v === 'soon' || v === 'ok' ? v : '';
  });
  const [modal, setModal] = useState<ModalState>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  // منتج لسه متسجّل حالاً — بنضمّنه لقائمة فورم الدفعة حتى لو إعادة الجلب لسه ما وصلتش
  const [justCreated, setJustCreated] = useState<Product | null>(null);
  const openedFromLink = useRef(false);
  const [isDesktop, setIsDesktop] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setQuery(searchInput.trim()), 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  const batchesState = useApi(
    (signal) => api.batches({ status: status || undefined, q: query || undefined }, signal),
    [status, query],
  );
  const productsState = useApi(
    (signal) => api.products({ q: query || undefined }, signal),
    [query],
  );
  // قائمة كاملة لفورم الدفعة — البحث الحالي ما يخفيش منتجات من الاختيار
  const allProductsState = useApi((signal) => api.products({}, signal), []);

  useEffect(() => {
    if (!openedFromLink.current && searchParams.get('new') === 'batch') {
      openedFromLink.current = true;
      setModal({ kind: 'batch' });
    } else if (!openedFromLink.current && searchParams.get('new') === 'product') {
      openedFromLink.current = true;
      setModal({ kind: 'product' });
    }
  }, [searchParams]);

  const products = useMemo(() => {
    const list = productsState.data ?? [];
    if (justCreated && !list.some((p) => p.id === justCreated.id)) return [justCreated, ...list];
    return list;
  }, [productsState.data, justCreated]);

  const formProducts = useMemo(() => {
    const list = allProductsState.data ?? products;
    if (justCreated && !list.some((p) => p.id === justCreated.id)) return [justCreated, ...list];
    return list;
  }, [allProductsState.data, products, justCreated]);

  // FEFO: الأقرب انتهاءً الأول دايماً، والدفعات متجمّعة تحت منتجها
  const groups = useMemo<ProductGroup[]>(() => {
    const sorted = [...(batchesState.data ?? [])].sort((a, b) =>
      a.expiryDate.localeCompare(b.expiryDate),
    );
    const byProduct = new Map<string, ProductGroup>();
    for (const batch of sorted) {
      let group = byProduct.get(batch.productId);
      if (!group) {
        const known = products.find((p) => p.id === batch.productId);
        group = {
          product:
            known ??
            ({
              id: batch.productId,
              name: batch.productName,
              category: batch.category,
              unit: batch.unit,
              barcode: batch.barcode,
              imageUrl: batch.imageUrl,
            } satisfies Product),
          batches: [],
          totalQty: 0,
        };
        byProduct.set(batch.productId, group);
      }
      group.batches.push(batch);
      group.totalQty += batch.qty;
    }
    return [...byProduct.values()].sort((a, b) =>
      (a.batches[0]?.expiryDate ?? '').localeCompare(b.batches[0]?.expiryDate ?? ''),
    );
  }, [batchesState.data, products]);

  // منتجات من غير دفعات — من hasBatches/batchCount، ولو الباك ما بعتهمش بنستنتج من الدفعات غير المفلترة
  const noBatchProducts = useMemo(() => {
    if (status) return [];
    const withBatches = new Set((batchesState.data ?? []).map((b) => b.productId));
    return products.filter((p) => {
      if (withBatches.has(p.id)) return false;
      if (p.hasBatches !== undefined) return !p.hasBatches;
      if (p.batchCount !== undefined) return p.batchCount === 0;
      return !withBatches.has(p.id);
    });
  }, [products, batchesState.data, status]);

  const batches = batchesState.data ?? [];
  const firstUrgent = batches.find((b) => b.qty > 0 && (b.status === 'critical' || b.status === 'expired'));
  const loading = (batchesState.loading && !batchesState.data) || (productsState.loading && !productsState.data);
  const loadError = batchesState.error ?? productsState.error;
  const nothingAtAll = products.length === 0 && batches.length === 0;

  function done(message: string) {
    setModal(null);
    setSuccess(message);
    setActionError(null);
    batchesState.reload();
    productsState.reload();
    allProductsState.reload();
  }

  function productCreated(product: Product) {
    setJustCreated(product);
    setSuccess(`اتسجّل المنتج «${product.name}» — ضيف له أول دفعة دلوقتي`);
    productsState.reload();
    allProductsState.reload();
    // نفتح فورم الدفعة على طول والمنتج الجديد مختار
    setModal({ kind: 'batch', productId: product.id });
  }

  async function cancelOffer(batch: Batch) {
    setCancellingId(batch.id);
    setActionError(null);
    try {
      await api.cancelOffer(batch.id);
      setSuccess(`اتلغى العرض الشغّال على دفعة${batch.batchCode ? ` ${batch.batchCode}` : ''} من «${batch.productName}»`);
      batchesState.reload();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'حصل خطأ — حاول تاني');
    } finally {
      setCancellingId(null);
    }
  }

  async function unmute(batch: Batch) {
    setActionError(null);
    try {
      await api.muteBatchAlerts(batch.id, false);
      setSuccess(`اتلغى كتم تنبيهات دفعة${batch.batchCode ? ` ${batch.batchCode}` : ''} من «${batch.productName}»`);
      batchesState.reload();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'حصل خطأ — حاول تاني');
    }
  }

  function batchActions(batch: Batch) {
    return (
      <div className="flex flex-wrap gap-1.5">
        {batch.status !== 'expired' ? (
          <button type="button" onClick={() => setModal({ kind: 'offer', batch })} className={btnSmall}>
            <Percent size={14} />
            {batch.offerDiscount
              ? 'عدّل العرض'
              : batch.discountSuggestion
                ? `عرض ${fmtNum(batch.discountSuggestion)}%`
                : 'عرض خصم'}
          </button>
        ) : null}
        {batch.offerDiscount ? (
          <button
            type="button"
            onClick={() => cancelOffer(batch)}
            disabled={cancellingId === batch.id}
            className={btnSmallDanger}
          >
            <X size={14} /> {cancellingId === batch.id ? 'جاري الإلغاء…' : 'إلغاء العرض'}
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => setModal({ kind: 'movement', batch })}
          className={btnSmallPlain}
        >
          <ShoppingBag size={14} /> حركة
        </button>
        <button
          type="button"
          onClick={() => setModal({ kind: 'movement', batch, initialType: 'waste' })}
          className={btnSmallDanger}
        >
          <Trash2 size={14} /> تلف
        </button>
        {batch.alertsMuted ? (
          <button type="button" onClick={() => void unmute(batch)} className={btnSmall}>
            <BellRing size={14} /> فك الكتم
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => setModal({ kind: 'editBatch', batch })}
          className={btnSmallPlain}
        >
          <Pencil size={14} /> عدّل
        </button>
        <button
          type="button"
          onClick={() => setModal({ kind: 'delete', batch })}
          className={btnSmallDanger}
          aria-label={`حذف دفعة${batch.batchCode ? ` ${batch.batchCode}` : ''}`}
        >
          <Trash2 size={14} /> احذف
        </button>
      </div>
    );
  }

  function productHeader(group: ProductGroup) {
    const { product } = group;
    const nearest = product.nearestExpiry ?? group.batches[0]?.expiryDate;
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <ProductThumb name={product.name} imageUrl={product.imageUrl} />
          <div className="min-w-0">
            <h3 className="truncate font-bold text-pine">{product.name}</h3>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-gray-400">
              <span>{product.category}</span>
              {product.barcode ? (
                <span className="inline-flex items-center gap-1">
                  <Barcode size={13} /> <Num>{product.barcode}</Num>
                </span>
              ) : null}
              <span>
                <Num>{fmtNum(status ? group.batches.length : (product.batchCount ?? group.batches.length))}</Num>{' '}
                دفعة · متبقي{' '}
                <Num>{fmtNum(status ? group.totalQty : (product.totalQty ?? group.totalQty))}</Num>{' '}
                {product.unit}
                {product.unitsPerPack ? <> · تعادل <Num>{fmtNum(Math.round(((status ? group.totalQty : (product.totalQty ?? group.totalQty)) / product.unitsPerPack) * 100) / 100)}</Num> {product.packUnit ?? 'كرتونة'}</> : null}
              </span>
              {nearest ? (
                <span>
                  أقرب انتهاء <Num>{fmtDate(nearest)}</Num>
                </span>
              ) : null}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() =>
              setModal({ kind: 'sell', product, totalQty: product.totalQty ?? group.totalQty })
            }
            className="inline-flex items-center gap-1.5 rounded-[10px] bg-pine px-3.5 py-2 text-[13px] font-bold text-white transition hover:bg-pine-deep"
          >
            <ShoppingBag size={14} /> بيع
          </button>
          <button
            type="button"
            onClick={() => setModal({ kind: 'batch', productId: product.id })}
            className={btnSmall}
          >
            <Plus size={14} /> ضيف دفعة
          </button>
          <button
            type="button"
            onClick={() => setModal({ kind: 'editProduct', product })}
            className={btnSmallPlain}
          >
            <Pencil size={14} /> عدّل منتج
          </button>
          <button
            type="button"
            onClick={() => setModal({ kind: 'deleteProduct', product })}
            className={btnSmallDanger}
          >
            <Trash2 size={14} /> احذف منتج
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-w-0 overflow-x-clip">
      <PageHeader
        title="المنتجات والدفعات"
        sub="كل منتج ممكن يكون له كذا دفعة بتواريخ مختلفة — البيع من زرار «بيع» على المنتج بيخصم تلقائياً من الأقرب انتهاءً الأول (FEFO)"
        action={
          <div className="flex flex-wrap gap-2.5">
            <button type="button" onClick={() => setModal({ kind: 'product' })} className={btnPrimary}>
              <Plus size={18} /> منتج جديد
            </button>
            <button type="button" onClick={() => setModal({ kind: 'batch' })} className={btnLime}>
              <Plus size={18} /> دفعة جديدة
            </button>
          </div>
        }
      />

      {success ? <SuccessNote message={success} /> : null}
      {actionError ? (
        <div className="mb-4">
          <FormError message={actionError} />
        </div>
      ) : null}

      <div className="mb-4 flex flex-wrap items-center gap-2.5">
        <div className="relative min-w-0 flex-1 basis-56">
          <Search
            size={18}
            className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-gray-400"
          />
          <input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="دوّر بالاسم أو كود الدفعة، أو امسح/اكتب الباركود…"
            aria-label="بحث بالاسم أو كود الدفعة أو الباركود"
            className="w-full rounded-[13px] border border-transparent bg-white py-3.5 pl-4 pr-11 text-[15px] outline-none transition placeholder:text-gray-400 focus:border-brand focus:ring-2 focus:ring-brand/40"
          />
        </div>
        {STATUS_FILTERS.map((f) => (
          <button
            key={f.value || 'all'}
            type="button"
            onClick={() => setStatus(f.value)}
            aria-pressed={status === f.value}
            className={`rounded-full px-5 py-2.5 text-sm font-bold transition ${
              status === f.value ? 'bg-pine text-white' : 'bg-white text-gray-600 hover:bg-brand-soft'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex flex-col gap-3" role="status" aria-label="جاري التحميل">
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
        </div>
      ) : loadError && nothingAtAll ? (
        <ErrorState
          message={loadError}
          onRetry={() => {
            batchesState.reload();
            productsState.reload();
          }}
        />
      ) : nothingAtAll && !query && !status ? (
        <EmptyState
          title="لسه مفيش منتجات مسجّلة"
          sub="سجّل أول منتج وضيف دفعته بتاريخ انتهائها، وصالِح هيتابعها وينبّهك قبل ما تنتهي."
          action={
            <button type="button" onClick={() => setModal({ kind: 'product' })} className={btnLime}>
              <Plus size={18} /> سجّل أول منتج
            </button>
          }
        />
      ) : (
        <>
          {loadError ? (
            <div className="mb-4">
              <ErrorState
                message={loadError}
                onRetry={() => {
                  batchesState.reload();
                  productsState.reload();
                }}
              />
            </div>
          ) : null}

          {noBatchProducts.length > 0 ? (
            <section className="mb-4 rounded-[18px] border border-dashed border-amber-300 bg-amber-50/60 p-5">
              <h2 className="font-bold text-pine">منتجات لسه من غير دفعات</h2>
              <p className="mt-1 text-sm leading-7 text-gray-500">
                المنتجات دي متسجّلة بس لسه ما ضفتلهاش أي دفعة، فمش داخلة في متابعة الصلاحية
                والتنبيهات — ضيف أول دفعة بتاريخ انتهائها.
              </p>
              <div className="mt-4 flex flex-col gap-3">
                {noBatchProducts.map((product) => (
                  <div
                    key={product.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] bg-white px-4 py-3.5"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <ProductThumb name={product.name} imageUrl={product.imageUrl} />
                      <div className="min-w-0">
                        <h3 className="truncate font-bold">{product.name}</h3>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-gray-400">
                          <span>
                            {product.category} · {product.unit}
                          </span>
                          {product.barcode ? (
                            <span className="inline-flex items-center gap-1">
                              <Barcode size={13} /> <Num>{product.barcode}</Num>
                            </span>
                          ) : null}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setModal({ kind: 'batch', productId: product.id })}
                        className={btnSmall}
                      >
                        <Plus size={14} /> ضيف دفعة
                      </button>
                      <button
                        type="button"
                        onClick={() => setModal({ kind: 'editProduct', product })}
                        className={btnSmallPlain}
                      >
                        <Pencil size={14} /> عدّل
                      </button>
                      <button
                        type="button"
                        onClick={() => setModal({ kind: 'deleteProduct', product })}
                        className={btnSmallDanger}
                      >
                        <Trash2 size={14} /> احذف
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {groups.length === 0 ? (
            noBatchProducts.length === 0 ? (
              <EmptyState
                title={query || status ? 'مفيش نتائج مطابقة' : 'لسه مفيش دفعات مسجّلة'}
                sub={
                  query || status
                    ? 'جرّب كلمة بحث أو باركود تاني، أو غيّر فلتر الحالة.'
                    : 'ضيف أول دفعة لمنتج من المنتجات اللي فوق عشان تبدأ متابعة الصلاحية.'
                }
              />
            ) : null
          ) : (
            <div className="flex flex-col gap-4">
              {groups.map((group) => (
                <section key={group.product.id} className="min-w-0 overflow-hidden rounded-[18px] bg-white">
                  {productHeader(group)}

                  {/* جدول الديسكتوب */}
                  <div className="hidden overflow-x-auto lg:block" inert={!isDesktop} aria-hidden={!isDesktop}>
                    <table className="w-full border-collapse">
                      <thead>
                        <tr className="bg-cream text-right">
                          <th className="px-5 py-3 text-[13px] font-bold text-gray-500">الدفعة</th>
                          <th className="px-5 py-3 text-[13px] font-bold text-gray-500">المتبقي</th>
                          <th className="px-5 py-3 text-[13px] font-bold text-gray-500">تاريخ الانتهاء</th>
                          <th className="px-5 py-3 text-[13px] font-bold text-gray-500">الحالة</th>
                          <th className="px-5 py-3 text-[13px] font-bold text-gray-500">المكان والسعر</th>
                          <th className="px-5 py-3 text-[13px] font-bold text-gray-500">تصرّف</th>
                        </tr>
                      </thead>
                      <tbody>
                        {group.batches.map((batch) => {
                          const meta = statusMeta(batch.status);
                          return (
                            <tr key={batch.id} className="border-b border-line last:border-none">
                              <td className="px-5 py-3.5 font-bold">
                                {batch.batchCode ? <Num>{batch.batchCode}</Num> : <span className="text-gray-400">من غير كود</span>}
                                {batch.supplierName || batch.courierName || batch.receivedDate ? (
                                  <span className="mt-1 block text-xs font-normal leading-5 text-gray-400">
                                    {batch.receivedDate ? <>نزلت <Num>{fmtDate(batch.receivedDate)}</Num></> : null}
                                    {batch.supplierName ? <>{batch.receivedDate ? ' · ' : ''}{batch.supplierName}</> : null}
                                    {batch.courierName ? <> · مندوب {batch.courierName}</> : null}
                                  </span>
                                ) : null}
                                {batch.alertsMuted ? (
                                  <span className="mt-1 flex items-center gap-1 text-xs font-bold text-gray-400">
                                    <BellOff size={12} /> التنبيه مكتوم
                                  </span>
                                ) : null}
                              </td>
                              <td className="px-5 py-3.5">
                                <Num>{fmtNum(batch.qty)}</Num> {batch.unit}
                                <span className="block text-xs text-gray-400">
                                  من <Num>{fmtNum(batch.initialQty)}</Num>
                                </span>
                              </td>
                              <td className="px-5 py-3.5">
                                <Num>{fmtDate(batch.expiryDate)}</Num>
                                {batch.productionDate ? (
                                  <span className="block text-xs text-gray-400">
                                    إنتاج <Num>{fmtDate(batch.productionDate)}</Num>
                                  </span>
                                ) : null}
                              </td>
                              <td className="px-5 py-3.5">
                                <Chip className={meta.chip}>{daysLeftLabel(batch.daysLeft)}</Chip>
                                {batch.offerDiscount ? (
                                  <span className="mt-1 block text-xs font-bold text-lime-700">
                                    عرض <Num>{fmtNum(batch.offerDiscount)}%</Num> شغّال
                                  </span>
                                ) : null}
                              </td>
                              <td className="px-5 py-3.5 text-sm text-gray-500">
                                {batch.location ? (
                                  <span className="flex items-center gap-1">
                                    <MapPin size={13} /> {batch.location}
                                  </span>
                                ) : null}
                                <span className="block">
                                  سعر البيع <Money value={batch.salePrice} />
                                </span>
                              </td>
                              <td className="px-5 py-3.5">{batchActions(batch)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* كروت الموبايل والتابلت */}
                  <div className="flex flex-col gap-3 p-4 lg:hidden" inert={isDesktop} aria-hidden={isDesktop}>
                    {group.batches.map((batch) => {
                      const meta = statusMeta(batch.status);
                      return (
                        <article key={batch.id} className="min-w-0 rounded-[14px] bg-cream p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h4 className="font-bold">
                              {batch.batchCode ? <>دفعة <Num>{batch.batchCode}</Num></> : 'دفعة من غير كود'}
                            </h4>
                            <Chip className={meta.chip}>{daysLeftLabel(batch.daysLeft)}</Chip>
                          </div>
                          <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
                            <div>
                              <dt className="text-xs font-bold text-gray-400">تاريخ الانتهاء</dt>
                              <dd className="font-bold">
                                <Num>{fmtDate(batch.expiryDate)}</Num>
                              </dd>
                            </div>
                            <div>
                              <dt className="text-xs font-bold text-gray-400">المتبقي</dt>
                              <dd className="font-bold">
                                <Num>{fmtNum(batch.qty)}</Num> {batch.unit}
                                <span className="text-xs font-normal text-gray-400">
                                  {' '}
                                  من <Num>{fmtNum(batch.initialQty)}</Num>
                                </span>
                              </dd>
                            </div>
                            {batch.receivedDate ? (
                              <div>
                                <dt className="text-xs font-bold text-gray-400">تاريخ النزول</dt>
                                <dd>
                                  <Num>{fmtDate(batch.receivedDate)}</Num>
                                </dd>
                              </div>
                            ) : null}
                            {batch.supplierName ? (
                              <div>
                                <dt className="text-xs font-bold text-gray-400">الشركة الموردة</dt>
                                <dd>{batch.supplierName}</dd>
                              </div>
                            ) : null}
                            {batch.courierName ? (
                              <div>
                                <dt className="text-xs font-bold text-gray-400">المندوب</dt>
                                <dd>{batch.courierName}</dd>
                              </div>
                            ) : null}
                            {batch.productionDate ? (
                              <div>
                                <dt className="text-xs font-bold text-gray-400">تاريخ الإنتاج</dt>
                                <dd>
                                  <Num>{fmtDate(batch.productionDate)}</Num>
                                </dd>
                              </div>
                            ) : null}
                            <div>
                              <dt className="text-xs font-bold text-gray-400">سعر البيع</dt>
                              <dd>
                                <Money value={batch.salePrice} />
                              </dd>
                            </div>
                            {batch.location ? (
                              <div className="col-span-2">
                                <dt className="text-xs font-bold text-gray-400">المكان</dt>
                                <dd className="flex items-center gap-1">
                                  <MapPin size={13} /> {batch.location}
                                </dd>
                              </div>
                            ) : null}
                          </dl>
                          {batch.offerDiscount ? (
                            <p className="mt-2 text-xs font-bold text-lime-700">
                              عرض <Num>{fmtNum(batch.offerDiscount)}%</Num> شغّال على الدفعة دي
                            </p>
                          ) : null}
                          {batch.alertsMuted ? (
                            <p className="mt-2 flex items-center gap-1 text-xs font-bold text-gray-400">
                              <BellOff size={12} /> تنبيه الدفعة دي مكتوم
                            </p>
                          ) : null}
                          <div className="mt-3">{batchActions(batch)}</div>
                        </article>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}

          {firstUrgent ? (
            <div className="mt-4 flex items-start gap-2.5 rounded-[13px] border border-amber-200 bg-amber-50 px-4 py-3.5 text-sm font-bold leading-7 text-amber-800">
              <TriangleAlert size={19} className="mt-1 flex-none" />
              <p className="min-w-0">
                دفعة {firstUrgent.productName}
                {firstUrgent.batchCode ? <> <Num>{firstUrgent.batchCode}</Num></> : null}{' '}
                {firstUrgent.status === 'expired'
                  ? 'انتهت ولازم تتشال من الرف وتتسجّل تالف'
                  : `${daysLeftLabel(firstUrgent.daysLeft)} على انتهائها`}{' '}
                ولسه فيها <Num>{fmtNum(firstUrgent.qty)}</Num> {firstUrgent.unit} بقيمة معرّضة
                للخسارة <Money value={firstUrgent.atRiskValue} /> — العرض النهارده أرخص من رميها.
              </p>
            </div>
          ) : null}
        </>
      )}

      {modal?.kind === 'product' ? (
        <ProductFormModal onClose={() => setModal(null)} onCreated={productCreated} />
      ) : null}
      {modal?.kind === 'batch' ? (
        <BatchFormModal
          key={modal.productId ?? 'batch'}
          products={formProducts}
          initialProductId={modal.productId}
          onClose={() => setModal(null)}
          onDone={done}
          onNeedProduct={() => setModal({ kind: 'product' })}
        />
      ) : null}
      {modal?.kind === 'sell' ? (
        <SellProductModal
          product={modal.product}
          totalQty={modal.totalQty}
          onClose={() => setModal(null)}
          onDone={done}
        />
      ) : null}
      {modal?.kind === 'editProduct' ? (
        <EditProductModal product={modal.product} onClose={() => setModal(null)} onDone={done} />
      ) : null}
      {modal?.kind === 'deleteProduct' ? (
        <DeleteProductModal product={modal.product} onClose={() => setModal(null)} onDone={done} />
      ) : null}
      {modal?.kind === 'editBatch' ? (
        <EditBatchModal batch={modal.batch} onClose={() => setModal(null)} onDone={done} />
      ) : null}
      {modal?.kind === 'movement' ? (
        <MovementFormModal batch={modal.batch} initialType={modal.initialType} onClose={() => setModal(null)} onDone={done} />
      ) : null}
      {modal?.kind === 'offer' ? (
        <OfferFormModal batch={modal.batch} onClose={() => setModal(null)} onDone={done} />
      ) : null}
      {modal?.kind === 'delete' ? (
        <DeleteBatchModal batch={modal.batch} onClose={() => setModal(null)} onDone={done} />
      ) : null}
    </div>
  );
}

export default function ProductsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-64" />}>
      <ProductsContent />
    </Suspense>
  );
}
