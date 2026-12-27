import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.factory';
import { AuthService } from '../src/auth/auth.service';
import { addDays, todayInCairo } from '../src/domain/expiry';
import { SalehService } from '../src/saleh/saleh.service';
import { MemoryRepository } from '../src/store/memory.repository';
import { AuthUser, DEFAULT_SETTINGS } from '../src/store/types';

const ENV_KEYS = [
  'RESEND_API_KEY',
  'TELEGRAM_BOT_TOKEN',
  'TELEGRAM_BOT_USERNAME',
  'CRON_SECRET',
  'APP_URL',
] as const;

let savedEnv: Record<string, string | undefined> = {};

function clearProviderEnv() {
  savedEnv = {};
  for (const key of ENV_KEYS) {
    savedEnv[key] = process.env[key];
    delete process.env[key];
  }
}

function restoreProviderEnv() {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
  vi.unstubAllGlobals();
}

/** fetch وهمي ناجح لأي مزود (Resend / Telegram) — بيسجل النداءات للفحص. */
function mockFetchOk() {
  const fn = vi.fn(async (..._args: unknown[]) => ({
    ok: true,
    status: 200,
    json: async () => ({ ok: true }),
    text: async () => '',
  }));
  vi.stubGlobal('fetch', fn);
  return fn;
}

const isoOffset = (days: number) => `${addDays(todayInCairo(), days)}T00:00:00.000Z`;

describe('إصلاحات التقييم — سيرفس', () => {
  let repo: MemoryRepository;
  let auth: AuthService;
  let saleh: SalehService;
  let user: AuthUser;
  let productSeq = 0;

  beforeEach(async () => {
    clearProviderEnv();
    repo = new MemoryRepository();
    auth = new AuthService(repo);
    saleh = new SalehService(repo);
    user = await auth.register({
      storeName: 'محل الاختبار',
      storeType: 'shop',
      email: 'owner@test.local',
      password: 'secret123',
    });
  });

  afterEach(() => restoreProviderEnv());

  async function makeProduct(name?: string, barcode?: string) {
    productSeq += 1;
    const product = await saleh.createProduct(user.id, {
      name: name ?? `منتج ${productSeq}`,
      category: 'ألبان وأجبان',
      unit: 'علبة',
      barcode,
    });
    return product!;
  }

  async function makeBatch(
    productId: string,
    batchCode: string,
    qty: number,
    expiryOffset: number,
    prices: { purchasePrice?: number; salePrice?: number } = {},
  ) {
    return saleh.createBatch(user.id, {
      productId,
      batchCode,
      qty,
      expiryDate: isoOffset(expiryOffset),
      purchasePrice: prices.purchasePrice ?? 10,
      salePrice: prices.salePrice ?? 15,
      location: 'رف 1',
    });
  }

  describe('التنبيهات والإعدادات', () => {
    it('الافتراضي [7,3,1] وشكل GET /settings كامل بحالة المزودين ولينك الربط', async () => {
      expect(DEFAULT_SETTINGS.alertDays).toEqual([7, 3, 1]);
      const settings = await saleh.getSettings(user.id);
      expect(settings).toMatchObject({
        alertDays: [7, 3, 1],
        telegramChatId: null,
        emailConfigured: false,
        telegramConfigured: false,
        telegramBotUsername: null,
        telegramConnectUrl: null,
      });

      process.env.TELEGRAM_BOT_USERNAME = '@SalehBot';
      process.env.TELEGRAM_BOT_TOKEN = 'test-token';
      process.env.RESEND_API_KEY = 'test-key';
      const configured = await saleh.getSettings(user.id);
      expect(configured.emailConfigured).toBe(true);
      expect(configured.telegramConfigured).toBe(true);
      expect(configured.telegramBotUsername).toBe('SalehBot');
      expect(configured.telegramConnectUrl).toBe(`https://t.me/SalehBot?start=${user.id}`);
    });

    it('المراحل المسموحة بس بتتحفظ، وtelegramChatId بيتحفظ ويفضل ويمسح', async () => {
      const saved = await saleh.updateSettings(user.id, {
        alertDays: [14, 30, 7, 0, -1, 3, 3],
        channels: { telegram: true, email: true, whatsapp: false },
        telegramChatId: '12345',
      });
      expect(saved.alertDays).toEqual([14, 7, 3, 0]);
      expect(saved.telegramChatId).toBe('12345');

      // PUT من غير telegramChatId بيحافظ على المرتبط
      const kept = await saleh.updateSettings(user.id, {
        alertDays: [7, 3, 1],
        channels: { telegram: true, email: true, whatsapp: false },
      });
      expect(kept.telegramChatId).toBe('12345');

      const cleared = await saleh.updateSettings(user.id, {
        alertDays: [7, 3, 1],
        channels: { telegram: false, email: true, whatsapp: false },
        telegramChatId: '',
      });
      expect(cleared.telegramChatId).toBeNull();
    });

    it('computeAlerts: منتهية أو داخل أكبر مرحلة، والمكتومة والصفر بره، وكل المراحل مطفية = منتهية بس', async () => {
      const product = await makeProduct();
      await makeBatch(product.id, 'EXP', 5, -1);
      await makeBatch(product.id, 'TODAY', 5, 0);
      await makeBatch(product.id, 'D7', 5, 7);
      await makeBatch(product.id, 'D8', 5, 8);
      await makeBatch(product.id, 'D30', 5, 30);
      const muted = await makeBatch(product.id, 'MUTED', 5, 2);
      const zero = await makeBatch(product.id, 'ZERO', 5, 1);
      await saleh.updateBatch(user.id, zero.id, { qty: 0 });
      await saleh.setBatchAlertsMuted(user.id, muted.id, true);

      const alerts = await saleh.alerts(user);
      expect(alerts.map((a) => a.batchCode)).toEqual(['EXP', 'TODAY', 'D7']);
      expect(alerts[0]).toMatchObject({
        batchId: expect.any(String),
        productName: product.name,
        level: 'expired',
        daysLeft: -1,
        qty: 5,
        unit: 'علبة',
        alertsMuted: false,
      });
      expect(alerts[0].expiryDate).toBe(isoOffset(-1));
      expect(alerts[0].message).toContain('انتهت صلاحيتها');

      // فك الكتم بيرجعها
      await saleh.setBatchAlertsMuted(user.id, muted.id, false);
      expect((await saleh.alerts(user)).map((a) => a.batchCode)).toContain('MUTED');

      // كل المراحل مطفية: المنتهية بس
      await saleh.updateSettings(user.id, {
        alertDays: [],
        channels: { telegram: false, email: true, whatsapp: false },
      });
      expect((await saleh.alerts(user)).map((a) => a.batchCode)).toEqual(['EXP']);

      // مرحلة 14 بتوسع النطاق
      await saleh.updateSettings(user.id, {
        alertDays: [14],
        channels: { telegram: false, email: true, whatsapp: false },
      });
      expect((await saleh.alerts(user)).map((a) => a.batchCode)).toContain('D8');
    });

    it('قراءة التنبيهات من غير أي side effect إرسال/تسجيل', async () => {
      const product = await makeProduct();
      await makeBatch(product.id, 'SOON', 5, 2);
      await saleh.alerts(user);
      await saleh.alerts(user);
      expect(await saleh.deliveries(user.id)).toHaveLength(0);
    });
  });

  describe('قنوات الإرسال وسجل الإرسال', () => {
    async function storeWithAlert() {
      const product = await makeProduct();
      await makeBatch(product.id, 'SOON', 5, 2);
    }

    it('channel_off صريح للإيميل والتيليجرام من غير تسجيل', async () => {
      await storeWithAlert();
      await saleh.updateSettings(user.id, {
        alertDays: [7, 3, 1],
        channels: { telegram: false, email: false, whatsapp: false },
      });
      const email = await saleh.sendAlertEmail(user);
      expect(email.status).toBe('channel_off');
      expect(email.message).toContain('مطفية');
      const telegram = await saleh.sendAlertTelegram(user);
      expect(telegram.status).toBe('channel_off');
      expect(telegram.message).toContain('مطفية');
      expect(await saleh.deliveries(user.id)).toHaveLength(0);
    });

    it('no_alerts لما مفيش تنبيهات مستحقة', async () => {
      await saleh.updateSettings(user.id, {
        alertDays: [7, 3, 1],
        channels: { telegram: true, email: true, whatsapp: false },
        telegramChatId: '12345',
      });
      expect((await saleh.sendAlertEmail(user)).status).toBe('no_alerts');
      expect((await saleh.sendAlertTelegram(user)).status).toBe('no_alerts');
    });

    it('تيليجرام queued_no_provider من غير توكن، ومن غير ربط، وبيتسجل في السجل الموحد بس', async () => {
      await storeWithAlert();
      await saleh.updateSettings(user.id, {
        alertDays: [7, 3, 1],
        channels: { telegram: true, email: true, whatsapp: false },
        telegramChatId: '12345',
      });
      const noToken = await saleh.sendAlertTelegram(user);
      expect(noToken.status).toBe('queued_no_provider');
      expect(noToken.message).toContain('TELEGRAM_BOT_TOKEN');
      expect(noToken.message).toContain('ما اتبعتش');

      const deliveries = await saleh.deliveries(user.id);
      expect(deliveries).toHaveLength(1);
      expect(deliveries[0]).toMatchObject({ channel: 'telegram', to: '12345', alertCount: 1 });
      // صندوق صادر الإيميل ما بيظهرش فيه سجلات تيليجرام
      expect(await saleh.emailOutbox(user.id)).toHaveLength(0);

      // توكن موجود بس الشات مش مرتبط (محل تاني عشان dedupe)
      const other = await auth.register({
        storeName: 'محل تاني',
        storeType: 'shop',
        email: 'other@test.local',
        password: 'secret123',
      });
      const product = await saleh.createProduct(other.id, {
        name: 'لبن',
        category: 'ألبان',
        unit: 'علبة',
      });
      await saleh.createBatch(other.id, {
        productId: product!.id,
        batchCode: 'M1',
        qty: 3,
        expiryDate: isoOffset(1),
        purchasePrice: 10,
        salePrice: 15,
        location: 'رف',
      });
      await saleh.updateSettings(other.id, {
        alertDays: [7, 3, 1],
        channels: { telegram: true, email: false, whatsapp: false },
      });
      process.env.TELEGRAM_BOT_TOKEN = 'test-token';
      const noChat = await saleh.sendAlertTelegram(other);
      expect(noChat.status).toBe('queued_no_provider');
      expect(noChat.message).toContain('مش مرتبط');
    });

    it('تيليجرام بيتبعت فعلًا عبر Bot API مع dedupe يومي', async () => {
      await storeWithAlert();
      await saleh.updateSettings(user.id, {
        alertDays: [7, 3, 1],
        channels: { telegram: true, email: false, whatsapp: false },
        telegramChatId: '12345',
      });
      process.env.TELEGRAM_BOT_TOKEN = 'test-token';
      const fetchMock = mockFetchOk();

      const first = await saleh.sendAlertTelegram(user);
      expect(first).toMatchObject({ status: 'sent', alertCount: 1, deduped: false });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, init] = fetchMock.mock.calls[0] as [string, { body: string }];
      expect(url).toContain('https://api.telegram.org/bot');
      expect(url).toContain('/sendMessage');
      const payload = JSON.parse(init.body) as { chat_id: string; text: string };
      expect(payload.chat_id).toBe('12345');
      expect(payload.text).toContain('تنبيه صلاحية');

      const second = await saleh.sendAlertTelegram(user);
      expect(second).toMatchObject({ status: 'sent', deduped: true });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(await saleh.deliveries(user.id)).toHaveLength(1);
    });

    it('إيميل بيتبعت عبر Resend لما المفتاح موجود، وسجل قديم من غير channel يتعامل إيميل', async () => {
      await storeWithAlert();
      process.env.RESEND_API_KEY = 'test-key';
      const fetchMock = mockFetchOk();
      const sent = await saleh.sendAlertEmail(user);
      expect(sent.status).toBe('sent');
      expect(fetchMock).toHaveBeenCalledTimes(1);

      await repo.createEmailOutbox({
        storeId: user.id,
        to: user.email,
        subject: 'قديم',
        body: 'سجل قديم من غير قناة',
        alertCount: 1,
        status: 'sent',
        dedupeKey: 'legacy:1',
      });
      const deliveries = await saleh.deliveries(user.id);
      expect(deliveries).toHaveLength(2);
      expect(deliveries.every((d) => d.channel === 'email')).toBe(true);
      expect(await saleh.emailOutbox(user.id)).toHaveLength(2);
    });

    it('رسائل التجربة: queued/sent/channel_off وبتتسجل من غير dedupe', async () => {
      // إيميل من غير مزود
      const queued = await saleh.testEmail(user);
      expect(queued.status).toBe('queued_no_provider');
      expect(queued.message).toContain('ما اتبعتش');

      // تيليجرام مطفي افتراضيًا
      expect((await saleh.testTelegram(user)).status).toBe('channel_off');

      await saleh.updateSettings(user.id, {
        alertDays: [7, 3, 1],
        channels: { telegram: true, email: false, whatsapp: false },
        telegramChatId: '12345',
      });
      expect((await saleh.testEmail(user)).status).toBe('channel_off');

      process.env.TELEGRAM_BOT_TOKEN = 'test-token';
      const fetchMock = mockFetchOk();
      const sent = await saleh.testTelegram(user);
      expect(sent.status).toBe('sent');
      expect(sent.message).toContain('تيليجرام');
      // تجربة تانية بتتبعت تاني (من غير dedupe)
      expect((await saleh.testTelegram(user)).status).toBe('sent');
      expect(fetchMock).toHaveBeenCalledTimes(2);

      const deliveries = await saleh.deliveries(user.id);
      expect(deliveries).toHaveLength(3);
      expect(deliveries.filter((d) => d.channel === 'telegram')).toHaveLength(2);
      expect(deliveries.every((d) => d.alertCount === 0)).toBe(true);
    });
  });

  describe('webhook تيليجرام والكرون', () => {
    it('/start <storeId> بيربط الشات ويفعّل القناة ويرد تأكيد عربي، وأي update تاني ok', async () => {
      process.env.TELEGRAM_BOT_TOKEN = 'test-token';
      const fetchMock = mockFetchOk();
      const res = await saleh.telegramWebhook({
        message: { text: `/start ${user.id}`, chat: { id: 98765 } },
      });
      expect(res).toEqual({ ok: true });
      const settings = await saleh.getSettings(user.id);
      expect(settings.telegramChatId).toBe('98765');
      expect(settings.channels.telegram).toBe(true);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const payload = JSON.parse(
        (fetchMock.mock.calls[0] as [string, { body: string }])[1].body,
      ) as { chat_id: string; text: string };
      expect(payload.chat_id).toBe('98765');
      expect(payload.text).toContain('تم ربط حساب تيليجرام');

      expect(await saleh.telegramWebhook({})).toEqual({ ok: true });
      expect(await saleh.telegramWebhook(null)).toEqual({ ok: true });
      expect(
        await saleh.telegramWebhook({ message: { text: '/start unknown-store', chat: { id: 1 } } }),
      ).toEqual({ ok: true });
      expect(
        await saleh.telegramWebhook({ message: { text: '/start', chat: { id: 2 } } }),
      ).toEqual({ ok: true });
    });

    it('الكرون بيلف على كل المحلات ويبعت حسب القنوات مع dedupe، وملخصه صريح', async () => {
      const product = await makeProduct();
      await makeBatch(product.id, 'SOON', 5, 2);
      await saleh.updateSettings(user.id, {
        alertDays: [7, 3, 1],
        channels: { telegram: true, email: true, whatsapp: false },
        telegramChatId: '12345',
      });
      process.env.TELEGRAM_BOT_TOKEN = 'test-token';
      process.env.RESEND_API_KEY = 'test-key';
      const fetchMock = mockFetchOk();

      // محل الديمو المزروع + محل الاختبار، وكلاهما عنده تنبيهات وإيميل مفعّل.
      const summary = await saleh.cronAlerts();
      expect(summary.stores).toBe(2);
      expect(summary.withAlerts).toBe(2);
      expect(summary.email).toEqual({ sent: 2, queued: 0, failed: 0 });
      expect(summary.telegram).toEqual({ sent: 1, queued: 0, failed: 0 });
      const callsAfterFirst = fetchMock.mock.calls.length;
      expect(callsAfterFirst).toBe(3);

      // تشغيل تاني في نفس اليوم: dedupe — مفيش إرسال جديد.
      const again = await saleh.cronAlerts();
      expect(again.email.sent).toBe(2);
      expect(again.telegram.sent).toBe(1);
      expect(fetchMock.mock.calls.length).toBe(callsAfterFirst);
    });

    it('الكرون من غير مزودين بيسجل queued بصراحة', async () => {
      const product = await makeProduct();
      await makeBatch(product.id, 'SOON', 5, 2);
      await saleh.updateSettings(user.id, {
        alertDays: [7, 3, 1],
        channels: { telegram: true, email: true, whatsapp: false },
        telegramChatId: '12345',
      });
      const summary = await saleh.cronAlerts();
      expect(summary.email).toEqual({ sent: 0, queued: 2, failed: 0 });
      expect(summary.telegram).toEqual({ sent: 0, queued: 1, failed: 0 });
    });
  });

  describe('FEFO بيع تلقائي', () => {
    it('بيخصم من الأقرب انتهاءً الأول، والمنتهية ما تتلمسش، وحركة بيع لكل دفعة', async () => {
      const product = await makeProduct();
      const expired = await makeBatch(product.id, 'OLD', 10, -1);
      const late = await makeBatch(product.id, 'LATE', 5, 5);
      const soon = await makeBatch(product.id, 'SOON', 5, 2);

      const result = await saleh.sellProduct(user.id, product.id, { qty: 7, note: 'بيع كاشير' });
      expect(result.productId).toBe(product.id);
      expect(result.totalQty).toBe(7);
      expect(result.allocations).toEqual([
        { batchId: soon.id, batchCode: 'SOON', expiryDate: isoOffset(2), qty: 5, remainingQty: 0 },
        { batchId: late.id, batchCode: 'LATE', expiryDate: isoOffset(5), qty: 2, remainingQty: 3 },
      ]);

      const batches = await saleh.listBatches(user.id);
      expect(batches.find((b) => b.id === expired.id)?.qty).toBe(10);

      const sales = await saleh.listMovements(user.id, { type: 'sale' });
      expect(sales).toHaveLength(2);
      expect(sales.every((m) => m.productName === product.name && m.note === 'بيع كاشير')).toBe(true);
      expect(sales.reduce((sum, m) => sum + m.value, 0)).toBe(7 * 15);
    });

    it('المتاح أقل من المطلوب: 400 عربي بيقول المتاح غير المنتهي', async () => {
      const product = await makeProduct();
      await makeBatch(product.id, 'OLD', 10, -1);
      await makeBatch(product.id, 'OK', 3, 5);
      await expect(saleh.sellProduct(user.id, product.id, { qty: 4 })).rejects.toThrow(
        'المتاح حاليًا 3',
      );
      await expect(saleh.sellProduct(user.id, 'nope', { qty: 1 })).rejects.toThrow('المنتج غير موجود');
    });
  });

  describe('الحركات والحذف الناعم والتقارير', () => {
    it('إنشاء دفعة = وارد، وتعديل كمية/تاريخ يدويًا = تسويات مسجلة', async () => {
      const product = await makeProduct();
      const batch = await makeBatch(product.id, 'B1', 10, 20, { purchasePrice: 20 });

      let movements = await saleh.listMovements(user.id);
      expect(movements).toHaveLength(1);
      expect(movements[0]).toMatchObject({
        type: 'inbound',
        qty: 10,
        value: 200,
        productId: product.id,
        productName: product.name,
        batchCode: 'B1',
        unit: 'علبة',
      });

      await saleh.updateBatch(user.id, batch.id, { qty: 14 });
      await saleh.updateBatch(user.id, batch.id, { expiryDate: isoOffset(25) });
      movements = await saleh.listMovements(user.id);
      expect(movements).toHaveLength(3);
      const adjustments = movements.filter((m) => m.type === 'adjustment');
      expect(adjustments.some((m) => m.qty === 4 && m.note === 'تعديل يدوي')).toBe(true);
      const expiryNote = adjustments.find((m) => m.qty === 0);
      expect(expiryNote?.note).toContain(isoOffset(20).slice(0, 10));
      expect(expiryNote?.note).toContain(isoOffset(25).slice(0, 10));
    });

    it('مرتجع للمورد بيخصم زي الهالك ومسوح للمنتهية، والقيمة بسعر الشراء', async () => {
      const product = await makeProduct();
      const expired = await makeBatch(product.id, 'OLD', 10, -2, { purchasePrice: 30 });
      const { movement, batch } = await saleh.createMovement(user.id, expired.id, {
        type: 'return',
        qty: 4,
        reason: 'منتهية الصلاحية',
      });
      expect(batch.qty).toBe(6);
      expect(movement).toMatchObject({ type: 'return', qty: 4, value: 120, reason: 'منتهية الصلاحية' });
      await expect(
        saleh.createMovement(user.id, expired.id, { type: 'return', qty: 99 }),
      ).rejects.toThrow('أكبر من المتاح');
    });

    it('حذف دفعة/منتج ناعم: بيختفوا من القوائم والحركات والتقارير ما تتغيرش', async () => {
      const product = await makeProduct('لبن كامل الدسم');
      const batch = await makeBatch(product.id, 'B1', 10, 20);
      await saleh.createMovement(user.id, batch.id, { type: 'sale', qty: 3 });

      const before = await saleh.reports(user.id);
      await saleh.deleteBatch(user.id, batch.id);
      expect(await saleh.listBatches(user.id)).toHaveLength(0);

      const movements = await saleh.listMovements(user.id);
      expect(movements).toHaveLength(2);
      expect(movements.every((m) => m.productName === 'لبن كامل الدسم' && m.batchCode === 'B1')).toBe(true);

      const afterBatchDelete = await saleh.reports(user.id);
      expect(afterBatchDelete.movementsCount).toBe(before.movementsCount);
      expect(afterBatchDelete.movements).toEqual(before.movements);

      await saleh.deleteProduct(user.id, product.id);
      expect(await saleh.listProducts(user.id)).toHaveLength(0);
      expect(await saleh.listMovements(user.id)).toHaveLength(2);
      expect((await saleh.reports(user.id)).movementsCount).toBe(before.movementsCount);
    });

    it('فلاتر الحركات نوع/بحث/تاريخ وCSV بعناوين عربية وBOM', async () => {
      const product = await makeProduct('إسباجتي');
      const batch = await makeBatch(product.id, 'PSTA-1', 10, 20);
      await saleh.createMovement(user.id, batch.id, { type: 'waste', qty: 2, note: 'تلف' });
      await saleh.createMovement(user.id, batch.id, { type: 'return', qty: 1 });

      expect(await saleh.listMovements(user.id, { type: 'waste' })).toHaveLength(1);
      // بحث بتطبيع عربي: اسباجتى تلاقي إسباجتي
      expect(await saleh.listMovements(user.id, { q: 'اسباجتى' })).toHaveLength(3);
      expect(await saleh.listMovements(user.id, { q: 'PSTA' })).toHaveLength(3);
      const tomorrow = addDays(todayInCairo(), 1);
      expect(await saleh.listMovements(user.id, { from: tomorrow })).toHaveLength(0);
      expect(await saleh.listMovements(user.id, { to: todayInCairo() })).toHaveLength(3);

      const csv = await saleh.movementsCsv(user.id, { type: 'waste' });
      expect(csv.charCodeAt(0)).toBe(0xfeff);
      expect(csv).toContain('التاريخ,المنتج,كود الدفعة,نوع الحركة');
      expect(csv).toContain('هالك');
      expect(csv).not.toContain('مرتجع للمورد');
    });

    it('التقارير: عدد حركات حقيقي ومجاميع شاملة وارد/مرتجع وآخر 10 وفلترة بالتاريخ', async () => {
      const product = await makeProduct();
      const batch = await makeBatch(product.id, 'B1', 20, 20);
      await saleh.createMovement(user.id, batch.id, { type: 'sale', qty: 5 });
      await saleh.createMovement(user.id, batch.id, { type: 'return', qty: 2 });
      await saleh.createMovement(user.id, batch.id, { type: 'waste', qty: 1 });

      const reports = await saleh.reports(user.id);
      expect(reports.movementsCount).toBe(4);
      expect(reports.movements).toEqual({
        sale: 5,
        waste: 1,
        adjustment: 0,
        return: 2,
        inbound: 20,
      });
      expect(reports.recentMovements).toHaveLength(4);
      expect(reports.recentMovements[0].type).toBe('waste');

      const future = await saleh.reports(user.id, { from: addDays(todayInCairo(), 1) });
      expect(future.movementsCount).toBe(0);
      expect(future.movements.sale).toBe(0);
      expect(future.recentMovements).toHaveLength(0);
    });
  });

  describe('تكرار وبحث وقوائم', () => {
    it('كود دفعة مكرر داخل نفس المنتج 409 (case-insensitive) ومسموح لمنتج تاني وبعد الحذف', async () => {
      const product = await makeProduct();
      const other = await makeProduct();
      const batch = await makeBatch(product.id, 'MLK-1', 5, 10);
      await expect(makeBatch(product.id, 'mlk-1', 5, 10)).rejects.toThrow('مستخدم بالفعل');
      await expect(makeBatch(other.id, 'MLK-1', 5, 10)).resolves.toBeTruthy();

      const second = await makeBatch(product.id, 'MLK-2', 5, 10);
      await expect(
        saleh.updateBatch(user.id, second.id, { batchCode: 'MLK-1' }),
      ).rejects.toThrow('مستخدم بالفعل');

      await saleh.deleteBatch(user.id, batch.id);
      await expect(makeBatch(product.id, 'MLK-1', 5, 10)).resolves.toBeTruthy();
    });

    it('كود الدفعة اختياري وحقول النزول والمورد والمندوب اختيارية وبتتعدل وتتمسح', async () => {
      const product = await makeProduct();
      const first = await saleh.createBatch(user.id, {
        productId: product.id,
        qty: 5,
        expiryDate: isoOffset(10),
        receivedDate: isoOffset(-1),
        supplierName: 'شركة النور',
        courierName: 'أحمد',
        purchasePrice: 10,
        salePrice: 15,
        location: 'رف 1',
      });
      expect(first.batchCode).toBeNull();
      expect(first.supplierName).toBe('شركة النور');
      expect(first.courierName).toBe('أحمد');
      expect(first.receivedDate?.slice(0, 10)).toBe(isoOffset(-1).slice(0, 10));
      // دفعة تانية من غير كود لنفس المنتج مسموحة (مفيش تكرار على الفاضي).
      await expect(
        saleh.createBatch(user.id, {
          productId: product.id,
          qty: 3,
          expiryDate: isoOffset(12),
          purchasePrice: 10,
          salePrice: 15,
          location: 'رف 1',
        }),
      ).resolves.toMatchObject({ batchCode: null });
      expect(await saleh.listBatches(user.id, 'all', 'النور')).toHaveLength(1);
      expect(await saleh.listBatches(user.id, 'all', 'أحمد')).toHaveLength(1);

      const cleared = await saleh.updateBatch(user.id, first.id, {
        receivedDate: null,
        supplierName: '',
        courierName: '',
      });
      expect(cleared.receivedDate).toBeUndefined();
      expect(cleared.supplierName).toBeUndefined();
      expect(cleared.courierName).toBeUndefined();

      await expect(
        saleh.createBatch(user.id, {
          productId: product.id,
          qty: 1,
          expiryDate: isoOffset(5),
          receivedDate: isoOffset(6),
          purchasePrice: 10,
          salePrice: 15,
          location: 'رف 1',
        }),
      ).rejects.toThrow('تاريخ نزول الدفعة');
    });

    it('باركود مكرر داخل المحل 409 في الإنشاء والتعديل', async () => {
      const first = await makeProduct('منتج أول', '6221001');
      await expect(makeProduct('منتج تاني', '6221001')).rejects.toThrow('الباركود ده مستخدم');
      const second = await makeProduct('منتج تالت', '6221002');
      await expect(
        saleh.updateProduct(user.id, second.id, { barcode: '6221001' }),
      ).rejects.toThrow('الباركود ده مستخدم');
      expect(first.barcode).toBe('6221001');
    });

    it('اسم منتج مكرر بعد تطبيع عربي 409 وبيقترح إضافة دفعة', async () => {
      await makeProduct('إسباجتي 500 جم');
      await expect(makeProduct('اسباجتى 500 جم')).rejects.toThrow('ضيف دفعة جديدة للمنتج الموجود');
      await expect(makeProduct('إسباجتي 500 جم')).rejects.toThrow('موجود بالفعل');
    });

    it('بحث عربي مطبّع وباركود في الدفعات، وBatchView فيه barcode/imageUrl/alertsMuted', async () => {
      const product = await saleh.createProduct(user.id, {
        name: 'جبنة قريش',
        category: 'ألبان وأجبان',
        unit: 'علبة',
        barcode: '6221999',
        imageUrl: '/api/v1/images/abc',
      });
      await makeBatch(product!.id, 'CHS-1', 5, 10);

      expect(await saleh.listProducts(user.id, 'جبنه')).toHaveLength(1);
      expect(await saleh.listBatches(user.id, 'all', '6221999')).toHaveLength(1);
      expect(await saleh.listBatches(user.id, 'all', 'قريش')).toHaveLength(1);

      const [view] = await saleh.listBatches(user.id);
      expect(view).toMatchObject({
        barcode: '6221999',
        imageUrl: '/api/v1/images/abc',
        alertsMuted: false,
      });
    });

    it('listProducts: hasBatches وnearestDaysLeft ومنتج من غير دفعات بيظهر عادي', async () => {
      const empty = await makeProduct('منتج فاضي');
      const stocked = await makeProduct('منتج مليان');
      await makeBatch(stocked.id, 'B1', 5, 9);
      await makeBatch(stocked.id, 'B2', 5, 3);

      const products = await saleh.listProducts(user.id);
      const emptyView = products.find((p) => p.id === empty.id);
      expect(emptyView).toMatchObject({
        batchCount: 0,
        hasBatches: false,
        totalQty: 0,
        nearestExpiry: null,
        nearestDaysLeft: null,
      });
      const stockedView = products.find((p) => p.id === stocked.id);
      expect(stockedView).toMatchObject({ batchCount: 2, hasBatches: true, nearestDaysLeft: 3 });
    });
  });

  describe('أرقام الداشبورد المتسقة', () => {
    it('kpis.alerts = عدد تنبيهات الصفحة، وexpiringSoon/alertThreshold وurgent بنفس الأولوية', async () => {
      const product = await makeProduct();
      await makeBatch(product.id, 'EXP', 5, -2);
      await makeBatch(product.id, 'D1', 5, 1);
      await makeBatch(product.id, 'D6', 5, 6);
      await makeBatch(product.id, 'D20', 5, 20);
      const muted = await makeBatch(product.id, 'MUTED', 5, 3);
      await saleh.setBatchAlertsMuted(user.id, muted.id, true);

      const alerts = await saleh.alerts(user);
      const dash = await saleh.dashboard(user.id);
      expect(dash.kpis.alerts).toBe(alerts.length);
      expect(dash.kpis.alerts).toBe(3);
      expect(dash.kpis.expiringSoon).toBe(3); // الكتم بيخفي التنبيه بس مش الدفعة من الداشبورد
      expect(dash.kpis.alertThreshold).toBe(7);
      expect(dash.urgent.map((b) => b.batchCode)).toEqual(['EXP', 'D1', 'MUTED', 'D6']);
      expect(dash.urgent[0].batchCode).toBe('EXP');

      await saleh.updateSettings(user.id, {
        alertDays: [],
        channels: { telegram: false, email: true, whatsapp: false },
      });
      const dashNoStages = await saleh.dashboard(user.id);
      expect(dashNoStages.kpis.alertThreshold).toBeNull();
      expect(dashNoStages.kpis.expiringSoon).toBe(0);
      expect(dashNoStages.kpis.alerts).toBe(1);
      expect(dashNoStages.urgent.map((b) => b.batchCode)).toEqual(['EXP']);
    });
  });

  describe('الحساب وكلمة المرور', () => {
    it('تسجيل بموبايل وتحديث حساب وتغيير كلمة مرور', async () => {
      const registered = await auth.register({
        storeName: 'هايبر النور',
        storeType: 'hyper',
        ownerName: 'أحمد',
        phone: '01001234567',
        email: 'hyper@test.local',
        password: 'secret123',
      });
      expect(registered.phone).toBe('01001234567');
      expect(registered).not.toHaveProperty('passwordHash');

      const updated = await auth.updateAccount(registered.id, {
        storeName: 'هايبر النور الجديد',
        storeType: 'warehouse',
        phone: '01112223334',
      });
      expect(updated).toMatchObject({
        storeName: 'هايبر النور الجديد',
        storeType: 'warehouse',
        phone: '01112223334',
        ownerName: 'أحمد',
      });

      await expect(
        auth.changePassword(registered.id, {
          currentPassword: 'wrong-pass',
          newPassword: 'newsecret123',
        }),
      ).rejects.toThrow('كلمة المرور الحالية غير صحيحة');

      await auth.changePassword(registered.id, {
        currentPassword: 'secret123',
        newPassword: 'newsecret123',
      });
      await expect(
        auth.login({ email: 'hyper@test.local', password: 'secret123' }),
      ).rejects.toThrow('غير صحيحة');
      await expect(
        auth.login({ email: 'hyper@test.local', password: 'newsecret123' }),
      ).resolves.toMatchObject({ email: 'hyper@test.local' });
    });

    it('forgot رد عام دايمًا من غير توكن، وreset بالتوكن المرسل إيميل بس ومرة واحدة', async () => {
      const unknown = await auth.forgotPassword({ email: 'nobody@test.local' });
      expect(unknown).toMatchObject({ ok: true, emailConfigured: false });
      expect(unknown).not.toHaveProperty('token');

      const knownNoProvider = await auth.forgotPassword({ email: user.email });
      expect(knownNoProvider).toEqual(unknown);

      await expect(
        auth.resetPassword({ token: 'bogus-token', newPassword: 'newsecret123' }),
      ).rejects.toThrow('غير صحيح أو انتهت صلاحيته');

      process.env.RESEND_API_KEY = 'test-key';
      process.env.APP_URL = 'https://example.test/';
      const fetchMock = mockFetchOk();
      const res = await auth.forgotPassword({ email: user.email });
      expect(res.emailConfigured).toBe(true);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const payload = JSON.parse(
        (fetchMock.mock.calls[0] as [string, { body: string }])[1].body,
      ) as { text: string };
      const match = payload.text.match(
        /https:\/\/example\.test\/reset-password\?token=([a-f0-9]+)/,
      );
      expect(match).toBeTruthy();
      const token = match![1];
      // التوكن نفسه ما بيرجعش في الرد أبدًا
      expect(JSON.stringify(res)).not.toContain(token);

      await auth.resetPassword({ token, newPassword: 'brandnew123' });
      await expect(auth.login({ email: user.email, password: 'brandnew123' })).resolves.toBeTruthy();
      // التوكن بيتمسح بعد الاستخدام
      await expect(
        auth.resetPassword({ token, newPassword: 'another123' }),
      ).rejects.toThrow('غير صحيح أو انتهت صلاحيته');
    });

    it('توكن منتهي الصلاحية بيترفض', async () => {
      process.env.RESEND_API_KEY = 'test-key';
      const fetchMock = mockFetchOk();
      await auth.forgotPassword({ email: user.email });
      const payload = JSON.parse(
        (fetchMock.mock.calls[0] as [string, { body: string }])[1].body,
      ) as { text: string };
      const token = payload.text.match(/token=([a-f0-9]+)/)![1];
      await repo.updateUser(user.id, {
        passwordResetExpiresAt: new Date(Date.now() - 1000).toISOString(),
      });
      await expect(
        auth.resetPassword({ token, newPassword: 'brandnew123' }),
      ).rejects.toThrow('انتهت صلاحيته');
    });
  });

  describe('رفع صورة منتج', () => {
    const PNG_1X1 =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=';

    it('PNG/JPEG/WebP صحيحة بتتخزن وبترجع لينك scoped بالمحل', async () => {
      const png = await saleh.uploadImage(user.id, {
        dataUrl: `data:image/png;base64,${PNG_1X1}`,
      });
      expect(png.url).toBe(`/api/v1/images/${png.id}`);
      const stored = await saleh.getImage(user.id, png.id);
      expect(stored.contentType).toBe('image/png');

      const other = await auth.register({
        storeName: 'محل تاني',
        storeType: 'shop',
        email: 'img@test.local',
        password: 'secret123',
      });
      await expect(saleh.getImage(other.id, png.id)).rejects.toThrow('الصورة غير موجودة');

      const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46]).toString('base64');
      await expect(
        saleh.uploadImage(user.id, { dataUrl: `data:image/jpeg;base64,${jpeg}` }),
      ).resolves.toMatchObject({ url: expect.stringContaining('/api/v1/images/') });

      const webp = Buffer.concat([
        Buffer.from('RIFF'),
        Buffer.from([0x10, 0, 0, 0]),
        Buffer.from('WEBP'),
      ]).toString('base64');
      await expect(
        saleh.uploadImage(user.id, { dataUrl: `data:image/webp;base64,${webp}` }),
      ).resolves.toBeTruthy();

      // اللينك بيتحط في imageUrl عادي
      const product = await saleh.createProduct(user.id, {
        name: 'منتج بصورة',
        category: 'ألبان',
        unit: 'علبة',
        imageUrl: png.url,
      });
      expect(product?.imageUrl).toBe(png.url);
    });

    it('نوع غلط أو magic bytes غلط أو حجم أكبر من 1.5MB بيترفض عربي', async () => {
      await expect(
        saleh.uploadImage(user.id, { dataUrl: `data:image/gif;base64,${PNG_1X1}` }),
      ).rejects.toThrow('JPEG أو PNG أو WebP');

      const jpegBytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0]).toString('base64');
      await expect(
        saleh.uploadImage(user.id, { dataUrl: `data:image/png;base64,${jpegBytes}` }),
      ).rejects.toThrow('مش صورة صحيحة');

      const big = Buffer.alloc(Math.floor(1.6 * 1024 * 1024));
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(big);
      await expect(
        saleh.uploadImage(user.id, { dataUrl: `data:image/png;base64,${big.toString('base64')}` }),
      ).rejects.toThrow('1.5 ميجا');
    });
  });
});

describe('إصلاحات التقييم — HTTP', () => {
  let app: INestApplication;
  let seq = 0;

  beforeAll(async () => {
    clearProviderEnv();
    delete process.env.MONGODB_URI;
    app = await createApp();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    restoreProviderEnv();
  });

  async function registerStore() {
    seq += 1;
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        storeName: `محل HTTP ${seq}`,
        storeType: 'shop',
        phone: '01000000000',
        email: `http${seq}@test.local`,
        password: 'secret123',
      })
      .expect(201);
    const cookie = (res.headers['set-cookie'] as unknown as string[])[0].split(';')[0];
    return { cookie, user: res.body.user as AuthUser };
  }

  async function createProductAndBatch(cookie: string, expiryOffset = 2, qty = 10) {
    seq += 1;
    const product = await request(app.getHttpServer())
      .post('/api/v1/products')
      .set('Cookie', cookie)
      .send({ name: `منتج HTTP ${seq}`, category: 'ألبان', unit: 'علبة', barcode: `622${seq}` })
      .expect(201);
    const batch = await request(app.getHttpServer())
      .post('/api/v1/batches')
      .set('Cookie', cookie)
      .send({
        productId: product.body.id,
        batchCode: `B-${seq}`,
        qty,
        expiryDate: isoOffset(expiryOffset),
        purchasePrice: 10,
        salePrice: 15,
        location: 'رف 1',
      })
      .expect(201);
    return { product: product.body, batch: batch.body };
  }

  it('عرض 150 وكمية دفعة صفر بيرجعوا 400 عربي، والمكرر 409', async () => {
    const { cookie, user: _user } = await registerStore();
    const { product, batch } = await createProductAndBatch(cookie);

    const offer = await request(app.getHttpServer())
      .post(`/api/v1/batches/${batch.id}/offer`)
      .set('Cookie', cookie)
      .send({ discountPercent: 150 })
      .expect(400);
    expect(offer.body.message).toContain('90');

    const withOffer = await request(app.getHttpServer())
      .post(`/api/v1/batches/${batch.id}/offer`)
      .set('Cookie', cookie)
      .send({ discountPercent: 30 })
      .expect(201);
    expect(withOffer.body.offerDiscount).toBe(30);
    const removed = await request(app.getHttpServer())
      .delete(`/api/v1/batches/${batch.id}/offer`)
      .set('Cookie', cookie)
      .expect(200);
    expect(removed.body.offerDiscount).toBeNull();
    expect(removed.body.id).toBe(batch.id);

    const zeroQty = await request(app.getHttpServer())
      .post('/api/v1/batches')
      .set('Cookie', cookie)
      .send({
        productId: product.id,
        batchCode: 'ZERO',
        qty: 0,
        expiryDate: isoOffset(5),
        purchasePrice: 10,
        salePrice: 15,
        location: 'رف',
      })
      .expect(400);
    expect(zeroQty.body.message).toContain('أكبر من صفر');

    const dupBatch = await request(app.getHttpServer())
      .post('/api/v1/batches')
      .set('Cookie', cookie)
      .send({
        productId: product.id,
        batchCode: batch.batchCode.toLowerCase(),
        qty: 5,
        expiryDate: isoOffset(5),
        purchasePrice: 10,
        salePrice: 15,
        location: 'رف',
      })
      .expect(409);
    expect(dupBatch.body.message).toMatch(/[؀-ۿ]/);

    const dupProduct = await request(app.getHttpServer())
      .post('/api/v1/products')
      .set('Cookie', cookie)
      .send({ name: product.name, category: 'ألبان', unit: 'علبة' })
      .expect(409);
    expect(dupProduct.body.message).toContain('ضيف دفعة');
  });

  it('بيع FEFO وكتم تنبيهات وحركات وCSV عبر HTTP', async () => {
    const { cookie } = await registerStore();
    const { product, batch } = await createProductAndBatch(cookie, 2, 5);
    await request(app.getHttpServer())
      .post('/api/v1/batches')
      .set('Cookie', cookie)
      .send({
        productId: product.id,
        batchCode: 'LATER',
        qty: 5,
        expiryDate: isoOffset(9),
        purchasePrice: 10,
        salePrice: 15,
        location: 'رف',
      })
      .expect(201);

    const sell = await request(app.getHttpServer())
      .post(`/api/v1/products/${product.id}/sell`)
      .set('Cookie', cookie)
      .send({ qty: 6 })
      .expect(201);
    expect(sell.body.allocations).toHaveLength(2);
    expect(sell.body.allocations[0]).toMatchObject({ batchCode: batch.batchCode, qty: 5, remainingQty: 0 });

    const tooMuch = await request(app.getHttpServer())
      .post(`/api/v1/products/${product.id}/sell`)
      .set('Cookie', cookie)
      .send({ qty: 99 })
      .expect(400);
    expect(tooMuch.body.message).toContain('المتاح حاليًا 4');

    // كتم تنبيهات الدفعة التانية بيخفيها من التنبيهات
    const batches = await request(app.getHttpServer())
      .get('/api/v1/batches')
      .set('Cookie', cookie)
      .expect(200);
    const later = batches.body.find((b: { batchCode: string }) => b.batchCode === 'LATER');
    const muted = await request(app.getHttpServer())
      .patch(`/api/v1/batches/${later.id}/alerts`)
      .set('Cookie', cookie)
      .send({ muted: true })
      .expect(200);
    expect(muted.body.alertsMuted).toBe(true);
    expect(muted.body.barcode).toBe(product.barcode);

    const movements = await request(app.getHttpServer())
      .get('/api/v1/movements?type=sale')
      .set('Cookie', cookie)
      .expect(200);
    expect(movements.body).toHaveLength(2);
    expect(movements.body[0]).toMatchObject({ type: 'sale', productName: product.name });

    const csv = await request(app.getHttpServer())
      .get('/api/v1/movements/export.csv')
      .set('Cookie', cookie)
      .expect(200);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.headers['content-disposition']).toContain('attachment');
    expect(csv.text.charCodeAt(0)).toBe(0xfeff);
    expect(csv.text).toContain('نوع الحركة');
  });

  it('تنبيهات قراءة بس، وسجل إرسال موحد، وchannel_off صريح', async () => {
    const { cookie } = await registerStore();
    await createProductAndBatch(cookie, 2, 5);

    const alerts = await request(app.getHttpServer())
      .get('/api/v1/alerts')
      .set('Cookie', cookie)
      .expect(200);
    expect(alerts.body).toHaveLength(1);
    expect(alerts.body[0]).toMatchObject({ unit: 'علبة', alertsMuted: false });

    const deliveriesBefore = await request(app.getHttpServer())
      .get('/api/v1/alerts/deliveries')
      .set('Cookie', cookie)
      .expect(200);
    expect(deliveriesBefore.body).toHaveLength(0);

    const telegram = await request(app.getHttpServer())
      .post('/api/v1/alerts/send-telegram')
      .set('Cookie', cookie)
      .expect(201);
    expect(telegram.body.status).toBe('channel_off');

    const testTelegram = await request(app.getHttpServer())
      .post('/api/v1/alerts/test-telegram')
      .set('Cookie', cookie)
      .expect(201);
    expect(testTelegram.body.status).toBe('channel_off');

    const sendEmail = await request(app.getHttpServer())
      .post('/api/v1/alerts/send-email')
      .set('Cookie', cookie)
      .expect(201);
    expect(sendEmail.body.status).toBe('queued_no_provider');

    const deliveries = await request(app.getHttpServer())
      .get('/api/v1/alerts/deliveries')
      .set('Cookie', cookie)
      .expect(200);
    expect(deliveries.body).toHaveLength(1);
    expect(deliveries.body[0].channel).toBe('email');
  });

  it('webhook تيليجرام عام بيربط الشات، والإعدادات بتعكسه', async () => {
    const { cookie, user } = await registerStore();
    const res = await request(app.getHttpServer())
      .post('/api/v1/telegram/webhook')
      .send({ message: { text: `/start ${user.id}`, chat: { id: 55501 } } })
      .expect(201);
    expect(res.body).toEqual({ ok: true });

    const settings = await request(app.getHttpServer())
      .get('/api/v1/settings')
      .set('Cookie', cookie)
      .expect(200);
    expect(settings.body.telegramChatId).toBe('55501');
    expect(settings.body.channels.telegram).toBe(true);
    expect(settings.body.alertDays).toEqual([7, 3, 1]);

    const cleared = await request(app.getHttpServer())
      .put('/api/v1/settings')
      .set('Cookie', cookie)
      .send({
        alertDays: [7, 3, 1],
        channels: { telegram: false, email: true, whatsapp: false },
        telegramChatId: '',
      })
      .expect(200);
    expect(cleared.body.telegramChatId).toBeNull();
  });

  it('كرون: CRON_SECRET بيفرض Bearer وإلا 401، وGET/POST شغالين', async () => {
    process.env.CRON_SECRET = 'cron-test-secret';
    try {
      await request(app.getHttpServer()).get('/api/v1/cron/alerts').expect(401);
      await request(app.getHttpServer())
        .get('/api/v1/cron/alerts')
        .set('Authorization', 'Bearer wrong')
        .expect(401);
      const ok = await request(app.getHttpServer())
        .get('/api/v1/cron/alerts')
        .set('Authorization', 'Bearer cron-test-secret')
        .expect(200);
      expect(ok.body).toMatchObject({
        stores: expect.any(Number),
        withAlerts: expect.any(Number),
        email: { sent: expect.any(Number), queued: expect.any(Number), failed: expect.any(Number) },
        telegram: { sent: expect.any(Number), queued: expect.any(Number), failed: expect.any(Number) },
      });
      await request(app.getHttpServer())
        .post('/api/v1/cron/alerts')
        .set('Authorization', 'Bearer cron-test-secret')
        .expect(201);
    } finally {
      delete process.env.CRON_SECRET;
    }
    await request(app.getHttpServer()).get('/api/v1/cron/alerts').expect(200);
  });

  it('رفع صورة وجلبها بيناري بكاش، ومن غير جلسة 401 ومحل تاني 404', async () => {
    const { cookie } = await registerStore();
    const png =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=';
    const upload = await request(app.getHttpServer())
      .post('/api/v1/uploads/image')
      .set('Cookie', cookie)
      .send({ dataUrl: `data:image/png;base64,${png}` })
      .expect(201);
    expect(upload.body.url).toBe(`/api/v1/images/${upload.body.id}`);

    const image = await request(app.getHttpServer())
      .get(upload.body.url)
      .set('Cookie', cookie)
      .expect(200);
    expect(image.headers['content-type']).toContain('image/png');
    expect(image.headers['cache-control']).toContain('max-age=31536000');

    await request(app.getHttpServer()).get(upload.body.url).expect(401);

    const other = await registerStore();
    await request(app.getHttpServer())
      .get(upload.body.url)
      .set('Cookie', other.cookie)
      .expect(404);

    const invalid = await request(app.getHttpServer())
      .post('/api/v1/uploads/image')
      .set('Cookie', cookie)
      .send({ dataUrl: 'data:image/png;base64,aGVsbG8=' })
      .expect(400);
    expect(invalid.body.message).toMatch(/[؀-ۿ]/);
  });

  it('حساب وباسورد عبر HTTP: تحديث وتغيير وforgot عام وreset غلط', async () => {
    const { cookie, user } = await registerStore();
    expect(user.phone).toBe('01000000000');

    const account = await request(app.getHttpServer())
      .patch('/api/v1/auth/account')
      .set('Cookie', cookie)
      .send({ storeName: 'اسم جديد', phone: '01110002223' })
      .expect(200);
    expect(account.body.user).toMatchObject({ storeName: 'اسم جديد', phone: '01110002223' });

    const wrongCurrent = await request(app.getHttpServer())
      .post('/api/v1/auth/change-password')
      .set('Cookie', cookie)
      .send({ currentPassword: 'wrong-pass', newPassword: 'newsecret123' })
      .expect(400);
    expect(wrongCurrent.body.message).toContain('الحالية غير صحيحة');

    await request(app.getHttpServer())
      .post('/api/v1/auth/change-password')
      .set('Cookie', cookie)
      .send({ currentPassword: 'secret123', newPassword: 'newsecret123' })
      .expect(201);

    const forgot = await request(app.getHttpServer())
      .post('/api/v1/auth/forgot-password')
      .send({ email: user.email })
      .expect(201);
    expect(forgot.body).toMatchObject({ ok: true, emailConfigured: false });
    expect(forgot.body).not.toHaveProperty('token');

    const reset = await request(app.getHttpServer())
      .post('/api/v1/auth/reset-password')
      .send({ token: 'bogus', newPassword: 'whatever123' })
      .expect(400);
    expect(reset.body.message).toMatch(/[؀-ۿ]/);
  });
});
