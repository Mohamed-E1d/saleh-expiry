// تحقق يدوي برسائل عربية — كل الفورمز noValidate عشان رسائل المتصفح الإنجليزية ما تظهرش

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function emailError(value: string): string | null {
  const v = value.trim();
  if (!v) return 'الإيميل مطلوب — اكتبه عشان تقدر تدخل وتوصلك التنبيهات';
  if (!EMAIL_RE.test(v)) return 'الإيميل مش مكتوب صح — مثال: store@example.com';
  return null;
}

export function passwordError(value: string, label = 'كلمة السر'): string | null {
  if (!value) return `${label} مطلوبة`;
  if (value.length < 8) return `${label} لازم تكون 8 حروف أو أرقام على الأقل`;
  return null;
}

export function requiredError(value: string, label: string): string | null {
  return value.trim() ? null : `${label} مطلوب`;
}

/** تليفون اختياري — لو اتكتب لازم يكون أرقام معقولة */
export function phoneError(value: string): string | null {
  const v = value.trim();
  if (!v) return null;
  const digits = v.replace(/[\s()-]/g, '');
  if (!/^\+?\d{7,15}$/.test(digits))
    return 'رقم التليفون مش مكتوب صح — اكتبه أرقام بس، مثال: 01001234567';
  return null;
}

export function positiveNumberError(
  value: string,
  label: string,
  opts: { allowZero?: boolean; max?: number } = {},
): string | null {
  if (!value.trim()) return `${label} مطلوب`;
  const n = Number(value);
  if (!Number.isFinite(n)) return `${label} لازم يكون رقم`;
  if (opts.allowZero ? n < 0 : n <= 0)
    return opts.allowZero ? `${label} ما ينفعش يكون بالسالب` : `${label} لازم يكون أكبر من صفر`;
  if (opts.max !== undefined && n > opts.max)
    return `${label} ما ينفعش يزيد عن ${opts.max}`;
  return null;
}

/** DD/MM/YYYY → YYYY-MM-DD لو تاريخ حقيقي، غير كده null */
export function displayToIso(text: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text.trim());
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = Number(m[3]);
  if (year < 1900 || year > 2200 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day)
    return null;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

export function isoToDisplay(iso?: string | null): string {
  if (!iso) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

export function dateError(iso: string, rawText: string, label: string, required = true): string | null {
  if (iso) return null;
  if (!rawText.trim()) return required ? `${label} مطلوب — اكتبه بصيغة DD/MM/YYYY` : null;
  return `${label} مش تاريخ صحيح — اكتبه بصيغة DD/MM/YYYY، مثال: 28/12/2026`;
}
