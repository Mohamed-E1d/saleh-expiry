'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  Home,
  LayoutDashboard,
  LogOut,
  Package,
  Settings,
} from 'lucide-react';
import { api, type User } from '@/lib/api';
import { STORE_TYPE_LABEL } from '@/lib/format';
import { Logo, Num } from './ui';

const NAV = [
  { href: '/dashboard', label: 'لوحة المتابعة', shortLabel: 'متابعة', icon: LayoutDashboard },
  { href: '/products', label: 'المنتجات والدفعات', shortLabel: 'منتجات', icon: Package },
  { href: '/alerts', label: 'التنبيهات', shortLabel: 'تنبيهات', icon: Bell },
  { href: '/movements', label: 'سجل الحركات', shortLabel: 'حركات', icon: ArrowLeftRight },
  { href: '/reports', label: 'التقارير', shortLabel: 'تقارير', icon: BarChart3 },
];

export default function AppShell({ user, children }: { user: User; children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);
  const [alertCount, setAlertCount] = useState<number | null>(null);

  async function logout() {
    setLoggingOut(true);
    try {
      await api.logout();
    } catch {
      // حتى لو الطلب فشل، بنخرج المستخدم من الواجهة
    }
    router.replace('/login');
    router.refresh();
  }

  // رقم التنبيهات من نفس مصدر الداشبورد وصفحة التنبيهات: kpis.alerts
  useEffect(() => {
    let controller = new AbortController();
    const refresh = () => {
      controller.abort();
      controller = new AbortController();
      api
        .dashboard(controller.signal)
        .then((d) => setAlertCount(d.kpis.alerts ?? d.urgent.length))
        .catch(() => undefined);
    };
    refresh();
    window.addEventListener('saleh:data-changed', refresh);
    return () => {
      controller.abort();
      window.removeEventListener('saleh:data-changed', refresh);
    };
  }, [pathname]);

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="min-h-screen overflow-x-clip lg:grid lg:grid-cols-[230px_minmax(0,1fr)]">
      {/* سايدبار الديسكتوب */}
      <aside className="sticky top-0 hidden h-screen flex-col bg-pine px-5 py-7 text-emerald-100 lg:flex">
        <Link href="/" aria-label="صالِح — الرئيسية">
          <Logo light />
        </Link>
        <div className="mb-9 mt-3 rounded-xl bg-white/5 px-4 py-3">
          <p className="truncate font-bold text-white">{user.storeName}</p>
          <p className="mt-0.5 text-[12px] text-pine-soft">
            {STORE_TYPE_LABEL[user.storeType] ?? user.storeType}
            {user.ownerName ? <> · {user.ownerName}</> : null}
          </p>
          <p
            className="num mt-0.5 truncate text-[12px] text-pine-soft"
            dir="ltr"
            style={{ textAlign: 'right' }}
          >
            {user.email}
          </p>
        </div>
        <nav className="flex flex-col gap-1.5">
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className={`flex items-center justify-between rounded-xl px-4 py-3 text-[15px] font-bold transition ${
                isActive(href) ? 'bg-brand text-ink' : 'text-emerald-100 hover:bg-white/10'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon size={19} />
                {label}
              </span>
              {href === '/alerts' && alertCount ? (
                <span className="rounded-full bg-red-600 px-2.5 py-0.5 text-xs font-bold text-white">
                  <Num>{alertCount}</Num>
                </span>
              ) : null}
            </Link>
          ))}
        </nav>
        <div className="mt-auto">
          <Link
            href="/settings"
            className={`flex items-center gap-2.5 rounded-xl px-4 py-3 text-[15px] font-bold transition ${
              isActive('/settings')
                ? 'bg-brand text-ink'
                : 'text-pine-soft hover:bg-white/10 hover:text-white'
            }`}
          >
            <Settings size={19} />
            إعدادات الحساب
          </Link>
          <Link
            href="/"
            className="flex items-center gap-2.5 rounded-xl px-4 py-3 text-[15px] font-bold text-pine-soft transition hover:bg-white/10 hover:text-white"
          >
            <Home size={19} />
            الصفحة الرئيسية
          </Link>
          <button
            type="button"
            onClick={logout}
            disabled={loggingOut}
            className="flex w-full items-center gap-2.5 rounded-xl px-4 py-3 text-[15px] font-bold text-red-300 transition hover:bg-white/10 hover:text-red-200 disabled:opacity-50"
          >
            <LogOut size={19} />
            {loggingOut ? 'جاري الخروج…' : 'تسجيل الخروج'}
          </button>
        </div>
      </aside>

      <div className="min-w-0">
        {/* هيدر الموبايل */}
        <header className="sticky top-0 z-40 flex items-center justify-between gap-2 bg-cream/95 px-4 py-3 backdrop-blur lg:hidden">
          <div className="min-w-0">
            <Link href="/" aria-label="صالِح — الرئيسية">
              <Logo />
            </Link>
            <p className="truncate text-xs font-bold text-gray-500">
              {user.storeName} · {STORE_TYPE_LABEL[user.storeType] ?? user.storeType}
            </p>
          </div>
          <div className="flex flex-none items-center gap-2">
            <Link
              href="/settings"
              aria-label="إعدادات الحساب"
              className={`rounded-full bg-white p-2.5 shadow-sm ${
                isActive('/settings') ? 'text-brand-dark' : 'text-pine'
              }`}
            >
              <Settings size={20} />
            </Link>
            <Link
              href="/alerts"
              aria-label="التنبيهات"
              className="relative rounded-full bg-white p-2.5 text-pine shadow-sm"
            >
              <Bell size={20} />
              {alertCount ? (
                <span className="absolute -left-1 -top-1 rounded-full bg-red-600 px-1.5 text-[11px] font-bold text-white">
                  <Num>{alertCount}</Num>
                </span>
              ) : null}
            </Link>
            <button
              type="button"
              onClick={logout}
              disabled={loggingOut}
              aria-label="تسجيل الخروج"
              className="rounded-full bg-white p-2.5 text-red-600 shadow-sm disabled:opacity-50"
            >
              <LogOut size={20} />
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl overflow-x-clip px-4 pb-28 pt-2 sm:px-6 lg:px-10 lg:py-8 lg:pb-12">
          {children}
        </main>
      </div>

      {/* ناف الموبايل السفلي — 5 عناصر بأسماء قصيرة */}
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        {NAV.map(({ href, shortLabel, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className={`relative flex min-w-0 flex-col items-center gap-1 px-1 py-2.5 text-[11px] font-bold ${
              isActive(href) ? 'text-brand-dark' : 'text-gray-500'
            }`}
          >
            <Icon size={21} />
            <span className="truncate">{shortLabel}</span>
            {href === '/alerts' && alertCount ? (
              <span className="absolute right-1/2 top-1 translate-x-6 rounded-full bg-red-600 px-1.5 text-[10px] font-bold text-white">
                <Num>{alertCount}</Num>
              </span>
            ) : null}
          </Link>
        ))}
      </nav>
    </div>
  );
}
