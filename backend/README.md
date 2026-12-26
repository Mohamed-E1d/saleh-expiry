# صالِح — Saleh API (Backend)

باك إند NestJS + TypeScript + Mongoose لنظام متابعة صلاحية المنتجات.
كل المسارات تحت prefix واحد: `/api/v1`.

## وضعا التخزين

| الوضع | الشرط | ملحوظة |
|---|---|---|
| `mongodb` | متغير البيئة `MONGODB_URI` موجود | تخزين حقيقي بـ Mongoose schemas (User / Product / Batch / Movement / Settings / EmailOutbox / Image) |
| `memory-demo` | `MONGODB_URI` مش موجود | حساب ديمو + بيانات تجريبية مصرية مزروعة في الذاكرة بتواريخ نسبية لليوم (منتهية وقريبة وسليمة)، عشان اللايف المجاني يشتغل من غير قاعدة بيانات. البيانات بتتصفّر مع كل إعادة تشغيل / cold start |

الوضع الحالي بيظهر دايمًا في `GET /api/v1/health` في حقل `storage`.

## التشغيل محليًا

```bash
npm install
npm run dev        # تطوير مع إعادة تشغيل تلقائية
# أو
npm run build && npm start   # تشغيل من dist
```

السيرفر بيشتغل على `http://localhost:4000` (أو قيمة `PORT`).
لاستخدام MongoDB حقيقي: انسخ `.env.example` إلى `.env` وحط `MONGODB_URI`، أو صدّره في البيئة قبل التشغيل.

## النشر على Vercel (serverless)

- `api/index.ts` هو مدخل الـ serverless function: بيهيّئ تطبيق Nest مرة واحدة ويعيد استخدامه.
- `vercel.json` فيه rewrite بيوجّه كل المسارات للـ function دي، وكرون يومي
  (`0 5 * * *` UTC) بينده `GET /api/v1/cron/alerts` لإرسال ملخصات التنبيهات.
- للنشر: اربط فولدر `backend/` كمشروع Vercel (Root Directory = `backend`)، وحط `MONGODB_URI` في متغيرات البيئة لو عايز تخزين حقيقي — من غيره هيشتغل `memory-demo`.
- لو هتستخدم MongoDB Atlas: اسمح بالوصول من أي IP (`0.0.0.0/0`) في Network Access لأن عناوين Vercel متغيرة.

## متغيرات البيئة

| المتغير | الغرض |
|---|---|
| `MONGODB_URI` | رابط MongoDB — من غيره وضع `memory-demo` |
| `AUTH_SECRET` | سر توقيع جلسات JWT — **لازم في النشر الحقيقي** |
| `RESEND_API_KEY` + `EMAIL_FROM` | إيميل التنبيهات وإعادة تعيين كلمة المرور عبر Resend |
| `TELEGRAM_BOT_TOKEN` + `TELEGRAM_BOT_USERNAME` | بوت تنبيهات تيليجرام (اليوزرنيم من غير `@`) |
| `CRON_SECRET` | لو مضبوط، الكرون بيطلب `Authorization: Bearer <CRON_SECRET>` (Vercel بيبعته تلقائيًا) |
| `APP_URL` | رابط الفرونت الأساسي للينك إعادة تعيين كلمة المرور (الافتراضي `https://saleh-expiry.vercel.app`) |
| `SEED_DEMO_ACCOUNT` | `false` بيعطّل زرع حساب الديمو |

## الحسابات والجلسات

كل يوزر بيسجل باسم المحل أو الهايبر أو المخزن وإيميله — التنبيهات بتوصله على الإيميل ده —
وكل بياناته (منتجات/دفعات/حركات/إعدادات/تنبيهات/تقارير/داشبورد) معزولة تمامًا عن باقي المحلات
(`storeId` = معرّف الحساب). من غير جلسة أي مسار بيانات بيرجع `401` برسالة عربية.

| Method | المسار | الوصف |
|---|---|---|
| POST | `/auth/register` | `{storeName, storeType: shop\|hyper\|warehouse, ownerName?, phone?, email, password}` — إيميل فريد وباسورد 8 أحرف على الأقل (هاش bcrypt). الرد `{user}` + جلسة |
| POST | `/auth/login` | `{email, password}` — بيانات غلط بترجع رسالة عربية واحدة من غير كشف الإيميل موجود ولا لأ |
| POST | `/auth/logout` | مسح كوكي الجلسة |
| GET | `/auth/me` | بيانات المحل المسجل حاليًا (فيها `phone`) |
| PATCH | `/auth/account` | `{storeName?, storeType?, ownerName?, phone?}` — بيرجع `{user}` |
| POST | `/auth/change-password` | `{currentPassword, newPassword}` (الجديدة 8 أحرف على الأقل) |
| POST | `/auth/forgot-password` | `{email}` — رد عام دايمًا `{ok, message, emailConfigured}`؛ التوكن بيتبعت في لينك `<APP_URL>/reset-password?token=...` على الإيميل بس وما بيرجعش في الرد أبدًا (بيتخزن هاشه وانتهاؤه ساعة) |
| POST | `/auth/reset-password` | `{token, newPassword}` — بيتحقق من التوكن ويغيّر ويمسحه |

الجلسة JWT في كوكي `saleh_session` بصفة HttpOnly (7 أيام)، وسرّها من `AUTH_SECRET`.
لو `AUTH_SECRET` مش مضبوط بيُستخدم fallback تطويري واضح في الكود مع تحذير في اللوج —
**لازم يتحط سر حقيقي في بيئة النشر**.

### حساب الديمو (عرض مقصود)

- الإيميل: `demo@saleh.local` — الباسورد: `Demo123!` — باسم «سوبر ماركت النور»، وبياناته هي البيانات التجريبية المزروعة.
- ده حساب عرض مقصود وموثق هنا عشان أي حد يجرب النظام فورًا. في نشر حقيقي ببيانات فعلية: عطّله بـ `SEED_DEMO_ACCOUNT=false` قبل أول تشغيل على قاعدة البيانات.

## التنبيهات (إيميل + تيليجرام + كرون)

- مراحل التنبيه الافتراضية `[7, 3, 1]` والمسموح بس `14/7/3/1/0` (أي قيمة تانية بتتفلتر).
  التنبيه بيظهر لدفعة كميتها أكبر من صفر ومش مكتومة (`PATCH /batches/:id/alerts {muted}`)،
  لو منتهية أو أيامها المتبقية ≤ أكبر مرحلة مفعّلة. كل المراحل مطفية = المنتهية بس.
- `GET /alerts` قراءة بس من غير أي إرسال أو تسجيل. الإرسال من الزرار
  (`POST /alerts/send-email` / `send-telegram`) أو الكرون اليومي (`GET|POST /cron/alerts`) بس،
  وبيحترم القنوات المفعّلة في الإعدادات (`channel_off` صريح لو مطفية).
- كل إرسال بيتسجل في سجل موحّد (`GET /alerts/deliveries`، و`GET /alerts/email-outbox` للإيميل بس)
  بحالة صريحة: `sent` اتبعت فعلًا، `queued_no_provider` اتسجل بس لسه ما اتبعتش (مفيش مزود/ربط)،
  `failed` حاولنا وفشل والسبب مسجل. نفس الملخص لنفس المحل في نفس اليوم لا يتكرر (dedupe يومي).
- `POST /alerts/test-email` و`POST /alerts/test-telegram` رسالة تجربة فورية من غير dedupe وبتتسجل برضه.

### ربط تيليجرام

1. اعمل بوت من [@BotFather](https://t.me/BotFather) وحط `TELEGRAM_BOT_TOKEN` و`TELEGRAM_BOT_USERNAME` في البيئة.
2. فعّل الـ webhook مرة واحدة بعد النشر:
   `https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/setWebhook?url=<APP_URL>/api/v1/telegram/webhook`
3. المحل بيضغط لينك الربط من الإعدادات (`telegramConnectUrl` = `https://t.me/<username>?start=<storeId>`)،
   فالـ webhook بيحفظ `telegramChatId` ويفعّل قناة تيليجرام ويرد على الشات برسالة تأكيد عربية.
   `PUT /settings` بـ `telegramChatId: ''` بيمسح الربط.

## الـ API

| Method | المسار | الوصف |
|---|---|---|
| GET | `/health` | `{ok, service, storage}` |
| GET | `/dashboard` | KPIs (فيها `alerts` بنفس حساب صفحة التنبيهات و`expiringSoon` و`alertThreshold`) + رسم 14 يوم + `urgent` (نفس دفعات التنبيهات بالأولوية لحد 10) |
| GET | `/products?q&category` | منتجات مع `batchCount`/`hasBatches` وإجمالي الكمية وأقرب انتهاء و`nearestDaysLeft` (بحث عربي مطبّع + باركود) |
| POST / PATCH / DELETE | `/products[/:id]` | إنشاء/تعديل/حذف ناعم منتج — اسم مكرر (بعد تطبيع عربي) أو باركود مكرر داخل المحل = `409` |
| POST | `/products/:id/sell` | بيع FEFO `{qty, note?}`: خصم من أقرب الدفعات انتهاءً (المنتهية ما تتخصمش أبدًا) وبيرجع `allocations`؛ المتاح أقل = `400` بيقول المتاح |
| GET | `/batches?status=all\|expired\|critical\|soon\|ok&q` | دفعات مع الحالة والأيام المتبقية والقيمة المعرضة للخطر واقتراح الخصم و`barcode`/`imageUrl`/`alertsMuted` (بحث يشمل الباركود) |
| POST / PATCH / DELETE | `/batches[/:id]` | إنشاء (كمية أكبر من صفر، كود فريد داخل المنتج وإلا `409`، وبيتسجل وارد) / تعديل (تعديل كمية/تاريخ يدويًا بيتسجل تسوية) / حذف ناعم |
| PATCH | `/batches/:id/alerts` | `{muted}` كتم/فك كتم تنبيهات دفعة |
| POST | `/batches/:id/movements` | حركة `{type: sale\|waste\|adjustment\|return, qty, note?, reason?}` |
| POST / DELETE | `/batches/:id/offer` | عرض `{discountPercent}` من 0 لـ 90 / إلغاء العرض — بيرجع BatchView |
| GET | `/movements?type&q&from&to` | سجل الحركات الأحدث أولًا بـ snapshots وقيمة كل حركة |
| GET | `/movements/export.csv?type&q&from&to` | تصدير CSV بعناوين عربية وBOM |
| GET | `/alerts` | تنبيهات منتهية/عاجلة/قريبة برسائل عربية (قراءة بس) |
| GET | `/alerts/deliveries` | سجل الإرسال الموحّد (إيميل + تيليجرام) وحالته الحقيقية |
| GET | `/alerts/email-outbox` | سجلات إيميلات التنبيهات بس |
| POST | `/alerts/send-email` / `send-telegram` | إرسال/تسجيل ملخص التنبيهات مع تصريح بالحالة (`sent`/`queued_no_provider`/`failed`/`channel_off`/`no_alerts`) |
| POST | `/alerts/test-email` / `test-telegram` | رسالة تجربة فورية وبتتسجل |
| POST | `/telegram/webhook` | عام — ربط شات تيليجرام بالمحل عبر `/start <storeId>` وبيرجع `{ok:true}` دايمًا |
| GET / POST | `/cron/alerts` | عام (بسر `CRON_SECRET` لو مضبوط) — ملخص تنبيهات كل المحلات حسب القنوات، بيرجع ملخص الإرسال |
| GET | `/reports?from&to` | تقارير بالتصنيف والحالة وأعلى قيمة معرضة للخطر ومجاميع حركات (شاملة وارد/مرتجع) و`movementsCount` و`recentMovements` (فلترة مجاميع الحركات بالتاريخ) |
| GET / PUT | `/settings` | `{alertDays, channels, telegramChatId, emailConfigured, telegramConfigured, telegramBotUsername, telegramConnectUrl}` |
| POST | `/uploads/image` | رفع صورة منتج `{dataUrl}` (JPEG/PNG/WebP لحد ~1.5MB مع تحقق magic bytes) — بيرجع `{id, url: /api/v1/images/<id>}` |
| GET | `/images/:id` | الصورة بيناري بـ Content-Type الصح وكاش خاص طويل (جلسة + scoped بالمحل) |

### قواعد مهمة

- **حالة الدفعة**: `expired` منتهية، `critical` تنتهي خلال 3 أيام، `soon` خلال 14 يومًا، `ok` بعد كده. الحساب على مستوى اليوم بتوقيت القاهرة.
- **الحركات لا تُحذف أبدًا**: حذف منتج/دفعة حذف ناعم (`deletedAt`) بيخفيهم من القوائم بس،
  والحركات بتفضل بـ snapshots (منتج/كود/وحدة/قيمة وقت الحركة) والتقارير ما تتغيرش.
  أنواعها: `sale` بيع، `waste` هالك، `return` مرتجع للمورد (يخصم زي الهالك)،
  `adjustment` تسوية بإشارة، `inbound` وارد بيتسجل عند إدخال دفعة.
  البيع والهالك والمرتجع كميتهم موجبة وتُخصم؛ ممنوع تجاوز المتاح وممنوع البيع من منتهية.
  قيمة الحركة = كمية × سعر الشراء، وللبيع × سعر البيع.
- **العرض**: ممنوع على دفعة منتهية، والنسبة من 0 إلى 90 (`150` بيرجع `400` عربي).
- **الأخطاء**: كلها بصيغة `{ "message": "رسالة عربية واضحة" }` مع كود HTTP مناسب.
- **القيمة المعرضة للخطر**: كمية × سعر الشراء للدفعات المنتهية أو التي تنتهي خلال 14 يومًا.
- **اقتراح الخصم**: 50% (يوم أو أقل)، 40% (حتى 3 أيام)، 25% (حتى 7)، 15% (حتى 14)، وصفر للمنتهية والسليمة.

## الأوامر

```bash
npm run build       # بناء TypeScript إلى dist/
npm start           # تشغيل البناء
npm run dev         # تطوير (nest start --watch)
npm run typecheck   # فحص الأنواع
npm test            # تيستات vitest (حالة/تنبيه/حركات + تسجيل/دخول/عزل محلات/401/outbox + إصلاحات التقييم + HTTP)
```
