export const metadata = { title: 'صالِح — مفيش اتصال' };

/** صفحة بتظهر من كاش الـ PWA لما النت يقطع. */
export default function OfflinePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icons/icon-192.png" alt="صالِح" width={96} height={96} className="rounded-[22px]" />
      <h1 className="mt-5 text-2xl font-bold text-pine">مفيش اتصال بالنت دلوقتي</h1>
      <p className="mt-2 max-w-sm text-sm leading-7 text-gray-500">
        صالِح محتاج نت عشان يجيب أحدث بيانات المحل والتنبيهات. أول ما الاتصال يرجع، حدّث الصفحة
        وكل حاجة هترجع زي ما هي.
      </p>
      <a
        href="/dashboard"
        className="mt-5 rounded-full bg-pine px-6 py-3 text-sm font-bold text-white"
      >
        حاول تاني
      </a>
    </main>
  );
}
