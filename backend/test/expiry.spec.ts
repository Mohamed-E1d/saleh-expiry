import { describe, expect, it } from 'vitest';
import { atRiskValue, batchStatus, daysLeft, discountSuggestion } from '../src/domain/expiry';

describe('منطق الحالة والتنبيه', () => {
  it('daysLeft بيتحسب على مستوى اليوم', () => {
    expect(daysLeft('2026-12-20T00:00:00.000Z', '2026-12-26')).toBe(-6);
    expect(daysLeft('2026-12-26', '2026-12-26')).toBe(0);
    expect(daysLeft('2027-01-02', '2026-12-26')).toBe(7);
  });

  it('الحالات: منتهية / حرجة / قريبة / سليمة', () => {
    expect(batchStatus(-1)).toBe('expired');
    expect(batchStatus(0)).toBe('critical');
    expect(batchStatus(3)).toBe('critical');
    expect(batchStatus(4)).toBe('soon');
    expect(batchStatus(14)).toBe('soon');
    expect(batchStatus(15)).toBe('ok');
  });

  it('اقتراح الخصم بيزيد كل ما الانتهاء قرب، وصفر للمنتهية والسليمة', () => {
    expect(discountSuggestion(-2)).toBe(0);
    expect(discountSuggestion(0)).toBe(50);
    expect(discountSuggestion(3)).toBe(40);
    expect(discountSuggestion(7)).toBe(25);
    expect(discountSuggestion(14)).toBe(15);
    expect(discountSuggestion(30)).toBe(0);
  });

  it('القيمة المعرضة للخطر للمنتهية والقريبة فقط', () => {
    expect(atRiskValue(10, 32, -2)).toBe(320);
    expect(atRiskValue(10, 32, 5)).toBe(320);
    expect(atRiskValue(10, 32, 60)).toBe(0);
  });
});
