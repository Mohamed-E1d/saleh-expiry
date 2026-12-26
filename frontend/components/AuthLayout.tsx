'use client';

import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { BellRing, Layers, Percent } from 'lucide-react';
import { Logo } from './ui';

const POINTS = [
  { icon: Layers, text: 'كل دفعة بكمّيتها وتاريخ انتهائها، والبيع بيخصم تلقائياً من الأقرب انتهاءً الأول (FEFO)' },
  { icon: BellRing, text: 'ملخص تنبيهات يومي مجدول قبل 14 و7 و3 ويوم ويوم الانتهاء — بيتبعت فعلياً بعد تفعيل الإيميل أو ربط تيليجرام، مع تجربة إرسال فورية' },
  { icon: Percent, text: 'اقتراح نسبة خصم لكل دفعة قربت تنتهي قبل ما تبقى خسارة' },
];

export default function AuthLayout({
  title,
  sub,
  children,
}: {
  title: string;
  sub: string;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto grid min-h-screen w-full max-w-7xl lg:grid-cols-[1fr_1.05fr]">
      <div className="flex flex-col px-4 py-6 sm:px-10 lg:px-14 lg:py-10">
        <Link href="/" aria-label="صالِح — الرئيسية" className="self-start">
          <Logo />
        </Link>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">
          <h1 className="text-3xl font-bold text-pine">{title}</h1>
          <p className="mb-7 mt-2 leading-8 text-gray-500">{sub}</p>
          {children}
        </div>
      </div>

      <div className="relative hidden lg:block">
        <Image
          src="/images/hero"
          alt="رفوف سوبر ماركت مليانة منتجات"
          fill
          priority
          className="object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-pine-deep/90 via-pine/40 to-transparent" />
        <div className="absolute inset-x-10 bottom-10 rounded-[22px] bg-white/95 p-7 shadow-2xl">
          <h2 className="mb-4 text-xl font-bold text-pine">
            تابع صلاحية كل منتج، قبل ما يبقى خسارة
          </h2>
          <ul className="flex flex-col gap-3.5">
            {POINTS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-start gap-3 text-[15px] leading-7 text-gray-600">
                <span className="mt-0.5 flex h-9 w-9 flex-none items-center justify-center rounded-[10px] bg-brand-soft text-lime-800">
                  <Icon size={18} />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
