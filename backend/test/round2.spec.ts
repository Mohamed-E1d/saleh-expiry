import { beforeEach, describe, expect, it } from 'vitest';
import { AuthService } from '../src/auth/auth.service';
import { addDays, todayInCairo } from '../src/domain/expiry';
import { SalehService } from '../src/saleh/saleh.service';
import { MemoryRepository } from '../src/store/memory.repository';
import { AuthUser } from '../src/store/types';

const iso = (d: number) => `${addDays(todayInCairo(), d)}T00:00:00.000Z`;

describe('جولة إصلاحات صالِح — منتج/كتم/1970/فلوس/ديمو', () => {
  let repo: MemoryRepository;
  let auth: AuthService;
  let saleh: SalehService;
  let user: AuthUser;

  beforeEach(async () => {
    repo = new MemoryRepository(false);
    auth = new AuthService(repo);
    saleh = new SalehService(repo);
    user = await auth.register({
      storeName: 'محل الاختبار',
      storeType: 'shop',
      email: 'owner@test.local',
      password: 'secret123',
    });
  });

  async function makeBatch(expiryOffset = 2) {
    const product = await saleh.createProduct(user.id, {
      name: `منتج ${Math.random()}`,
      category: 'ألبان',
      unit: 'علبة',
      barcode: '622000000001',
    });
    const batch = await saleh.createBatch(user.id, {
      productId: product!.id,
      qty: 10,
      expiryDate: iso(expiryOffset),
      purchasePrice: 10,
      salePrice: 15,
      location: 'رف 1',
    });
    return { product: product!, batch };
  }

  it('تعديل منتج بباركود وصورة null مش 500 وبيتمسحوا', async () => {
    const { product } = await makeBatch();
    const updated = await saleh.updateProduct(user.id, product.id, {
      name: 'اسم جديد',
      barcode: null,
      imageUrl: null,
    });
    expect(updated?.name).toBe('اسم جديد');
    expect(updated?.barcode).toBeUndefined();
  });

  it('الكتم له فك: mutedAlerts بترجع المكتومة وفك الكتم بيرجع التنبيه', async () => {
    const { batch } = await makeBatch(1);
    expect(await saleh.alerts(user)).toHaveLength(1);
    await saleh.setBatchAlertsMuted(user.id, batch.id, true);
    expect(await saleh.alerts(user)).toHaveLength(0);
    const muted = await saleh.mutedAlerts(user);
    expect(muted.map((b) => b.id)).toEqual([batch.id]);
    await saleh.setBatchAlertsMuted(user.id, batch.id, false);
    expect(await saleh.mutedAlerts(user)).toHaveLength(0);
    expect(await saleh.alerts(user)).toHaveLength(1);
  });

  it('تاريخ إنتاج 1970 القديم بيتنضف من الداتا والعرض', async () => {
    const { batch } = await makeBatch();
    await repo.updateBatch(user.id, batch.id, {
      productionDate: '1970-01-01T00:00:00.000Z',
      receivedDate: '1970-01-01T00:00:00.000Z',
    });
    const views = await saleh.listBatches(user.id);
    expect(views[0].productionDate).toBeUndefined();
    expect(views[0].receivedDate).toBeUndefined();
    const stored = await repo.getBatch(user.id, batch.id);
    expect(stored?.productionDate).toBeUndefined();
    expect(stored?.receivedDate).toBeUndefined();
  });

  it('فلوس الشهر: بيع وتلف وخسارة ومعرّض للخسارة', async () => {
    const { batch } = await makeBatch(2);
    await saleh.createMovement(user.id, batch.id, { type: 'sale', qty: 2 });
    await saleh.createMovement(user.id, batch.id, { type: 'waste', qty: 1, reason: 'تلف' });
    const dash = await saleh.dashboard(user.id);
    expect(dash.money.salesValue).toBe(30);
    expect(dash.money.wasteValue).toBe(10);
    expect(dash.money.lossValue).toBe(10);
    expect(dash.money.atRiskValue).toBeGreaterThan(0);
    const reports = await saleh.reports(user.id);
    expect(reports.money.salesValue).toBe(30);
  });

  it('حساب العرض القديم بيتمسح ببياناته عند الإقلاع ومفيش زرع جديد', async () => {
    const legacy = await auth.register({
      storeName: 'سوبر ماركت النور',
      storeType: 'shop',
      email: 'demo@saleh.local',
      password: 'whatever123',
    });
    await saleh.createProduct(legacy.id, { name: 'منتج عرض', category: 'x', unit: 'علبة' });
    await auth.onModuleInit();
    expect(await repo.getUserByEmail('demo@saleh.local')).toBeNull();
    expect(await repo.listProducts(legacy.id)).toEqual([]);
    // إقلاع تاني ما بيزرعش حساب عرض
    await auth.onModuleInit();
    expect(await repo.getUserByEmail('demo@saleh.local')).toBeNull();
  });
});
