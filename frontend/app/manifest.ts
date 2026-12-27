import type { MetadataRoute } from 'next';

/** PWA manifest — بيخلي صالِح يتثبت على الموبايل بأيقونة ويفتح زي أبلكيشن. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'صالِح — متابعة صلاحية المنتجات',
    short_name: 'صالِح',
    description:
      'تابع صلاحية كل منتج قبل ما يبقى خسارة: دفعات بتاريخ انتهائها، بيع FEFO، وتنبيهات توصلك على موبايلك قبل الانتهاء.',
    lang: 'ar',
    dir: 'rtl',
    start_url: '/dashboard',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#f7f9f6',
    theme_color: '#0b3d2e',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      {
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      {
        name: 'التنبيهات',
        short_name: 'تنبيهات',
        url: '/alerts',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
      },
      {
        name: 'المنتجات والدفعات',
        short_name: 'منتجات',
        url: '/products',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
      },
    ],
  };
}
