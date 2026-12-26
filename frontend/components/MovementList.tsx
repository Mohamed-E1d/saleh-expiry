'use client';

import type { Movement } from '@/lib/api';
import { MOVEMENT_CHIP, MOVEMENT_LABEL, fmtDateTime, fmtNum } from '@/lib/format';
import { Chip, Money, Num } from './ui';

/** صف حركة واحد — بيستخدم في صفحة الحركات وآخر حركات التقارير */
export function MovementRow({ movement }: { movement: Movement }) {
  const m = movement;
  return (
    <div className="flex items-start justify-between gap-3 border-b border-line py-3.5 last:border-none">
      <div className="min-w-0">
        <h4 className="font-bold">
          {MOVEMENT_LABEL[m.type] ?? m.type}
          {m.productName ? <> — {m.productName}</> : null}
        </h4>
        <p className="mt-0.5 text-[13px] leading-6 text-gray-400">
          {m.batchCode ? (
            <>
              دفعة <Num>{m.batchCode}</Num>
            </>
          ) : null}
          {m.value !== undefined && m.value !== null ? (
            <>
              {' · '}القيمة <Money value={m.value} />
            </>
          ) : null}
          {m.reason ? <> · السبب: {m.reason}</> : null}
          {m.note ? <> · {m.note}</> : null}
          {m.createdAt ? (
            <>
              {' · '}
              <Num>{fmtDateTime(m.createdAt)}</Num>
            </>
          ) : null}
        </p>
      </div>
      <Chip className={`${MOVEMENT_CHIP[m.type] ?? 'bg-gray-100 text-gray-600'} flex-none`}>
        <Num>{fmtNum(m.qty)}</Num>
        {m.unit ? <> {m.unit}</> : null}
      </Chip>
    </div>
  );
}
