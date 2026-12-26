'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState, type FormEvent } from 'react';
import { api } from '@/lib/api';
import { passwordError } from '@/lib/validate';
import AuthLayout from '@/components/AuthLayout';
import { Field, FormError, Skeleton, btnPrimary, inputCls } from '@/components/ui';

function ResetPasswordContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const errs: Record<string, string | null> = {
      newPassword: passwordError(newPassword, 'كلمة السر الجديدة'),
      confirmPassword: !confirmPassword
        ? 'تأكيد كلمة السر مطلوب'
        : confirmPassword !== newPassword
          ? 'تأكيد كلمة السر مش زي كلمة السر الجديدة'
          : null,
    };
    setErrors(errs);
    if (Object.values(errs).some(Boolean)) return;
    setSubmitting(true);
    setError(null);
    try {
      await api.resetPassword({ token, newPassword });
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'حصل خطأ — حاول تاني');
    } finally {
      setSubmitting(false);
    }
  }

  if (!token) {
    return (
      <AuthLayout
        title="لينك الاستعادة ناقص"
        sub="اللينك اللي فتحته مفيهوش رمز الاستعادة، فمش هنقدر نعيّن كلمة سر جديدة منه."
      >
        <div className="flex flex-col gap-4">
          <div
            role="alert"
            className="rounded-[13px] border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-bold leading-7 text-amber-800"
          >
            افتح اللينك كامل زي ما وصلك في الإيميل، أو اطلب لينك جديد من صفحة «نسيت كلمة السر؟».
          </div>
          <Link href="/forgot-password" className={`${btnPrimary} w-full py-3.5 text-[17px]`}>
            اطلب لينك استعادة جديد
          </Link>
        </div>
      </AuthLayout>
    );
  }

  if (done) {
    return (
      <AuthLayout title="اتعيّنت كلمة السر الجديدة" sub="تقدر تسجّل دخولك دلوقتي بكلمة السر الجديدة.">
        <div className="flex flex-col gap-4">
          <div
            role="status"
            className="rounded-[13px] border border-lime-200 bg-brand-soft px-4 py-3 text-sm font-bold leading-7 text-lime-800"
          >
            تمام — كلمة السر اتغيّرت بنجاح.
          </div>
          <Link href="/login" className={`${btnPrimary} w-full py-3.5 text-[17px]`}>
            روح لتسجيل الدخول
          </Link>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="عيّن كلمة سر جديدة" sub="اكتب كلمة سر جديدة لحسابك وأكّدها، وبعدين سجّل دخولك بيها.">
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <Field
          label="كلمة السر الجديدة"
          required
          error={errors.newPassword}
          hint="8 حروف أو أرقام على الأقل"
        >
          <input
            className={`${inputCls} num`}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            type="password"
            dir="ltr"
            style={{ textAlign: 'right' }}
            placeholder="••••••••"
            autoComplete="new-password"
            autoFocus
          />
        </Field>
        <Field label="تأكيد كلمة السر الجديدة" required error={errors.confirmPassword}>
          <input
            className={`${inputCls} num`}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            type="password"
            dir="ltr"
            style={{ textAlign: 'right' }}
            placeholder="••••••••"
            autoComplete="new-password"
          />
        </Field>

        <FormError message={error} />

        <button
          type="submit"
          disabled={submitting}
          className={`${btnPrimary} w-full py-3.5 text-[17px]`}
        >
          {submitting ? 'جاري التعيين…' : 'عيّن كلمة السر الجديدة'}
        </button>
      </form>
    </AuthLayout>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<Skeleton className="mx-auto mt-10 h-64 max-w-md" />}>
      <ResetPasswordContent />
    </Suspense>
  );
}
