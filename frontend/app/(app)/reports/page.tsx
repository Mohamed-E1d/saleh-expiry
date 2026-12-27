'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ArrowLeft, CalendarClock, Download, History, Layers, Wallet } from 'lucide-react';
import { api, type ReportsData, type StatusReport } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import { MOVEMENT_LABEL, fmtNum, statusMeta } from '@/lib/format';
import { BatchRow } from '@/components/BatchList';
import { MovementRow } from '@/components/MovementList';
import {
  Card,
  Chip,
  DateField,
  Field,
  FormError,
  EmptyState,
  ErrorState,
  LoadingGrid,
  Money,
  Num,
  PageHeader,
  Skeleton,
  btnLime,
} from '@/components/ui';

const STATUS_ORDER = ['expired', 'critical', 'soon', 'ok'];
const STATUS_LABEL: Record<string, string> = {
  expired: 'منتهي',
  critical: 'حرج',
  soon: 'هينتهي قريب',
  ok: 'آمن',
};

function normalizeByStatus(byStatus: ReportsData['byStatus']): StatusReport[] {
  const rows: StatusReport[] = Array.isArray(byStatus)
    ? byStatus
    : Object.entries(byStatus ?? {}).map(([status, value]) =>
        typeof value === 'number'
          ? { status, batches: value }
          : { status, batches: value?.batches ?? 0, qty: value?.qty, atRiskValue: value?.atRiskValue },
      );
  return [...rows].sort(
    (a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status),
  );
}

function expiryNext30Count(value: ReportsData['expiryNext30']): number {
  if (typeof value === 'number') return value;
  if (Array.isArray(value)) {
    return value.reduce(
      (sum, item) => sum + ('count' in item && typeof item.count === 'number' ? item.count : 1),
      0,
    );
  }
  return 0;
}

export default function ReportsPage() {
  const [from, setFrom] = useState('');
  const [fromText, setFromText] = useState('');
  const [to, setTo] = useState('');
  const [toText, setToText] = useState('');

  const rangeError =
    from && to && from > to
      ? 'تاريخ «من» بعد تاريخ «إلى» — عدّل الفترة عشان التقرير يظهر'
      : (fromText && !from) || (toText && !to)
        ? 'اكتب التاريخ كامل بصيغة DD/MM/YYYY'
        : null;

  const filters = {
    from: !rangeError && from ? from : undefined,
    to: !rangeError && to ? to : undefined,
  };

  const { data, loading, error, reload } = useApi(
    (signal) => api.reports(filters, signal),
    [filters.from, filters.to],
  );

  const header = (
    <>
      <PageHeader
        title="التقارير"
        sub="فلوسك المحبوسة في منتجات قربت تنتهي، ومقسّمة بالتصنيف والحالة عشان تتصرّف بالأولوية"
        action={
          <div className="flex flex-wrap gap-2.5">
            <a href={api.movementsExportUrl(filters)} download className={btnLime}>
              <Download size={18} /> تصدير الحركات CSV
            </a>
            <Link
              href="/movements"
              className="inline-flex items-center justify-center gap-2 rounded-[14px] bg-white px-6 py-3 font-bold text-pine transition hover:bg-brand-soft"
            >
              سجل الحركات <ArrowLeft size={17} />
            </Link>
          </div>
        }
      />
      <Card className="mb-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-full min-w-0 sm:w-48">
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
          <div className="w-full min-w-0 sm:w-48">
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
          <p className="pb-3 text-[13px] leading-6 text-gray-400">
            الفترة بتتطبق على التقرير وتصدير الحركات. سيبها فاضية لكل الفترة.
          </p>
        </div>
        {rangeError ? (
          <div className="mt-3">
            <FormError message={rangeError} />
          </div>
        ) : null}
      </Card>
    </>
  );

  if (loading && !data) {
    return (
      <div className="min-w-0 overflow-x-clip">
        {header}
        <LoadingGrid />
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="min-w-0 overflow-x-clip">
        {header}
        <ErrorState message={error} onRetry={reload} />
      </div>
    );
  }

  if (!data) return <div className="min-w-0 overflow-x-clip">{header}</div>;

  const byStatus = normalizeByStatus(data.byStatus);
  const totalBatches = data.byCategory.reduce((sum, c) => sum + c.batches, 0);
  const totalQty = data.byCategory.reduce((sum, c) => sum + c.qty, 0);
  const maxCategoryRisk = Math.max(1, ...data.byCategory.map((c) => c.atRiskValue));
  const movementsList = Array.isArray(data.movements) ? data.movements : null;
  const movementsSummary = Array.isArray(data.movements) ? null : (data.movements ?? {});
  const recentMovements = data.recentMovements ?? movementsList ?? [];
  const movementsCount =
    data.movementsCount ??
    (movementsList
      ? movementsList.length
      : Object.values(movementsSummary ?? {}).reduce((a, b) => a + (b || 0), 0));

  const money = data.money;
  const kpis = [
    {
      label: 'قيمة معرّضة للخسارة',
      value: <Money value={data.atRiskValue} />,
      sub: 'كمية متبقية × سعر الشراء للدفعات المهددة',
      icon: Wallet,
      border: 'border-red-600',
    },
    {
      label: 'هتنتهي خلال 30 يوم',
      value: (
        <>
          <Num>{fmtNum(expiryNext30Count(data.expiryNext30))}</Num> دفعة
        </>
      ),
      sub: 'محتاجة متابعة وعروض قبل الانتهاء',
      icon: CalendarClock,
      border: 'border-amber-500',
    },
    {
      label: 'إجمالي الدفعات',
      value: <Num>{fmtNum(totalBatches)}</Num>,
      sub: (
        <>
          فيها <Num>{fmtNum(totalQty)}</Num> وحدة متبقية
        </>
      ),
      icon: Layers,
      border: 'border-brand',
    },
    {
      label: 'حركات مسجّلة',
      value: <Num>{fmtNum(movementsCount)}</Num>,
      sub: 'وارد وبيع وتلف ومرتجع وتسويات في الفترة',
      icon: History,
      border: 'border-pine',
    },
  ];

  return (
    <div className="min-w-0 overflow-x-clip">
      {header}
      {error ? (
        <div className="mb-4">
          <ErrorState message={error} onRetry={reload} />
        </div>
      ) : null}

      <section className="mb-4 grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map(({ label, value, sub, icon: Icon, border }) => (
          <div key={label} className={`rounded-[18px] border-t-[5px] bg-white p-5 ${border}`}>
            <div className="flex items-center justify-between">
              <small className="text-[13px] font-bold text-gray-500">{label}</small>
              <Icon size={19} className="text-gray-300" />
            </div>
            <div className="my-1.5 break-words text-[28px] font-bold leading-tight sm:text-[30px]">{value}</div>
            <p className="text-[13px] leading-6 text-gray-400">{sub}</p>
          </div>
        ))}
      </section>

      {money ? (
        <Card className="mb-4">
          <h3 className="mb-1 text-[17px] font-bold text-pine">فلوس الفترة</h3>
          <p className="mb-4 text-[13px] leading-6 text-gray-500">
            إجابة «الفترة دي كلّفتني كام»: قيمة البيع، والتلف والمرتجع، والمعرّض للخسارة دلوقتي.
          </p>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-[14px] bg-brand-soft px-4 py-3">
              <small className="font-bold text-gray-500">قيمة البيع</small>
              <p className="mt-1 text-xl font-bold text-pine"><Money value={money.salesValue} /></p>
            </div>
            <div className="rounded-[14px] bg-red-50 px-4 py-3">
              <small className="font-bold text-gray-500">قيمة التلف</small>
              <p className="mt-1 text-xl font-bold text-red-700"><Money value={money.wasteValue} /></p>
            </div>
            <div className="rounded-[14px] bg-amber-50 px-4 py-3">
              <small className="font-bold text-gray-500">تلف + مرتجع للمورد</small>
              <p className="mt-1 text-xl font-bold text-amber-700"><Money value={money.lossValue} /></p>
            </div>
            <div className="rounded-[14px] bg-cream px-4 py-3">
              <small className="font-bold text-gray-500">معرّض للخسارة دلوقتي</small>
              <p className="mt-1 text-xl font-bold text-pine"><Money value={money.atRiskValue} /></p>
            </div>
          </div>
        </Card>
      ) : null}

      <section className="grid min-w-0 items-start gap-4 lg:grid-cols-2">
        <Card>
          <h3 className="mb-4 text-[17px] font-bold text-pine">حسب التصنيف</h3>
          {data.byCategory.length === 0 ? (
            <EmptyState title="لسه مفيش بيانات" sub="أول ما تسجّل دفعات هيظهر توزيعها هنا." />
          ) : (
            <div className="flex flex-col gap-4">
              {[...data.byCategory]
                .sort((a, b) => b.atRiskValue - a.atRiskValue)
                .map((cat) => (
                  <div key={cat.category}>
                    <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                      <h4 className="font-bold">{cat.category}</h4>
                      <p className="text-[13px] text-gray-500">
                        <Num>{fmtNum(cat.batches)}</Num> دفعة · <Num>{fmtNum(cat.qty)}</Num> وحدة
                        · معرّض لخسارة{' '}
                        <b className="text-red-700">
                          <Money value={cat.atRiskValue} />
                        </b>
                      </p>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-gray-100">
                      <div
                        className="h-full rounded-full bg-gradient-to-l from-brand to-red-400"
                        style={{ width: `${Math.max(2, (cat.atRiskValue / maxCategoryRisk) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
            </div>
          )}
        </Card>

        <Card>
          <h3 className="mb-4 text-[17px] font-bold text-pine">حسب الحالة</h3>
          {byStatus.length === 0 ? (
            <EmptyState title="لسه مفيش بيانات" sub="أول ما تسجّل دفعات هيظهر توزيع حالاتها هنا." />
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {byStatus.map((row) => {
                const meta = statusMeta(row.status);
                return (
                  <div
                    key={row.status}
                    className={`rounded-[14px] border-r-[5px] bg-cream px-4 py-3.5 ${meta.bar}`}
                  >
                    <Chip className={meta.chip}>{STATUS_LABEL[row.status] ?? row.status}</Chip>
                    <div className="mt-2 text-2xl font-bold">
                      <Num>{fmtNum(row.batches)}</Num>
                      <span className="mr-1.5 text-sm font-bold text-gray-400">دفعة</span>
                    </div>
                    {row.qty !== undefined ? (
                      <p className="mt-0.5 text-[13px] text-gray-500">
                        <Num>{fmtNum(row.qty)}</Num> وحدة متبقية
                      </p>
                    ) : null}
                    {row.atRiskValue !== undefined ? (
                      <p className="text-[13px] text-gray-500">
                        معرّض لخسارة <Money value={row.atRiskValue} />
                      </p>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card>
          <h3 className="mb-1 text-[17px] font-bold text-pine">أعلى دفعات خطورة</h3>
          <p className="mb-2 text-[13px] text-gray-400">مرتّبة بالقيمة المعرّضة للخسارة — ابدأ بيها</p>
          {data.topAtRisk.length === 0 ? (
            <EmptyState title="مفيش دفعات مهددة" sub="كل الدفعات بعيدة عن الانتهاء حالياً." />
          ) : (
            data.topAtRisk.map((batch) => <BatchRow key={batch.id} batch={batch} showValue />)
          )}
        </Card>

        <Card>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[17px] font-bold text-pine">آخر الحركات</h3>
            <Link
              href="/movements"
              className="inline-flex items-center gap-1 text-[13px] font-bold text-brand-dark underline-offset-2 hover:underline"
            >
              كل الحركات <ArrowLeft size={14} />
            </Link>
          </div>
          {movementsSummary ? (
            <div className="mb-3 grid grid-cols-3 gap-2 sm:grid-cols-5">
              {(['inbound', 'sale', 'waste', 'return', 'adjustment'] as const).map((type) => (
                <div key={type} className="min-w-0 rounded-[14px] bg-cream px-2 py-3 text-center">
                  <div className="text-xl font-bold">
                    <Num>{fmtNum(movementsSummary?.[type] ?? 0)}</Num>
                  </div>
                  <p className="mt-1 truncate text-xs font-bold text-gray-500">
                    {MOVEMENT_LABEL[type]}
                  </p>
                </div>
              ))}
            </div>
          ) : null}
          {recentMovements.length === 0 ? (
            <EmptyState
              title="لسه مفيش حركات"
              sub="أول عملية وارد أو بيع أو تلف أو مرتجع تسجّلها هتظهر هنا."
            />
          ) : (
            <div>
              {recentMovements.slice(0, 10).map((m, i) => (
                <MovementRow key={m.id ?? i} movement={m} />
              ))}
            </div>
          )}
        </Card>
      </section>
    </div>
  );
}
