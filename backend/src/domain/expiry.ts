export type BatchStatus = 'expired' | 'critical' | 'soon' | 'ok';
export type AlertLevel = 'expired' | 'urgent' | 'soon';

/** تاريخ اليوم بتوقيت القاهرة بصيغة YYYY-MM-DD */
export function todayInCairo(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** يضيف أيامًا لتاريخ YYYY-MM-DD ويرجع YYYY-MM-DD */
export function addDays(dateOnly: string, days: number): string {
  const d = new Date(`${dateOnly}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** الأيام المتبقية حتى الانتهاء (سالب = منتهية). الحساب على مستوى اليوم بتوقيت القاهرة. */
export function daysLeft(expiryDate: string, today = todayInCairo()): number {
  const expiryDay = expiryDate.slice(0, 10);
  const a = Date.parse(`${expiryDay}T00:00:00.000Z`);
  const b = Date.parse(`${today}T00:00:00.000Z`);
  return Math.round((a - b) / 86_400_000);
}

/**
 * حالة الدفعة:
 * expired: انتهت (daysLeft < 0)
 * critical: تنتهي خلال 3 أيام (0..3)
 * soon: تنتهي خلال 14 يومًا (4..14)
 * ok: أكثر من 14 يومًا
 */
export function batchStatus(days: number): BatchStatus {
  if (days < 0) return 'expired';
  if (days <= 3) return 'critical';
  if (days <= 14) return 'soon';
  return 'ok';
}

/** نسبة خصم مقترحة لتصريف الدفعة قبل انتهائها (0 = لا خصم مقترح). */
export function discountSuggestion(days: number): number {
  if (days < 0) return 0; // المنتهية لا تُباع ولا يُقترح لها خصم
  if (days <= 1) return 50;
  if (days <= 3) return 40;
  if (days <= 7) return 25;
  if (days <= 14) return 15;
  return 0;
}

/** القيمة المعرضة للخطر = كمية × سعر الشراء، للدفعات المنتهية أو القريبة من الانتهاء فقط. */
export function atRiskValue(qty: number, purchasePrice: number, days: number): number {
  if (days > 14) return 0;
  return round2(qty * purchasePrice);
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * تطبيع عربي للبحث والمقارنة: إأآ→ا، ة→ه، ى→ي، وشيل التشكيل والتطويل،
 * مع trim و lowercase — عشان «إسباجتي» تلاقي «اسباجتى» وهكذا.
 */
export function normalizeArabic(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[إأآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ');
}
