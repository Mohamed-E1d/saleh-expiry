'use client';

import Link from 'next/link';
import type { Batch } from '@/lib/api';
import { daysLeftLabel, fmtDate, fmtNum, statusMeta } from '@/lib/format';
import { Chip, Money, Num, ProductThumb } from './ui';

/** صف دفعة مختصر — بيستخدم في العاجل بالداشبورد وأعلى دفعات خطورة بالتقارير */
export function BatchRow({ batch, showValue = false }: { batch: Batch; showValue?: boolean }) {
  const meta = statusMeta(batch.status);
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line py-3.5 last:border-none">
      <div className="flex min-w-0 items-center gap-3">
        <ProductThumb
          name={batch.productName}
          imageUrl={batch.imageUrl}
          tileClassName={meta.tile}
        />
        <div className="min-w-0">
          <h4 className="truncate font-bold">{batch.productName}</h4>
          <p className="mt-0.5 break-words text-[13px] leading-6 text-gray-400">
            {batch.batchCode ? <>دفعة <Num>{batch.batchCode}</Num> · </> : null}متبقي <Num>{fmtNum(batch.qty)}</Num> {batch.unit} ·
            ينتهي <Num>{fmtDate(batch.expiryDate)}</Num>
            {showValue ? (
              <>
                {' '}
                · معرّض لخسارة <Money value={batch.atRiskValue} />
              </>
            ) : null}
          </p>
        </div>
      </div>
      <div className="flex flex-none flex-col items-end gap-1.5">
        <Chip className={meta.chip}>{daysLeftLabel(batch.daysLeft)}</Chip>
        <Link
          href={`/products?q=${encodeURIComponent(batch.barcode || batch.batchCode || batch.productName)}`}
          className="text-xs font-bold text-brand-dark underline-offset-2 hover:underline"
        >
          بيع / تلف / عرض
        </Link>
        {batch.offerDiscount ? (
          <span className="text-xs font-bold text-lime-700">
            عرض <Num>{fmtNum(batch.offerDiscount)}%</Num> شغّال
          </span>
        ) : batch.discountSuggestion ? (
          <Link
            href={`/products?q=${encodeURIComponent(batch.barcode || batch.batchCode || batch.productName)}`}
            className="text-xs font-bold text-lime-700 underline-offset-2 hover:underline"
          >
            اقتراح عرض <Num>{fmtNum(batch.discountSuggestion)}%</Num>
          </Link>
        ) : null}
      </div>
    </div>
  );
}
