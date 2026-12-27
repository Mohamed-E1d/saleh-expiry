'use client';

/** أدوات PWA: تسجيل الـ service worker واشتراك تنبيهات Push على الجهاز الحالي. */

export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as { standalone?: boolean }).standalone === true
  );
}

export function isIos(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

export function pushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i);
  return output;
}

export async function currentPushSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null;
  const registration = await navigator.serviceWorker.ready;
  return registration.pushManager.getSubscription();
}

/**
 * تفعيل تنبيهات Push على الجهاز ده: إذن المتصفح + اشتراك + تسجيله عند السيرفر.
 * بيرجع رسالة عربية جاهزة للعرض.
 */
export async function enablePushOnThisDevice(vapidPublicKey: string): Promise<string> {
  if (!pushSupported()) {
    throw new Error(
      isIos()
        ? 'على آيفون لازم تثبّت صالِح على الشاشة الرئيسية الأول (مشاركة ← إضافة إلى الشاشة الرئيسية) وبعدين فعّل التنبيهات من جواه'
        : 'المتصفح ده مش بيدعم تنبيهات التطبيق — جرّب كروم على الموبايل',
    );
  }
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error('إذن الإشعارات اترفض — فعّله من إعدادات المتصفح للموقع ده وحاول تاني');
  }
  const registration = await navigator.serviceWorker.ready;
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidPublicKey) as BufferSource,
    });
  }
  const json = subscription.toJSON();
  const { api } = await import('./api');
  const res = await api.subscribePush({
    endpoint: subscription.endpoint,
    keys: { p256dh: json.keys?.p256dh ?? '', auth: json.keys?.auth ?? '' },
    userAgent: navigator.userAgent,
  });
  return res.message ?? 'اتفعّلت تنبيهات التطبيق على الجهاز ده';
}

/** إلغاء اشتراك الجهاز ده من التنبيهات (عند السيرفر وفي المتصفح). */
export async function disablePushOnThisDevice(): Promise<void> {
  const subscription = await currentPushSubscription();
  if (!subscription) return;
  const { api } = await import('./api');
  await api.unsubscribePush(subscription.endpoint).catch(() => undefined);
  await subscription.unsubscribe().catch(() => false);
}
