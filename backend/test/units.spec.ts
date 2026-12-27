import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../src/auth/auth.service';
import { addDays, todayInCairo } from '../src/domain/expiry';
import { daysPhrase, friendlyDeliveryError, SalehService } from '../src/saleh/saleh.service';
import { MemoryRepository } from '../src/store/memory.repository';
import { AuthUser } from '../src/store/types';

const isoOffset = (days: number) => `${addDays(todayInCairo(), days)}T00:00:00.000Z`;

describe('وحدة أساسية وكرتونة + إصلاحات الجولة', () => {
  let repo: MemoryRepository;
  let saleh: SalehService;
  let user: AuthUser;

  beforeEach(async () => {
    repo = new MemoryRepository();
    const auth = new AuthService(repo);
    saleh = new SalehService(repo);
    user = await auth.register({
      storeName: 'محل الوحدات',
      storeType: 'shop',
      email: 'units@test.local',
      password: 'secret123',
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  async function makeProduct() {
    return saleh.createProduct(user.id, {
      name: 'عصير',
      category: 'مشروبات',
      unit: 'عبوة',
      barcode: '111',
      packUnit: 'كرتونة',
      unitsPerPack: 12,
      packBarcode: '222',
    });
  }

  it('كرتونتين بسعر عبوة 50 = 24 عبوة وخسارة 1200 مش 100', async () => {
    const product = await makeProduct();
    const batch = await saleh.createBatch(user.id, {
      productId: product!.id,
      qty: 2,
      qtyUnit: 'pack',
      priceUnit: 'base',
      expiryDate: isoOffset(5),
      purchasePrice: 50,
      salePrice: 60,
      location: 'المحل',
    });
    expect(batch.qty).toBe(24);
    expect(batch.purchasePrice).toBe(50);
    expect(batch.atRiskValue).toBe(1200);
    expect(batch.enteredQty).toBe(2);
    expect(batch.enteredUnit).toBe('pack');
  });

  it('سعر الكرتونة 600 يتحول لسعر عبوة 50', async () => {
    const product = await makeProduct();
    const batch = await saleh.createBatch(user.id, {
      productId: product!.id,
      qty: 1,
      qtyUnit: 'pack',
      priceUnit: 'pack',
      expiryDate: isoOffset(5),
      purchasePrice: 600,
      salePrice: 720,
      location: 'المحل',
    });
    expect(batch.qty).toBe(12);
    expect(batch.purchasePrice).toBe(50);
    expect(batch.salePrice).toBe(60);
  });

  it('بيع كرتونة يخصم 12 وباركود الكرتونة فريد ومبحوث', async () => {
    const product = await makeProduct();
    await saleh.createBatch(user.id, {
      productId: product!.id, qty: 2, qtyUnit: 'pack', expiryDate: isoOffset(9),
      purchasePrice: 10, salePrice: 15, location: 'المحل',
    });
    const sold = await saleh.sellProduct(user.id, product!.id, { qty: 1, qtyUnit: 'pack' });
    expect(sold.totalQty).toBe(12);
    const found = await saleh.listProducts(user.id, '222');
    expect(found).toHaveLength(1);
    await expect(
      saleh.createProduct(user.id, { name: 'تاني', category: 'x', unit: 'عبوة', barcode: '222' }),
    ).rejects.toThrow(/مستخدم/);
  });

  it('الكتم يخفي التنبيه بس مش الداشبورد، ودفعة صفر مش حرجة ولا في 30 يوم', async () => {
    const product = await makeProduct();
    const batch = await saleh.createBatch(user.id, {
      productId: product!.id, qty: 5, expiryDate: isoOffset(2),
      purchasePrice: 10, salePrice: 15, location: 'المحل',
    });
    await saleh.setBatchAlertsMuted(user.id, batch.id, true);
    const dash = await saleh.dashboard(user.id);
    expect(dash.kpis.alerts).toBe(0);
    expect(dash.kpis.expiringSoon).toBe(1);
    expect(dash.urgent).toHaveLength(1);

    const empty = await saleh.createBatch(user.id, {
      productId: product!.id, qty: 1, expiryDate: isoOffset(1),
      purchasePrice: 10, salePrice: 15, location: 'المحل',
    });
    await saleh.createMovement(user.id, empty.id, { type: 'waste', qty: 1 });
    const views = await saleh.listBatches(user.id);
    expect(views.find((v) => v.id === empty.id)?.status).toBe('ok');
    const reports = await saleh.reports(user.id);
    expect(reports.expiryNext30).toBe(1);
    expect(reports.byStatus.critical).toBe(1);
  });

  it('صيغة أيام ورسالة إيميل عربي', () => {
    expect(daysPhrase(1)).toBe('يوم واحد');
    expect(daysPhrase(10)).toBe('10 أيام');
    expect(daysPhrase(14)).toBe('14 يوم');
    expect(
      friendlyDeliveryError('{"message":"You can only send testing emails to your own email address"}', 'email'),
    ).toContain('وضع التجربة');
  });
});
