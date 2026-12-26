'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CalendarDays, CircleAlert, Inbox, RefreshCw, X } from 'lucide-react';
import { fmtNum } from '@/lib/format';
import { displayToIso, isoToDisplay } from '@/lib/validate';

/** رقم معزول الاتجاه */
export function Num({ children }: { children: ReactNode }) {
  return <span className="num">{children}</span>;
}

/** مبلغ بالجنيه — الرقم معزول الاتجاه */
export function Money({ value }: { value?: number | null }) {
  return (
    <span>
      <Num>{fmtNum(value)}</Num> ج.م
    </span>
  );
}

export function Logo({ light = false }: { light?: boolean }) {
  return (
    <span className={`text-[26px] font-bold leading-none ${light ? 'text-white' : 'text-pine'}`}>
      صالِح<span className="text-brand-dark">.</span>
    </span>
  );
}

export function Chip({ className = '', children }: { className?: string; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[13px] font-bold ${className}`}
    >
      {children}
    </span>
  );
}

export function Card({ className = '', children }: { className?: string; children: ReactNode }) {
  return <section className={`min-w-0 rounded-[18px] bg-white p-5 sm:p-6 ${className}`}>{children}</section>;
}

export function PageHeader({
  title,
  sub,
  action,
}: {
  title: string;
  sub?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-[26px] font-bold text-pine sm:text-[29px]">{title}</h1>
        {sub ? <p className="mt-1 text-sm text-gray-500">{sub}</p> : null}
      </div>
      {action}
    </header>
  );
}

export const btnPrimary =
  'inline-flex items-center justify-center gap-2 rounded-[14px] bg-pine px-6 py-3 font-bold text-white transition hover:bg-pine-deep disabled:cursor-not-allowed disabled:opacity-50';
export const btnLime =
  'inline-flex items-center justify-center gap-2 rounded-[14px] bg-brand px-6 py-3 font-bold text-ink transition hover:bg-brand-dark hover:text-white disabled:cursor-not-allowed disabled:opacity-50';
export const btnGhost =
  'inline-flex items-center justify-center gap-2 rounded-[14px] bg-white px-6 py-3 font-bold text-pine transition hover:bg-brand-soft disabled:cursor-not-allowed disabled:opacity-50';
export const btnSmall =
  'inline-flex items-center gap-1.5 rounded-[10px] bg-brand-soft px-3.5 py-2 text-[13px] font-bold text-lime-800 transition hover:bg-lime-200 disabled:cursor-not-allowed disabled:opacity-50';
export const btnSmallPlain =
  'inline-flex items-center gap-1.5 rounded-[10px] bg-gray-100 px-3.5 py-2 text-[13px] font-bold text-gray-600 transition hover:bg-gray-200 disabled:cursor-not-allowed disabled:opacity-50';
export const btnSmallDanger =
  'inline-flex items-center gap-1.5 rounded-[10px] bg-red-50 px-3.5 py-2 text-[13px] font-bold text-red-700 transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50';

export const inputCls =
  'w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-[15px] text-ink outline-none transition placeholder:text-gray-400 focus:border-brand focus:ring-2 focus:ring-brand/40';

export function Field({
  label,
  children,
  hint,
  required = false,
  error,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
  required?: boolean;
  error?: string | null;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-sm font-bold text-gray-700">
        {label}
        {required ? (
          <>
            {' '}
            <span className="text-red-600" aria-hidden>
              *
            </span>{' '}
            <span className="text-xs font-bold text-red-600">مطلوب</span>
          </>
        ) : null}
      </span>
      {children}
      {error ? (
        <span className="mt-1 block text-[13px] font-bold text-red-700" role="alert">
          {error}
        </span>
      ) : hint ? (
        <span className="mt-1 block text-xs text-gray-400">{hint}</span>
      ) : null}
    </label>
  );
}

/**
 * خانة تاريخ DD/MM/YYYY: كتابة يدوية بالأرقام (الشرطات بتتضاف لوحدها)
 * + زرار تقويم بيفتح منتقي التاريخ الأصلي. القيمة اللي بتطلع ISO (YYYY-MM-DD)
 * أو فاضية لو النص ناقص/مش تاريخ حقيقي — والنص الخام بيطلع معاها للتحقق.
 */
export function DateField({
  value,
  onChange,
  ariaLabel,
  autoFocus = false,
}: {
  value: string;
  onChange: (iso: string, rawText: string) => void;
  ariaLabel: string;
  autoFocus?: boolean;
}) {
  const [text, setText] = useState(() => isoToDisplay(value));
  const [lastValue, setLastValue] = useState(value);
  const nativeRef = useRef<HTMLInputElement>(null);

  // لو القيمة اتغيّرت من برّه (منتقي التقويم / تعبئة أولية) حدّث النص
  if (value !== lastValue) {
    setLastValue(value);
    if (value) setText(isoToDisplay(value));
  }

  function handleText(raw: string) {
    const digits = raw.replace(/\D/g, '').slice(0, 8);
    let formatted = digits;
    if (digits.length > 4) formatted = `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
    else if (digits.length > 2) formatted = `${digits.slice(0, 2)}/${digits.slice(2)}`;
    setText(formatted);
    onChange(displayToIso(formatted) ?? '', formatted);
  }

  return (
    <span className="relative block">
      <input
        className={`${inputCls} num pl-12`}
        value={text}
        onChange={(e) => handleText(e.target.value)}
        inputMode="numeric"
        placeholder="DD/MM/YYYY"
        aria-label={ariaLabel}
        autoFocus={autoFocus}
        dir="ltr"
        style={{ textAlign: 'right' }}
      />
      <button
        type="button"
        aria-label={`اختيار ${ariaLabel} من التقويم`}
        className="absolute left-2 top-1/2 -translate-y-1/2 rounded-lg bg-brand-soft p-2 text-lime-800 transition hover:bg-lime-200"
        onClick={(e) => {
          e.preventDefault();
          const el = nativeRef.current;
          if (!el) return;
          if (typeof el.showPicker === 'function') {
            try {
              el.showPicker();
              return;
            } catch {
              // بنكمّل للضغط العادي
            }
          }
          el.focus();
          el.click();
        }}
      >
        <CalendarDays size={18} />
      </button>
      <input
        ref={nativeRef}
        type="date"
        tabIndex={-1}
        aria-hidden
        className="pointer-events-none absolute bottom-0 left-2 h-px w-px opacity-0"
        value={value || ''}
        onChange={(e) => {
          const iso = e.target.value;
          setText(isoToDisplay(iso));
          onChange(iso, isoToDisplay(iso));
        }}
      />
    </span>
  );
}

/** صورة المنتج لو موجودة، وإلا أول حرف من الاسم */
export function ProductThumb({
  name,
  imageUrl,
  className = 'h-[46px] w-[46px] rounded-[13px] text-lg',
  tileClassName = 'bg-brand-soft text-lime-800',
}: {
  name?: string | null;
  imageUrl?: string | null;
  className?: string;
  tileClassName?: string;
}) {
  const [broken, setBroken] = useState(false);
  if (imageUrl && !broken) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={imageUrl}
        alt={name ?? 'صورة المنتج'}
        onError={() => setBroken(true)}
        className={`${className} flex-none object-cover`}
      />
    );
  }
  return (
    <div
      className={`flex flex-none items-center justify-center font-bold ${className} ${tileClassName}`}
      aria-hidden
    >
      {name?.trim().charAt(0) ?? '؟'}
    </div>
  );
}

export function Skeleton({ className = 'h-32' }: { className?: string }) {
  return <div className={`animate-pulse rounded-[18px] bg-white/70 ${className}`} aria-hidden />;
}

export function LoadingGrid({ count = 4 }: { count?: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" role="status" aria-label="جاري التحميل">
      {Array.from({ length: count }).map((_, i) => (
        <Skeleton key={i} className="h-32" />
      ))}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="rounded-[18px] bg-white p-8 text-center" role="alert">
      <CircleAlert className="mx-auto mb-3 text-red-600" size={36} />
      <p className="mb-5 font-bold text-red-700">{message}</p>
      <button type="button" onClick={onRetry} className={btnLime}>
        <RefreshCw size={17} /> حاول تاني
      </button>
    </div>
  );
}

export function EmptyState({
  title,
  sub,
  action,
}: {
  title: string;
  sub?: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-[18px] bg-white p-10 text-center">
      <Inbox className="mx-auto mb-3 text-gray-300" size={40} />
      <p className="text-lg font-bold text-pine">{title}</p>
      {sub ? <p className="mx-auto mt-1 max-w-md text-sm leading-7 text-gray-500">{sub}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function SuccessNote({ message }: { message: string }) {
  return (
    <div
      className="mb-4 rounded-[13px] border border-lime-200 bg-brand-soft px-4 py-3 text-sm font-bold text-lime-800"
      role="status"
    >
      {message}
    </div>
  );
}

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div
      className="rounded-[13px] border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-700"
      role="alert"
    >
      {message}
    </div>
  );
}

/**
 * مودال ثابت المكان — المحتوى بيتحدّث في مكانه من غير ما يتعاد تركيبه،
 * فالفوكس ما يقفزش أثناء الكتابة.
 */
export function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-pine-deep/50 p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-[22px] bg-white p-6 shadow-2xl sm:rounded-[22px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-xl font-bold text-pine">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="rounded-full bg-gray-100 p-2 text-gray-500 transition hover:bg-gray-200"
          >
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  disabled = false,
  label,
}: {
  checked: boolean;
  onChange?: (next: boolean) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange?.(!checked)}
      className={`relative h-[29px] w-[52px] flex-none rounded-full transition ${
        checked ? 'bg-brand' : 'bg-gray-300'
      } ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
    >
      <span
        className={`absolute top-[3px] h-[23px] w-[23px] rounded-full bg-white shadow transition-all ${
          checked ? 'left-[3px]' : 'left-[26px]'
        }`}
      />
    </button>
  );
}
