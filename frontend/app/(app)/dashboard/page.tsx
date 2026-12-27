'use client';

import Link from 'next/link';
import { useState } from 'react';
import type React from 'react';
import { ArrowLeftRight, Bell, CalendarClock, Package, PackageX, Plus, TriangleAlert, Wallet } from 'lucide-react';
import { api } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import { daysPhrase, fmtDayMonth, fmtNum, todayLabel } from '@/lib/format';
import { BatchRow } from '@/components/BatchList';
import { QuickMovementModal } from '@/components/QuickMovement';
import {
  Card,
  Chip,
  EmptyState,
  ErrorState,
  LoadingGrid,
  Money,
  Num,
  PageHeader,
  Skeleton,
  btnLime,
  btnPrimary,
  SuccessNote,
} from '@/components/ui';

export default function DashboardPage() {
  const { data, loading, error, reload } = useApi((signal) => api.dashboard(signal), []);
  const [quickMovement, setQuickMovement] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);

  const header = (
    <PageHeader
      title="لوحة المتابعة"
      sub={
        <>
          <Num>{todayLabel()}</Num> — دي الحاجات اللي محتاجة تصرّف النهارده
        </>
      }
      action={
        <div className="flex flex-wrap gap-2.5">
          <button type="button" onClick={() => setQuickMovement(true)} className={btnPrimary}>
            <ArrowLeftRight size={18} /> تسجيل حركة
          </button>
          <Link href="/products?new=batch" className={btnLime}>
            <Plus size={18} /> دفعة جديدة
          </Link>
        </div>
      }
    />
  );

  if (loading && !data) {
    return (
      <>
        {header}
        <LoadingGrid />
        <div className="mt-4 grid gap-4 lg:grid-cols-[1.5fr_1fr]">
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
        </div>
      </>
    );
  }

  if (error && !data) {
    return (
      <>
        {header}
        <ErrorState message={error} onRetry={reload} />
      </>
    );
  }

  if (!data) return header;

  const { kpis, chart14, urgent } = data;
  const maxCount = Math.max(1, ...chart14.map((d) => d.count));
  const totalNext14 = chart14.reduce((sum, d) => sum + d.count, 0);

  const kpiCards: {
    label: string;
    value: React.ReactNode;
    sub: React.ReactNode;
    icon: typeof Package;
    border: string;
    href?: string;
  }[] = [
    {
      label: 'منتجات تحت المتابعة',
      value: <Num>{fmtNum(kpis.products)}</Num>,
      sub: (
        <>
          في <Num>{fmtNum(kpis.batches)}</Num> دفعة
        </>
      ),
      icon: Package,
      border: 'border-brand',
      href: '/products',
    },
    {
      label: `هتنتهي خلال ${daysPhrase(kpis.alertThreshold ?? 7)}`,
      value: <Num>{fmtNum(kpis.expiringSoon ?? kpis.expiring7)}</Num>,
      sub: 'محتاجة عروض أو تصريف',
      icon: CalendarClock,
      border: 'border-amber-500',
      href: '/products?status=soon',
    },
    {
      label: 'منتهية — تتشال من الرف',
      value: <Num>{fmtNum(kpis.expired)}</Num>,
      sub: 'سجّلها تالف بعد ما تشيلها',
      icon: PackageX,
      border: 'border-red-600',
      href: '/products?status=expired',
    },
    {
      label: 'تنبيهات نشطة',
      value: <Num>{fmtNum(kpis.alerts ?? urgent.length)}</Num>,
      sub: 'نفس رقم بادج التنبيهات وصفحة التنبيهات',
      icon: Bell,
      border: 'border-red-600',
      href: '/alerts',
    },
    {
      label: 'قيمة معرّضة للخسارة',
      value: <Money value={kpis.atRiskValue} />,
      sub: 'لو ما اتبعتش قبل الانتهاء',
      icon: Wallet,
      border: 'border-pine',
      href: '/reports',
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

      {success ? <SuccessNote message={success} /> : null}
      {kpis.products === 0 ? (
        <section className="mb-4 rounded-[18px] bg-pine p-6 text-white">
          <h2 className="text-xl font-bold">أهلاً بيك في صالِح — نبدأ بخطوة واحدة</h2>
          <p className="mt-1 max-w-xl text-sm leading-7 text-emerald-100/85">
            ضيف منتجك الأول، وبعدها على طول ضيف دفعته بتاريخ انتهائها، وصالِح هيتابعها
            وينبّهك قبل ما تبقى خسارة.
          </p>
          <Link href="/products?new=product" className={`${btnLime} mt-4`}>
            <Plus size={18} /> ضيف منتجك الأول
          </Link>
        </section>
      ) : kpis.batches === 0 ? (
        <section className="mb-4 rounded-[18px] bg-pine p-6 text-white">
          <h2 className="text-xl font-bold">المنتج اتسجّل — فاضل أول دفعة</h2>
          <p className="mt-1 max-w-xl text-sm leading-7 text-emerald-100/85">
            ضيف دفعة بتاريخ انتهائها والكمية، ومن هنا تبدأ متابعة الصلاحية والتنبيهات.
          </p>
          <Link href="/products?new=batch" className={`${btnLime} mt-4`}>
            <Plus size={18} /> ضيف أول دفعة
          </Link>
        </section>
      ) : null}

      <section className="mb-4 grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {kpiCards.map(({ label, value, sub, icon: Icon, border, href }) => {
          const inner = (
            <>
              <div className="flex items-center justify-between gap-2">
                <small className="min-w-0 text-[13px] font-bold text-gray-500">{label}</small>
                <Icon size={19} className="flex-none text-gray-300" />
              </div>
              <div className="my-1.5 break-words text-[28px] font-bold leading-tight sm:text-[32px]">
                {value}
              </div>
              <p className="text-[13px] leading-6 text-gray-400">{sub}</p>
            </>
          );
          const cls = `block min-w-0 rounded-[18px] border-t-[5px] bg-white p-5 ${border}`;
          return href ? (
            <Link key={label} href={href} className={`${cls} transition hover:bg-brand-soft/40`}>
              {inner}
            </Link>
          ) : (
            <div key={label} className={cls}>
              {inner}
            </div>
          );
        })}
      </section>

      {data.money ? (
        <Link
          href="/reports"
          className="mb-4 grid gap-3 rounded-[18px] bg-white p-5 transition hover:bg-brand-soft/40 sm:grid-cols-4"
        >
          <div>
            <small className="text-[13px] font-bold text-gray-500">فلوس الشهر ده</small>
            <p className="mt-1 text-sm text-gray-400">الشهر ده كلّفك كام؟</p>
          </div>
          <div>
            <small className="text-[13px] font-bold text-gray-500">قيمة البيع</small>
            <p className="mt-1 text-xl font-bold text-pine"><Money value={data.money.salesValue} /></p>
          </div>
          <div>
            <small className="text-[13px] font-bold text-gray-500">تلف ومرتجع</small>
            <p className="mt-1 text-xl font-bold text-red-700"><Money value={data.money.lossValue} /></p>
          </div>
          <div>
            <small className="text-[13px] font-bold text-gray-500">معرّض للخسارة</small>
            <p className="mt-1 text-xl font-bold text-amber-700"><Money value={data.money.atRiskValue} /></p>
          </div>
        </Link>
      ) : null}

      <section className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Card>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[17px] font-bold text-pine">الانتهاءات في الـ14 يوم الجايين</h3>
            <Chip className="bg-brand-soft text-lime-800">
              <Num>{fmtNum(totalNext14)}</Num> دفعة
            </Chip>
          </div>
          {chart14.length === 0 || totalNext14 === 0 ? (
            <p className="py-10 text-center text-sm leading-7 text-gray-500">
              مفيش دفعات هتنتهي في الـ14 يوم الجايين — كله آمن.
            </p>
          ) : (
            <>
              <div className="flex h-[170px] min-w-0 items-end gap-1 border-b-2 border-[#e7e5da] pt-7 sm:gap-2.5">
                {chart14.map((day, i) => (
                  <div
                    key={`${day.date}-${i}`}
                    className={`relative min-w-0 flex-1 rounded-t-[7px] ${
                      i < 2 ? 'bg-red-300' : i < 4 ? 'bg-amber-200' : 'bg-green-200'
                    }`}
                    style={{ height: `${Math.max(day.count ? 8 : 2, (day.count / maxCount) * 100)}%` }}
                    title={`${fmtDayMonth(day.date)} — ${day.count} دفعة`}
                  >
                    {day.count > 0 ? (
                      <span className="num absolute -top-6 right-1/2 translate-x-1/2 text-xs font-bold text-gray-500">
                        {day.count}
                      </span>
                    ) : null}
                  </div>
                ))}
              </div>
              <div className="mt-2 flex min-w-0 gap-1 sm:gap-2.5">
                {chart14.map((day, i) => (
                  <span
                    key={`${day.date}-label-${i}`}
                    className="num min-w-0 flex-1 truncate text-center text-[9px] text-gray-400 sm:text-[11px]"
                  >
                    {i === 0 ? 'اليوم' : fmtDayMonth(day.date)}
                  </span>
                ))}
              </div>
            </>
          )}
          {urgent[0] ? (
            <div className="mt-4 flex items-center justify-between gap-3 rounded-[13px] bg-red-50 px-4 py-3">
              <div>
                <h4 className="text-sm font-bold text-red-800">أقرب دفعة محتاجة قرار</h4>
                <p className="mt-0.5 text-[13px] text-red-700/80">
                  {urgent[0].productName} — متبقي <Num>{fmtNum(urgent[0].qty)}</Num>{' '}
                  {urgent[0].unit}
                </p>
              </div>
              <Chip className="bg-red-100 text-red-700">
                <TriangleAlert size={14} /> عاجل
              </Chip>
            </div>
          ) : null}
        </Card>

        <Card>
          <div className="mb-1 flex items-center justify-between">
            <h3 className="text-[17px] font-bold text-pine">محتاج تصرّف دلوقتي</h3>
            <Link
              href="/products"
              className="text-[13px] font-bold text-brand-dark underline-offset-2 hover:underline"
            >
              كل الدفعات
            </Link>
          </div>
          {urgent.length === 0 ? (
            <EmptyState
              title="مفيش حاجة عاجلة"
              sub="مفيش دفعات منتهية أو قربت تنتهي محتاجة تصرّف دلوقتي."
            />
          ) : (
            <div>
              {urgent.map((batch) => (
                <BatchRow key={batch.id} batch={batch} />
              ))}
            </div>
          )}
        </Card>
      </section>
      {quickMovement ? (
        <QuickMovementModal
          onClose={() => setQuickMovement(false)}
          onDone={(message) => {
            setQuickMovement(false);
            setSuccess(message);
            reload();
          }}
        />
      ) : null}
    </div>
  );
}
