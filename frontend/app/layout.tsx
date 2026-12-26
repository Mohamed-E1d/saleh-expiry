import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import './globals.css';

export const metadata: Metadata = {
  title: 'صالِح — متابعة صلاحية المنتجات',
  description:
    'تابع صلاحية كل منتج قبل ما يبقى خسارة: دفعات بتاريخ انتهائها، بيع بخصم FEFO تلقائي، وملخص تنبيهات يومي على الإيميل أو تيليجرام بعد التفعيل/الربط.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
