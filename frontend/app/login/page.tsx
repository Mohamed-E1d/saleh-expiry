'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { api } from '@/lib/api';
import { emailError } from '@/lib/validate';
import AuthLayout from '@/components/AuthLayout';
import { Field, FormError, btnPrimary, inputCls } from '@/components/ui';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | null>>({});

  async function submit(e: FormEvent) {
    e.preventDefault();
    const errs = {
      email: emailError(email),
      password: password ? null : 'كلمة السر مطلوبة',
    };
    setFieldErrors(errs);
    if (Object.values(errs).some(Boolean)) return;
    setSubmitting(true);
    setError(null);
    try {
      await api.login({ email: email.trim(), password });
      router.push('/dashboard');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'حصل خطأ — حاول تاني');
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="أهلاً بيك تاني"
      sub="سجّل دخولك عشان تشوف الدفعات اللي قربت تنتهي والتنبيهات اللي محتاجة تصرّف النهارده."
    >
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <Field label="الإيميل" required error={fieldErrors.email}>
          <input
            className={`${inputCls} num`}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
            }}
            type="email"
            dir="ltr"
            style={{ textAlign: 'right' }}
            placeholder="store@example.com"
            autoComplete="email"
            autoFocus
          />
        </Field>

        <Field label="كلمة السر" required error={fieldErrors.password}>
          <input
            className={`${inputCls} num`}
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
            }}
            type="password"
            dir="ltr"
            style={{ textAlign: 'right' }}
            placeholder="••••••••"
            autoComplete="current-password"
          />
        </Field>

        <p className="-mt-1 text-left text-sm">
          <Link
            href="/forgot-password"
            className="font-bold text-brand-dark underline-offset-2 hover:underline"
          >
            نسيت كلمة السر؟
          </Link>
        </p>

        <FormError message={error} />

        <button type="submit" disabled={submitting} className={`${btnPrimary} w-full py-3.5 text-[17px]`}>
          {submitting ? 'جاري الدخول…' : 'تسجيل الدخول'}
        </button>

        <p className="text-center text-sm text-gray-500">
          لسه ما سجّلتش محلك؟{' '}
          <Link href="/register" className="font-bold text-brand-dark underline-offset-2 hover:underline">
            سجّل محلك مجاناً
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
