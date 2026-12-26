'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Building2, KeyRound, Store, Warehouse } from 'lucide-react';
import { api, type StoreType } from '@/lib/api';
import { passwordError, phoneError, requiredError } from '@/lib/validate';
import { useCurrentUser, useSetCurrentUser } from '@/components/AuthGuard';
import {
  Card,
  Field,
  FormError,
  PageHeader,
  SuccessNote,
  btnLime,
  btnPrimary,
  inputCls,
} from '@/components/ui';

const STORE_TYPES: { value: StoreType; label: string; icon: typeof Store }[] = [
  { value: 'shop', label: 'محل', icon: Store },
  { value: 'hyper', label: 'هايبر', icon: Building2 },
  { value: 'warehouse', label: 'مخزن', icon: Warehouse },
];

export default function SettingsPage() {
  const user = useCurrentUser();
  const setCurrentUser = useSetCurrentUser();

  const [storeName, setStoreName] = useState('');
  const [storeType, setStoreType] = useState<StoreType>('shop');
  const [ownerName, setOwnerName] = useState('');
  const [phone, setPhone] = useState('');
  const [accountErrors, setAccountErrors] = useState<Record<string, string | null>>({});
  const [savingAccount, setSavingAccount] = useState(false);
  const [accountError, setAccountError] = useState<string | null>(null);
  const [accountSuccess, setAccountSuccess] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordErrors, setPasswordErrors] = useState<Record<string, string | null>>({});
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordFormError, setPasswordFormError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setStoreName(user.storeName ?? '');
    setStoreType(user.storeType ?? 'shop');
    setOwnerName(user.ownerName ?? '');
    setPhone(user.phone ?? '');
  }, [user]);

  async function submitAccount(e: FormEvent) {
    e.preventDefault();
    const errs = {
      storeName: requiredError(storeName, 'اسم المحل'),
      phone: phoneError(phone),
    };
    setAccountErrors(errs);
    if (Object.values(errs).some(Boolean)) return;
    setSavingAccount(true);
    setAccountError(null);
    setAccountSuccess(null);
    try {
      const updated = await api.updateAccount({
        storeName: storeName.trim(),
        storeType,
        ownerName: ownerName.trim(),
        phone: phone.trim(),
      });
      if (updated && updated.storeName) setCurrentUser(updated);
      else if (user)
        setCurrentUser({
          ...user,
          storeName: storeName.trim(),
          storeType,
          ownerName: ownerName.trim() || null,
          phone: phone.trim() || null,
        });
      setAccountSuccess('اتحفظت بيانات المحل');
    } catch (err) {
      setAccountError(err instanceof Error ? err.message : 'حصل خطأ — حاول تاني');
    } finally {
      setSavingAccount(false);
    }
  }

  async function submitPassword(e: FormEvent) {
    e.preventDefault();
    const errs: Record<string, string | null> = {
      currentPassword: currentPassword ? null : 'كلمة السر الحالية مطلوبة',
      newPassword: passwordError(newPassword, 'كلمة السر الجديدة'),
      confirmPassword: !confirmPassword
        ? 'تأكيد كلمة السر مطلوب'
        : confirmPassword !== newPassword
          ? 'تأكيد كلمة السر مش زي كلمة السر الجديدة'
          : null,
    };
    if (!errs.newPassword && newPassword === currentPassword) {
      errs.newPassword = 'كلمة السر الجديدة لازم تكون مختلفة عن الحالية';
    }
    setPasswordErrors(errs);
    if (Object.values(errs).some(Boolean)) return;
    setSavingPassword(true);
    setPasswordFormError(null);
    setPasswordSuccess(null);
    try {
      await api.changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordSuccess('اتغيّرت كلمة السر — استخدم الجديدة في الدخول الجاي');
    } catch (err) {
      setPasswordFormError(err instanceof Error ? err.message : 'حصل خطأ — حاول تاني');
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <div className="min-w-0 overflow-x-clip">
      <PageHeader
        title="إعدادات الحساب"
        sub="بيانات المحل ورقم التليفون وكلمة السر — إعدادات التنبيهات نفسها في صفحة التنبيهات"
      />

      <section className="grid min-w-0 items-start gap-4 lg:grid-cols-2">
        <Card>
          <h3 className="mb-4 text-[17px] font-bold text-pine">بيانات المحل</h3>
          {accountSuccess ? <SuccessNote message={accountSuccess} /> : null}
          <form noValidate onSubmit={submitAccount} className="flex flex-col gap-4">
            <Field label="اسم المحل / الهايبر / المخزن" required error={accountErrors.storeName}>
              <input
                className={inputCls}
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                placeholder="مثال: سوبر ماركت النور"
              />
            </Field>

            <div>
              <span className="mb-1.5 block text-sm font-bold text-gray-700">
                نوع النشاط <span className="text-red-600">*</span>{' '}
                <span className="text-xs font-bold text-red-600">مطلوب</span>
              </span>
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
                        : 'bg-cream text-gray-600 hover:bg-brand-soft'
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

            <Field label="رقم التليفون (اختياري)" error={accountErrors.phone}>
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

            <Field label="الإيميل" hint="إيميل الدخول والتنبيهات — مش بييتغيّر من هنا">
              <input
                className={`${inputCls} num bg-gray-50 text-gray-500`}
                value={user?.email ?? ''}
                readOnly
                dir="ltr"
                style={{ textAlign: 'right' }}
              />
            </Field>

            <FormError message={accountError} />
            <button type="submit" disabled={savingAccount} className={`${btnLime} w-full`}>
              {savingAccount ? 'جاري الحفظ…' : 'احفظ بيانات المحل'}
            </button>
          </form>
        </Card>

        <Card>
          <h3 className="mb-4 flex items-center gap-2 text-[17px] font-bold text-pine">
            <KeyRound size={19} /> تغيير كلمة السر
          </h3>
          {passwordSuccess ? <SuccessNote message={passwordSuccess} /> : null}
          <form noValidate onSubmit={submitPassword} className="flex flex-col gap-4">
            <Field label="كلمة السر الحالية" required error={passwordErrors.currentPassword}>
              <input
                className={`${inputCls} num`}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                type="password"
                dir="ltr"
                style={{ textAlign: 'right' }}
                placeholder="••••••••"
                autoComplete="current-password"
              />
            </Field>
            <Field
              label="كلمة السر الجديدة"
              required
              error={passwordErrors.newPassword}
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
              />
            </Field>
            <Field label="تأكيد كلمة السر الجديدة" required error={passwordErrors.confirmPassword}>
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
            <FormError message={passwordFormError} />
            <button type="submit" disabled={savingPassword} className={`${btnPrimary} w-full`}>
              {savingPassword ? 'جاري التغيير…' : 'غيّر كلمة السر'}
            </button>
          </form>
        </Card>
      </section>
    </div>
  );
}
