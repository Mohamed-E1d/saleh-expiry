import { beforeEach, describe, expect, it } from 'vitest';
import { AuthService } from '../src/auth/auth.service';
import { SalehService } from '../src/saleh/saleh.service';
import { MemoryRepository } from '../src/store/memory.repository';
const FIXTURE_EMAIL = 'fixture@saleh.invalid';
process.env.SALEH_TEST_FIXTURE_PASSWORD = 'fixture-pass-123';

describe('التسجيل والدخول وعزل بيانات المحلات', () => {
  let repo: MemoryRepository;
  let auth: AuthService;
  let saleh: SalehService;

  beforeEach(() => {
    delete process.env.RESEND_API_KEY;
    repo = new MemoryRepository();
    auth = new AuthService(repo);
    saleh = new SalehService(repo);
  });

  it('حساب الاختبار المزروع بيسجل دخول وبياناته موجودة', async () => {
    const user = await auth.login({ email: FIXTURE_EMAIL, password: 'fixture-pass-123' });
    expect(user.storeName).toBe('سوبر ماركت النور');
    expect(user).not.toHaveProperty('passwordHash');
    const dash = await saleh.dashboard(user.id);
    expect(dash.kpis.products).toBeGreaterThan(0);
  });

  it('تسجيل محل جديد، ومنع تكرار الإيميل، ورسالة واحدة لبيانات دخول غلط', async () => {
    const user = await auth.register({
      storeName: 'هايبر المدينة',
      storeType: 'hyper',
      ownerName: 'أحمد',
      email: 'Owner@Hyper.local',
      password: 'secret123',
    });
    expect(user.email).toBe('owner@hyper.local');
    expect(user.storeType).toBe('hyper');

    await expect(
      auth.register({
        storeName: 'محل تاني',
        storeType: 'shop',
        email: 'owner@hyper.local',
        password: 'secret123',
      }),
    ).rejects.toThrow('مسجل قبل كده');

    await expect(auth.login({ email: 'owner@hyper.local', password: 'wrong-pass' })).rejects.toThrow(
      'الإيميل أو كلمة المرور غير صحيحة',
    );
    await expect(auth.login({ email: 'nobody@hyper.local', password: 'secret123' })).rejects.toThrow(
      'الإيميل أو كلمة المرور غير صحيحة',
    );
  });

  it('عزل كامل: كل محل بيشوف بياناته هو بس', async () => {
    const a = await auth.register({
      storeName: 'محل أ',
      storeType: 'shop',
      email: 'a@shop.local',
      password: 'secret123',
    });
    const b = await auth.register({
      storeName: 'مخزن ب',
      storeType: 'warehouse',
      email: 'b@shop.local',
      password: 'secret123',
    });

    const product = await saleh.createProduct(a.id, {
      name: 'سكر أبيض 1 كجم',
      category: 'مواد جافة',
      unit: 'كيس',
    });
    const batch = await saleh.createBatch(a.id, {
      productId: product!.id,
      batchCode: 'SUG-1',
      qty: 10,
      expiryDate: new Date(Date.now() + 2 * 86_400_000).toISOString(),
      purchasePrice: 30,
      salePrice: 40,
      location: 'رف 1',
    });

    expect(await saleh.listProducts(b.id)).toEqual([]);
    expect(await saleh.listBatches(b.id)).toEqual([]);
    expect((await saleh.dashboard(b.id)).kpis).toMatchObject({ products: 0, batches: 0 });
    expect(await saleh.alerts(b)).toEqual([]);
    // دفعة المحل أ مش ظاهرة ولا قابلة للتعديل من حساب ب
    await expect(saleh.createMovement(b.id, batch.id, { type: 'sale', qty: 1 })).rejects.toThrow(
      'الدفعة غير موجودة',
    );
    await expect(
      saleh.createBatch(b.id, {
        productId: product!.id,
        batchCode: 'X-1',
        qty: 1,
        expiryDate: new Date().toISOString(),
        purchasePrice: 1,
        salePrice: 2,
        location: 'رف',
      }),
    ).rejects.toThrow('المنتج المختار غير موجود');

    // إعدادات كل محل مستقلة
    await saleh.updateSettings(a.id, {
      alertDays: [3],
      channels: { telegram: true, email: true, whatsapp: false },
    });
    expect((await saleh.getSettings(b.id)).alertDays).not.toEqual([3]);
  });

  it('outbox: تسجيل صريح من غير مزود، ومنع تكرار نفس الملخص في نفس اليوم', async () => {
    const demo = await auth.login({ email: FIXTURE_EMAIL, password: 'fixture-pass-123' });

    // قراءة التنبيهات بس — من غير أي إرسال أو تسجيل في سجل الإرسال.
    await saleh.alerts(demo);
    expect(await saleh.deliveries(demo.id)).toHaveLength(0);

    const first = await saleh.sendAlertEmail(demo);
    expect(first.status).toBe('queued_no_provider');
    expect(first.message).toContain('لسه ما اتبعتش');
    expect(first.outbox?.to).toBe(FIXTURE_EMAIL);
    expect(first.alertCount).toBeGreaterThan(0);

    // إعادة الإرسال في نفس اليوم لا يكرر نفس الملخص، وقراءة التنبيهات ما بتسجلش حاجة
    await saleh.alerts(demo);
    const second = await saleh.sendAlertEmail(demo);
    expect(second.deduped).toBe(true);
    expect(second.outbox?.id).toBe(first.outbox?.id);

    const outbox = await saleh.emailOutbox(demo.id);
    expect(outbox).toHaveLength(1);
    expect(outbox[0].status).toBe('queued_no_provider');
  });
});
