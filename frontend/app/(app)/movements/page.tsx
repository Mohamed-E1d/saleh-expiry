'use client';

import { useEffect, useState } from 'react';
import { Download, Search } from 'lucide-react';
import { api, type MovementType } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import { MOVEMENT_LABEL } from '@/lib/format';
import { MovementRow } from '@/components/MovementList';
import {
  Card,
  DateField,
  EmptyState,
  ErrorState,
  Field,
  FormError,
  Num,
  PageHeader,
  Skeleton,
  btnLime,
} from '@/components/ui';

const TYPE_FILTERS: { value: '' | MovementType; label: string }[] = [
  { value: '', label: 'الكل' },
  { value: 'inbound', label: MOVEMENT_LABEL.inbound },
  { value: 'sale', label: MOVEMENT_LABEL.sale },
  { value: 'waste', label: MOVEMENT_LABEL.waste },
  { value: 'return', label: MOVEMENT_LABEL.return },
  { value: 'adjustment', label: MOVEMENT_LABEL.adjustment },
];

export default function MovementsPage() {
  const [searchInput, setSearchInput] = useState('');
  const [query, setQuery] = useState('');
  const [type, setType] = useState<'' | MovementType>('');
  const [from, setFrom] = useState('');
  const [fromText, setFromText] = useState('');
  const [to, setTo] = useState('');
  const [toText, setToText] = useState('');

  useEffect(() => {
    const t = setTimeout(() => setQuery(searchInput.trim()), 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  const rangeError =
    from && to && from > to
      ? 'تاريخ «من» بعد تاريخ «إلى» — عدّل الفترة عشان النتائج تظهر'
      : (fromText && !from) || (toText && !to)
        ? 'اكتب التاريخ كامل بصيغة DD/MM/YYYY'
        : null;

  const filters = {
    type: type || undefined,
    q: query || undefined,
    from: !rangeError && from ? from : undefined,
    to: !rangeError && to ? to : undefined,
  };

  const { data, loading, error, reload } = useApi(
    (signal) => (rangeError ? Promise.resolve([]) : api.movements(filters, signal)),
    [type, query, filters.from, filters.to, rangeError],
  );

  const movements = data ?? [];
  const hasFilters = Boolean(type || query || from || to);

  return (
    <div className="min-w-0 overflow-x-clip">
      <PageHeader
        title="سجل الحركات"
        sub="كل اللي دخل واتباع وتلف ورجع للمورد واتسوّى — بالمنتج والدفعة والكمية والقيمة والسبب والوقت"
        action={
          <a href={api.movementsExportUrl(filters)} download className={btnLime}>
            <Download size={18} /> تصدير CSV
          </a>
        }
      />

      <Card className="mb-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="relative min-w-0 flex-1 basis-56">
            <Search
              size={18}
              className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-gray-400"
            />
            <input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="دوّر باسم المنتج أو كود الدفعة…"
              aria-label="بحث في الحركات"
              className="w-full rounded-[13px] border border-gray-200 bg-white py-3 pl-4 pr-11 text-[15px] outline-none transition placeholder:text-gray-400 focus:border-brand focus:ring-2 focus:ring-brand/40"
            />
          </div>
          <div className="w-full min-w-0 sm:w-44">
            <Field label="من تاريخ">
              <DateField
                value={from}
                ariaLabel="من تاريخ"
                onChange={(iso, raw) => {
                  setFrom(iso);
                  setFromText(raw);
                }}
              />
            </Field>
          </div>
          <div className="w-full min-w-0 sm:w-44">
            <Field label="إلى تاريخ">
              <DateField
                value={to}
                ariaLabel="إلى تاريخ"
                onChange={(iso, raw) => {
                  setTo(iso);
                  setToText(raw);
                }}
              />
            </Field>
          </div>
        </div>
        <div className="mt-3.5 flex flex-wrap gap-2">
          {TYPE_FILTERS.map((f) => (
            <button
              key={f.value || 'all'}
              type="button"
              onClick={() => setType(f.value)}
              aria-pressed={type === f.value}
              className={`rounded-full px-4 py-2 text-sm font-bold transition ${
                type === f.value ? 'bg-pine text-white' : 'bg-cream text-gray-600 hover:bg-brand-soft'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        {rangeError ? (
          <div className="mt-3">
            <FormError message={rangeError} />
          </div>
        ) : null}
      </Card>

      {loading && !data ? (
        <div className="flex flex-col gap-3" role="status" aria-label="جاري التحميل">
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
        </div>
      ) : error && !data ? (
        <ErrorState message={error} onRetry={reload} />
      ) : movements.length === 0 ? (
        <EmptyState
          title={hasFilters ? 'مفيش حركات مطابقة للفلاتر' : 'لسه مفيش حركات مسجّلة'}
          sub={
            hasFilters
              ? 'جرّب تغيّر النوع أو الفترة أو كلمة البحث.'
              : 'أول ما تسجّل دفعة أو بيع أو تلف أو مرتجع، الحركة هتظهر هنا وتقدر تصدّرها CSV.'
          }
        />
      ) : (
        <Card>
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[17px] font-bold text-pine">الحركات</h3>
            <p className="text-[13px] font-bold text-gray-400">
              <Num>{movements.length}</Num> حركة معروضة
            </p>
          </div>
          {error ? (
            <div className="mb-3">
              <ErrorState message={error} onRetry={reload} />
            </div>
          ) : null}
          <div>
            {movements.map((m, i) => (
              <MovementRow key={m.id ?? i} movement={m} />
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
