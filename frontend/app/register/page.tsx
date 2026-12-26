'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Building2, Mail, Store, Warehouse } from 'lucide-react';
import { api, type StoreType } from '@/lib/api';
import { emailError, passwordError, phoneError, requiredError } from '@/lib/validate';
import AuthLayout from '@/components/AuthLayout';
import { Field, FormError, btnLime, inputCls } from '@/components/ui';

const STORE_TYPES: { value: StoreType; label: string; icon: typeof Store }[] = [
  { value: 'shop', label: 'محل', icon: Store },
  { value: 'hyper', label: 'هايبر', icon: Building2 },
  { value: 'warehouse', label: 'مخزن', icon: Warehouse },
];

export default function RegisterPage() {
  const router = useRouter();
  const [storeName, setStoreName] = useState('');
  const [storeType, setStoreType] = useState<StoreType>('shop');
  const [ownerName, setOwnerName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | null>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const errs = {
      storeName: requiredError(storeName, 'اسم المحل'),
      email: emailError(email),
      password: passwordError(password),
      phone: phoneError(phone),
    };
    setFieldErrors(errs);
    if (Object.values(errs).some(Boolean)) return;
    setSubmitting(true);
    setError(null);
    try {
      await api.register({
        storeName: storeName.trim(),
        storeType,
        ...(ownerName.trim() ? { ownerName: ownerName.trim() } : {}),
        ...(phone.trim() ? { phone: phone.trim() } : {}),
        email: email.trim(),
        password,
      });
      router.push('/dashboard');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'حصل خطأ — حاول تاني');
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="سجّل محلك في صالِح"
      sub="دقيقة واحدة وتقدر تتابع صلاحية كل منتج عندك، والتنبيهات توصلك بدري قبل ما البضاعة تبقى خسارة."
    >
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <Field label="اسم المحل / الهايبر / المخزن" required error={fieldErrors.storeName}>
          <input
            className={inputCls}
            value={storeName}
            onChange={(e) => setStoreName(e.target.value)}
            placeholder="مثال: سوبر ماركت النور"
            autoFocus
          />
        </Field>

        <div>
          <span className="mb-1.5 block text-sm font-bold text-gray-700">نوع النشاط <span className="text-red-600">*</span> <span className="text-xs font-bold text-red-600">مطلوب</span></span>
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="نوع النشاط">
            {STORE_TYPES.map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={storeType === value}
                onClick={() => setStoreType(value)}
                className={`flex items-center justify-center gap-2 rounded-xl px-3 py-3 font-bold transition ${
                  storeType === value
                    ? 'bg-pine text-white'
                    : 'bg-white text-gray-600 ring-1 ring-gray-200 hover:bg-brand-soft'
                }`}
              >
                <Icon size={18} />
                {label}
              </button>
            ))}
          </div>
        </div>

        <Field label="اسم المسؤول (اختياري)">
          <input
            className={inputCls}
            value={ownerName}
            onChange={(e) => setOwnerName(e.target.value)}
            placeholder="اسمك أو اسم مدير المحل"
          />
        </Field>

        <Field label="رقم التليفون (اختياري)" error={fieldErrors.phone}>
          <input
            className={`${inputCls} num`}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            inputMode="tel"
            autoComplete="tel"
            placeholder="01001234567"
            dir="ltr"
            style={{ textAlign: 'right' }}
          />
        </Field>

        <Field label="الإيميل" required error={fieldErrors.email}>
          <input
            className={`${inputCls} num`}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            type="email"
            dir="ltr"
            style={{ textAlign: 'right' }}
            placeholder="store@example.com"
            autoComplete="email"
          />
        </Field>
        <div className="-mt-1 flex items-start gap-2.5 rounded-[13px] bg-brand-soft px-4 py-3 text-sm leading-7 text-lime-900">
          <Mail size={18} className="mt-1 flex-none" />
          <p>
            ملخص التنبيهات اليومي بيتبعت على الإيميل ده (قبل الانتهاء بـ14 و7 و3 ويوم ويوم الانتهاء، حسب إعداداتك) بعد تفعيل خدمة الإيميل، وتقدر تربط تيليجرام كمان — فاكتب الإيميل صح.
          </p>
        </div>

        <Field label="كلمة السر" required error={fieldErrors.password} hint="8 حروف أو أرقام على الأقل">
          <input
            className={`${inputCls} num`}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            type="password"
            dir="ltr"
            style={{ textAlign: 'right' }}
            placeholder="••••••••"
            autoComplete="new-password"
          />
        </Field>

        <FormError message={error} />

        <button type="submit" disabled={submitting} className={`${btnLime} w-full py-3.5 text-[17px]`}>
          {submitting ? 'جاري إنشاء الحساب…' : 'إنشاء الحساب وابدأ المتابعة'}
        </button>

        <p className="text-center text-sm text-gray-500">
          عندك حساب أصلاً؟{' '}
          <Link href="/login" className="font-bold text-brand-dark underline-offset-2 hover:underline">
            سجّل دخولك
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
