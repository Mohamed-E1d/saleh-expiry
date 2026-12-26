'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { api, type User } from '@/lib/api';
import AppShell from './AppShell';
import { Logo, Skeleton } from './ui';

interface UserContextValue {
  user: User | null;
  setUser: (user: User) => void;
}

const UserContext = createContext<UserContextValue>({ user: null, setUser: () => {} });

/** المستخدم المسجّل — متاح لأي صفحة جوه النظام (اسم المحل، الإيميل…) */
export function useCurrentUser(): User | null {
  return useContext(UserContext).user;
}

/** تحديث بيانات المستخدم المعروضة (بعد تعديل الحساب) من غير إعادة تحميل */
export function useSetCurrentUser(): (user: User) => void {
  return useContext(UserContext).setUser;
}

/**
 * حماية صفحات النظام: من غير جلسة (GET /api/v1/auth/me) يروح /login.
 * أثناء التحقق بنعرض هيكل تحميل بدل ما الصفحة تومض أو تطلب بيانات على الفاضي.
 */
export default function AuthGuard({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    api
      .me(controller.signal)
      .then((me) => {
        if (controller.signal.aborted) return;
        setUser(me);
        setChecking(false);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        router.replace('/login');
      });
    return () => controller.abort();
  }, [router]);

  if (checking || !user) {
    return (
      <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
        <Logo />
        <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4" role="status" aria-label="جاري التحقق من الجلسة">
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
        </div>
        <Skeleton className="mt-4 h-72" />
      </div>
    );
  }

  return (
    <UserContext.Provider value={{ user, setUser: (u) => setUser((prev) => ({ ...(prev as User), ...u })) }}>
      <AppShell user={user}>{children}</AppShell>
    </UserContext.Provider>
  );
}
