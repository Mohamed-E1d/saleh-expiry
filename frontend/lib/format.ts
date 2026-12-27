import type { BatchStatus, StoreType } from './api';

/** تاريخ DD/MM/YYYY — بيقرأ الجزء التاريخي بس عشان المنطقة الزمنية ما تزوّدش/تنقّص يوم */
export function fmtDate(value?: string | null): string {
  if (!value || value.slice(0, 10) <= '1970-01-01') return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${d.getFullYear()}`;
}

/** DD/MM بس — لعناوين التشارت */
export function fmtDayMonth(value?: string | null): string {
  const full = fmtDate(value);
  return full === '—' ? full : full.slice(0, 5);
}

export function fmtNum(value?: number | null): string {
  if (value === undefined || value === null || Number.isNaN(value)) return '—';
  return value.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

export function todayLabel(): string {
  const now = new Date();
  const weekday = new Intl.DateTimeFormat('ar-EG', { weekday: 'long' }).format(now);
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  return `${weekday} ${dd}/${mm}/${now.getFullYear()}`;
}

/** وصف الأيام المتبقية بالعربي */
export function daysPhrase(n: number): string {
  if (n === 1) return 'يوم واحد';
  if (n === 2) return 'يومين';
  if (n >= 3 && n <= 10) return `${n} أيام`;
  return `${n} يوم`;
}

export function daysLeftLabel(daysLeft: number): string {
  if (daysLeft < 0) {
    const n = Math.abs(daysLeft);
    if (n === 1) return 'انتهى من يوم';
    return `انتهى من ${daysPhrase(n)}`;
  }
  if (daysLeft === 0) return 'ينتهي النهارده';
  if (daysLeft === 1) return 'بكره';
  if (daysLeft === 2) return 'يومين';
  if (daysLeft <= 10) return `${daysLeft} أيام`;
  return `${daysLeft} يوم`;
}

export const STATUS_META: Record<
  BatchStatus,
  { label: string; chip: string; tile: string; bar: string }
> = {
  expired: {
    label: 'منتهي',
    chip: 'bg-red-100 text-red-700',
    tile: 'bg-red-500/10 text-red-600',
    bar: 'border-red-600',
  },
  critical: {
    label: 'حرج',
    chip: 'bg-red-100 text-red-700',
    tile: 'bg-red-500/10 text-red-600',
    bar: 'border-red-600',
  },
  soon: {
    label: 'قريب',
    chip: 'bg-amber-100 text-amber-800',
    tile: 'bg-amber-500/10 text-amber-600',
    bar: 'border-amber-500',
  },
  ok: {
    label: 'آمن',
    chip: 'bg-green-100 text-green-800',
    tile: 'bg-lime-600/10 text-lime-700',
    bar: 'border-lime-500',
  },
};

export function statusMeta(status: string) {
  return STATUS_META[status as BatchStatus] ?? STATUS_META.ok;
}

export const MOVEMENT_LABEL: Record<string, string> = {
  inbound: 'وارد / استلام',
  sale: 'بيع',
  waste: 'تلف',
  adjustment: 'تسوية',
  return: 'مرتجع للمورد',
};

export const MOVEMENT_CHIP: Record<string, string> = {
  inbound: 'bg-sky-100 text-sky-800',
  sale: 'bg-green-100 text-green-800',
  waste: 'bg-red-100 text-red-700',
  adjustment: 'bg-gray-100 text-gray-600',
  return: 'bg-amber-100 text-amber-800',
};

/** تاريخ ووقت DD/MM/YYYY HH:MM */
export function fmtDateTime(value?: string | null): string {
  if (!value || value.slice(0, 10) <= '1970-01-01') return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return fmtDate(value);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${fmtDate(value)} ${hh}:${mm}`;
}

export const STORE_TYPE_LABEL: Record<StoreType, string> = {
  shop: 'محل',
  hyper: 'هايبر',
  warehouse: 'مخزن',
};
