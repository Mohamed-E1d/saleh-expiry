import { beforeEach, describe, expect, it } from 'vitest';
import { SalehService } from '../src/saleh/saleh.service';
import { MemoryRepository } from '../src/store/memory.repository';
import { TEST_STORE_ID } from '../src/store/seed';
import { AuthUser } from '../src/store/types';

const demoUser: AuthUser = {
  id: TEST_STORE_ID,
  storeName: 'سوبر ماركت النور',
  storeType: 'shop',
  email: 'fixture@saleh.invalid',
};

const sub = {
  endpoint: 'https://push.example.com/sub/abc',
  keys: { p256dh: 'p256dh-key', auth: 'auth-key' },
  userAgent: 'test-agent',
};

describe('تنبيهات التطبيق (Web Push)', () => {
  let service: SalehService;

  beforeEach(() => {
    delete process.env.VAPID_PUBLIC_KEY;
    delete process.env.VAPID_PRIVATE_KEY;
    service = new SalehService(new MemoryRepository());
  });

  it('اشتراك الجهاز بيتسجل مرة واحدة وبيظهر في الإعدادات', async () => {
    const first = await service.subscribePush(demoUser, sub);
    expect(first.subscribed).toBe(true);
    expect(first.pushDevices).toBe(1);

    // نفس الجهاز تاني = تحديث مش تكرار
    const second = await service.subscribePush(demoUser, { ...sub, userAgent: 'new-agent' });
    expect(second.pushDevices).toBe(1);

    const settings = await service.getSettings(TEST_STORE_ID);
    expect(settings.channels.push).toBe(true);
    expect(settings.pushDevices).toBe(1);
    expect(settings.pushConfigured).toBe(false);
    expect(settings.vapidPublicKey).toBeNull();
  });

  it('من غير مفاتيح VAPID الإشعار بيتسجل queued_no_provider ومش بيتدعي الإرسال', async () => {
    await service.subscribePush(demoUser, sub);
    const res = await service.testPush(demoUser);
    expect(res.status).toBe('queued_no_provider');

    const deliveries = await service.deliveries(TEST_STORE_ID);
    expect(deliveries.some((d) => d.channel === 'push' && d.status === 'queued_no_provider')).toBe(
      true,
    );
  });

  it('ملخص التنبيهات على Push بيحترم dedupe اليومي', async () => {
    await service.subscribePush(demoUser, sub);
    const first = await service.sendAlertPush(demoUser);
    expect(first.alertCount).toBeGreaterThan(0);
    const second = await service.sendAlertPush(demoUser);
    expect(second.deduped).toBe(true);
  });

  it('إلغاء الاشتراك بيشيل الجهاز، وقفل القناة بيوقف الإرسال صراحة', async () => {
    await service.subscribePush(demoUser, sub);
    const removed = await service.unsubscribePush(demoUser, { endpoint: sub.endpoint });
    expect(removed.removed).toBe(true);
    expect(removed.pushDevices).toBe(0);

    await service.updateSettings(TEST_STORE_ID, {
      alertDays: [7, 3, 1],
      channels: { telegram: false, email: true, whatsapp: false, push: false },
    });
    const res = await service.testPush(demoUser);
    expect(res.status).toBe('channel_off');
  });

  it('الكرون اليومي بيشمل قناة Push', async () => {
    await service.subscribePush(demoUser, sub);
    const summary = await service.cronAlerts();
    expect(summary.push.queued).toBeGreaterThan(0);
  });
});
