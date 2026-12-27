import Image from 'next/image';
import Link from 'next/link';
import { ArrowLeft, BellRing, Layers, Percent, BarChart3 } from 'lucide-react';
import { Chip, Logo, Num, btnGhost, btnLime, btnPrimary } from '@/components/ui';

const STEPS = [
  { n: '1', title: 'سجّل المنتج', text: 'الاسم والصورة والكمية اللي وصلت' },
  { n: '2', title: 'اكتب تاريخ الانتهاء', text: 'كل دفعة بتاريخها، لوحدها' },
  { n: '3', title: 'اتصرّف في الوقت الصح', text: 'ملخص يومي قبل 14 و7 و3 ويوم ويوم الانتهاء' },
];

const FEATURES = [
  {
    icon: Layers,
    title: 'بيع بخصم FEFO تلقائي',
    text: 'اكتب كمية البيع على المنتج، والنظام بيخصمها فعلياً من الدفعة الأقرب انتهاءً الأول، ولو خلصت يكمّل من اللي بعدها — وبيوريك اتخصم كام من كل دفعة.',
  },
  {
    icon: BellRing,
    title: 'ملخص تنبيهات يومي مجدول',
    text: 'ثبّت صالِح على موبايلك زي أبلكيشن، وهيوصلك إشعار بالملخص اليومي بكل اللي قرب ينتهي (قبل 14 و7 و3 ويوم ويوم الانتهاء، حسب إعداداتك) حتى والتطبيق مقفول — وكمان على الإيميل أو تيليجرام بعد تفعيلهم من صفحة التنبيهات.',
  },
  {
    icon: Percent,
    title: 'عروض قبل الخسارة',
    text: 'النظام بيقترح نسبة خصم لكل دفعة قربت تنتهي، وتسجّل العرض عليها بضغطة واحدة.',
  },
  {
    icon: BarChart3,
    title: 'قيمة معرّضة للخسارة',
    text: 'تقارير بالتصنيف والحالة بتقولك فلوسك المحبوسة في منتجات قربت تنتهي قد إيه بالظبط.',
  },
];

export default function HomePage() {
  return (
    <div className="mx-auto w-full max-w-7xl">
      <nav className="flex items-center justify-between px-4 py-5 sm:px-8 lg:px-14">
        <Logo />
        <div className="hidden items-center gap-9 text-[15px] font-bold text-gray-600 md:flex">
          <a href="#how" className="transition hover:text-pine">
            بيشتغل إزاي؟
          </a>
          <a href="#features" className="transition hover:text-pine">
            المميزات
          </a>
          <Link href="/login" className="transition hover:text-pine">
            تسجيل الدخول
          </Link>
        </div>
        <Link href="/register" className={btnLime}>
          سجّل محلك مجاناً
        </Link>
      </nav>

      <section className="grid items-center gap-10 px-4 pt-4 sm:px-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-11 lg:px-14">
        <div>
          <Chip className="bg-green-100 text-green-800">للمحلات والسوبر ماركت والمخازن</Chip>
          <h1 className="mt-4 text-4xl font-bold leading-[1.35] text-pine sm:text-5xl lg:text-[54px]">
            تابع صلاحية كل منتج،
            <br />
            قبل ما يبقى <span className="text-brand-dark">خسارة.</span>
          </h1>
          <p className="mb-7 mt-5 max-w-xl text-lg leading-[1.9] text-gray-600">
            سجّل كل دفعة بكمّيتها وتاريخ انتهائها، وصالِح يرتّب لك اللي قرب ينتهي الأول ويبلّغك
            بدري — تعمل عرض، تنقلها لفرع تاني، أو تتصرّف فيها قبل ما تترمي.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/register" className={btnPrimary}>
              سجّل محلك
              <ArrowLeft size={18} />
            </Link>
            <Link href="/login" className={btnGhost}>
              شوف النظام بيشتغل إزاي
            </Link>
          </div>
          <p className="mt-5 text-sm leading-7 text-gray-500">
            ثبّته على موبايلك من المتصفح وهيبقى أيقونة على الشاشة الرئيسية، وتنبيهات الصلاحية
            توصلك إشعار على الجهاز حتى والتطبيق مقفول — وكمان ملخص يومي على الإيميل أو تيليجرام.
          </p>
        </div>

        <div className="relative">
          <Image
            src="/images/hero"
            alt="رفوف سوبر ماركت مليانة منتجات"
            width={1200}
            height={860}
            priority
            className="h-[340px] w-full rounded-[26px] object-cover sm:h-[430px]"
          />
          <div className="absolute bottom-5 right-5 w-[calc(100%-2.5rem)] max-w-[340px] rounded-[18px] border-t-[5px] border-red-600 bg-white p-5 shadow-[0_24px_50px_rgba(11,61,46,0.28)]">
            <Chip className="bg-red-100 text-red-700">باقي يومين على الانتهاء</Chip>
            <h3 className="mt-2.5 font-bold">لبن كامل الدسم 1 لتر</h3>
            <p className="mb-3 mt-1.5 text-sm leading-7 text-gray-500">
              متبقي <Num>48</Num> علبة من دفعة <Num>B-1038</Num> — تنتهي <Num>28/12/2026</Num>.
              عرض النهارده أرخص من خسارتها كلها.
            </p>
            <Link
              href="/register"
              className="inline-flex items-center gap-2 rounded-[14px] bg-brand px-5 py-2.5 text-sm font-bold text-ink transition hover:bg-brand-dark hover:text-white"
            >
              سجّل عرض <Num>20%</Num>
            </Link>
          </div>
        </div>
      </section>

      <section id="how" className="grid gap-4 px-4 py-10 sm:px-8 md:grid-cols-3 lg:px-14">
        {STEPS.map((step) => (
          <div key={step.n} className="flex items-center gap-4 rounded-[18px] bg-white px-6 py-5">
            <div className="num flex h-[46px] w-[46px] flex-none items-center justify-center rounded-[14px] bg-brand-soft text-xl font-bold text-lime-800">
              {step.n}
            </div>
            <div>
              <h4 className="font-bold">{step.title}</h4>
              <p className="mt-0.5 text-sm leading-6 text-gray-500">{step.text}</p>
            </div>
          </div>
        ))}
      </section>

      <section id="features" className="px-4 pb-14 sm:px-8 lg:px-14">
        <h2 className="mb-6 text-3xl font-bold text-pine">كل اللي محتاجه عشان ما تخسرش بضاعة</h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="rounded-[18px] bg-white p-6">
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-[14px] bg-brand-soft text-lime-800">
                <Icon size={23} />
              </div>
              <h3 className="mb-1.5 font-bold text-pine">{title}</h3>
              <p className="text-sm leading-7 text-gray-500">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="bg-pine text-emerald-100">
        <div className="grid gap-8 px-4 py-12 sm:px-8 md:grid-cols-[1.4fr_1fr_1fr] lg:px-14">
          <div>
            <Logo light />
            <p className="mt-3 max-w-sm text-sm leading-7 text-pine-soft">
              نظام متابعة صلاحية المنتجات للمحلات والسوبر ماركت والمخازن — دفعات، بيع بخصم FEFO
              تلقائي، ملخص تنبيهات يومي، وعروض قبل ما البضاعة تبقى خسارة.
            </p>
          </div>
          <div>
            <h4 className="mb-3 font-bold text-white">النظام</h4>
            <ul className="space-y-2 text-sm text-pine-soft">
              <li>
                <Link href="/dashboard" className="transition hover:text-white">
                  لوحة المتابعة
                </Link>
              </li>
              <li>
                <Link href="/products" className="transition hover:text-white">
                  المنتجات والدفعات
                </Link>
              </li>
              <li>
                <Link href="/alerts" className="transition hover:text-white">
                  التنبيهات
                </Link>
              </li>
              <li>
                <Link href="/movements" className="transition hover:text-white">
                  سجل الحركات
                </Link>
              </li>
              <li>
                <Link href="/reports" className="transition hover:text-white">
                  التقارير
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <h4 className="mb-3 font-bold text-white">التنبيهات</h4>
            <ul className="space-y-2 text-sm leading-7 text-pine-soft">
              <li>تنبيهات التطبيق — إشعار على الموبايل بعد التثبيت والتفعيل</li>
              <li>تيليجرام — ملخص يومي بعد الربط، وتجربة فورية</li>
              <li>الإيميل — ملخص يومي بعد تفعيل الخدمة، وتجربة فورية</li>
              <li>واتساب — قريباً</li>
            </ul>
          </div>
        </div>
        <div className="border-t border-white/10 px-4 py-5 text-center text-[13px] text-pine-soft sm:px-8 lg:px-14">
          صالِح © <Num>{new Date().getFullYear()}</Num> — تابع صلاحية كل منتج، قبل ما يبقى خسارة
        </div>
      </footer>
    </div>
  );
}
