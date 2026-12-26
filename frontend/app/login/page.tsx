'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Sparkles } from 'lucide-react';
import { api } from '@/lib/api';
import { emailError } from '@/lib/validate';
import AuthLayout from '@/components/AuthLayout';
import { Chip, Field, FormError, Num, btnGhost, btnPrimary, inputCls } from '@/components/ui';

const DEMO_EMAIL = 'demo@saleh.local';
const DEMO_PASSWORD = 'Demo123!';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [demoFilled, setDemoFilled] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | null>>({});

  function fillDemo() {
    setEmail(DEMO_EMAIL);
    setPassword(DEMO_PASSWORD);
    setDemoFilled(true);
    setError(null);
  }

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
              setDemoFilled(false);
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
              setDemoFilled(false);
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

        {demoFilled ? (
          <div className="rounded-[13px] border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-7 text-amber-800">
            <Chip className="mb-1.5 bg-amber-100 text-amber-800">حساب عرض تجريبي</Chip>
            <p>
              ده حساب عرض ببيانات تجريبية عشان تشوف النظام بيشتغل إزاي — اضغط «تسجيل الدخول»
              واتفرّج، والبيانات اللي فيه مش بيانات محل حقيقي.
            </p>
          </div>
        ) : null}

        <FormError message={error} />

        <button type="submit" disabled={submitting} className={`${btnPrimary} w-full py-3.5 text-[17px]`}>
          {submitting ? 'جاري الدخول…' : 'تسجيل الدخول'}
        </button>

        <button type="button" onClick={fillDemo} className={`${btnGhost} w-full`}>
          <Sparkles size={18} />
          دخول تجريبي — املأ بيانات حساب العرض
          <Num>demo@saleh.local</Num>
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
