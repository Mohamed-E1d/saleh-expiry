import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import './globals.css';
import { Pwa } from '@/components/Pwa';

export const metadata: Metadata = {
  title: 'صالِح — متابعة صلاحية المنتجات',
  description:
    'تابع صلاحية كل منتج قبل ما يبقى خسارة: دفعات بتاريخ انتهائها، بيع بخصم FEFO تلقائي، وتنبيهات توصلك على موبايلك أو الإيميل قبل الانتهاء.',
  applicationName: 'صالِح',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/icons/favicon-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  appleWebApp: {
    capable: true,
    title: 'صالِح',
    statusBarStyle: 'default',
  },
  formatDetection: { telephone: false },
  other: { 'apple-mobile-web-app-capable': 'yes' },
};

export const viewport: Viewport = {
  themeColor: '#0b3d2e',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <body className="min-h-screen antialiased">
        {children}
        <Pwa />
      </body>
    </html>
  );
}
