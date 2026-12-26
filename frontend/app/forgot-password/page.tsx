'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { MailWarning } from 'lucide-react';
import { api } from '@/lib/api';
import { emailError } from '@/lib/validate';
import AuthLayout from '@/components/AuthLayout';
import { Field, FormError, btnPrimary, inputCls } from '@/components/ui';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ emailConfigured: boolean; message?: string } | null>(
    null,
  );

  async function submit(e: FormEvent) {
    e.preventDefault();
    const err = emailError(email);
    setFieldError(err);
    if (err) return;
    setSubmitting(true);
    setError(null);
    setResult(null);
    try {
      const res = await api.forgotPassword(email.trim());
      setResult({ emailConfigured: res.emailConfigured !== false, message: res.message });
    } catch (err2) {
      setError(err2 instanceof Error ? err2.message : 'حصل خطأ — حاول تاني');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="نسيت كلمة السر؟"
      sub="اكتب إيميل الحساب وهنبعت لك لينك تعيين كلمة سر جديدة — لو خدمة الإيميل مفعّلة."
    >
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <Field label="الإيميل" required error={fieldError}>
          <input
            className={`${inputCls} num`}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            type="email"
            dir="ltr"
            style={{ textAlign: 'right' }}
            placeholder="store@example.com"
            autoComplete="email"
            autoFocus
          />
        </Field>

        {result ? (
          result.emailConfigured ? (
            <div
              role="status"
              className="rounded-[13px] border border-lime-200 bg-brand-soft px-4 py-3 text-sm font-bold leading-7 text-lime-800"
            >
              {result.message ||
                'لو الإيميل ده مسجّل عندنا، هيوصلك لينك تعيين كلمة سر جديدة على الإيميل — افتحه واكتب كلمة سر جديدة. لو ما وصلش، بص في السبام أو جرّب تاني.'}
            </div>
          ) : (
            <div
              role="alert"
              className="flex gap-2.5 rounded-[13px] border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-bold leading-7 text-amber-800"
            >
              <MailWarning size={19} className="mt-1 flex-none" />
              <p>
                خدمة الإيميل مش مفعّلة حالياً، فمش هنقدر نبعت لينك الاستعادة فعلياً دلوقتي
                {result.message ? <> — {result.message}</> : null}. جرّب تفتكر كلمة السر وتسجّل
                دخول، أو تواصل مع إدارة النظام عشان تعيد تعيينها لك.
              </p>
            </div>
          )
        ) : null}

        <FormError message={error} />

        <button
          type="submit"
          disabled={submitting}
          className={`${btnPrimary} w-full py-3.5 text-[17px]`}
        >
          {submitting ? 'جاري الإرسال…' : 'ابعت لينك الاستعادة'}
        </button>

        <p className="text-center text-sm text-gray-500">
          افتكرتها؟{' '}
          <Link
            href="/login"
            className="font-bold text-brand-dark underline-offset-2 hover:underline"
          >
            ارجع لتسجيل الدخول
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
