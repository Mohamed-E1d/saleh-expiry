'use client';

import { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { isIos, isStandalone } from '@/lib/pwa';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'saleh-install-dismissed-at';
const DISMISS_DAYS = 14;

/**
 * تسجيل الـ service worker + بانر تثبيت صالِح على الموبايل.
 * أندرويد/كروم: زرار تثبيت فعلي. آيفون: شرح خطوات الإضافة للشاشة الرئيسية.
 */
export function Pwa() {
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosHelp, setShowIosHelp] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined);
    }
    if (isStandalone()) return;
    const dismissedAt = Number(window.localStorage.getItem(DISMISS_KEY) ?? 0);
    if (dismissedAt && Date.now() - dismissedAt < DISMISS_DAYS * 24 * 60 * 60 * 1000) return;

    const onPrompt = (event: Event) => {
      event.preventDefault();
      const dismissed = Number(window.localStorage.getItem(DISMISS_KEY) ?? 0);
      if (dismissed && Date.now() - dismissed < DISMISS_DAYS * 24 * 60 * 60 * 1000) return;
      setInstallEvent(event as BeforeInstallPromptEvent);
      setVisible(true);
    };
    const onInstalled = () => {
      window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
      setVisible(false);
    };
    window.addEventListener('appinstalled', onInstalled);
    window.addEventListener('beforeinstallprompt', onPrompt);
    if (isIos()) {
      setShowIosHelp(true);
      setVisible(true);
    }
    return () => { window.removeEventListener('beforeinstallprompt', onPrompt); window.removeEventListener('appinstalled', onInstalled); };
  }, []);

  function dismiss() {
    window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
    setVisible(false);
  }

  async function install() {
    if (!installEvent) return;
    await installEvent.prompt();
    const choice = await installEvent.userChoice.catch(() => null);
    if (choice?.outcome === 'accepted') setVisible(false);
    else dismiss();
    setInstallEvent(null);
  }

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-label="تثبيت تطبيق صالِح"
      className="fixed bottom-3 right-3 z-50 w-[calc(100vw-1.5rem)] max-w-sm rounded-[18px] bg-pine p-4 text-white shadow-2xl sm:inset-x-auto sm:left-4 sm:right-auto sm:mx-0"
      style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
    >
      <button
        type="button"
        onClick={dismiss}
        aria-label="إغلاق"
        className="absolute left-3 top-3 rounded-full p-1 text-emerald-100/70 hover:text-white"
      >
        <X size={16} />
      </button>
      <div className="flex items-start gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/icons/icon-192.png"
          alt=""
          width={48}
          height={48}
          className="flex-none rounded-[12px]"
        />
        <div className="min-w-0">
          <h3 className="font-bold">ثبّت صالِح على موبايلك</h3>
          <p className="mt-0.5 text-[13px] leading-6 text-emerald-100/85">
            هيبقى أيقونة على الشاشة الرئيسية ويفتح زي أبلكيشن، والتنبيهات توصلك حتى وهو مقفول.
          </p>
          {installEvent ? (
            <button
              type="button"
              onClick={install}
              className="mt-3 inline-flex items-center gap-2 rounded-full bg-brand px-5 py-2.5 text-sm font-bold text-pine-deep"
            >
              <Download size={16} /> تثبيت التطبيق
            </button>
          ) : showIosHelp ? (
            <p className="mt-2 flex items-center gap-1.5 text-[13px] font-bold leading-6 text-lime-200">
              <Share size={15} />
              اضغط زر المشاركة تحت، وبعدين «إضافة إلى الشاشة الرئيسية»
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
