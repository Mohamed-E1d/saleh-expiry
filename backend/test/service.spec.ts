import { beforeEach, describe, expect, it } from 'vitest';
import { SalehService } from '../src/saleh/saleh.service';
import { MemoryRepository } from '../src/store/memory.repository';
import { DEMO_STORE_ID } from '../src/store/seed';
import { AuthUser } from '../src/store/types';

const demoUser: AuthUser = {
  id: DEMO_STORE_ID,
  storeName: 'سوبر ماركت النور',
  storeType: 'shop',
  email: 'demo@saleh.local',
};
const S = DEMO_STORE_ID;

describe('SalehService على بيانات memory-demo', () => {
  let service: SalehService;

  beforeEach(() => {
    service = new SalehService(new MemoryRepository());
  });

  it('health بيصرّح بوضع memory-demo', () => {
    expect(service.health()).toEqual({ ok: true, service: 'saleh-api', storage: 'memory-demo' });
  });

  it('البيانات المزروعة فيها منتهي وقريب وسليم، والداشبورد متسق', async () => {
    const dash = await service.dashboard(S);
    expect(dash.kpis.products).toBeGreaterThan(0);
    expect(dash.kpis.expired).toBeGreaterThan(0);
    expect(dash.kpis.expiring7).toBeGreaterThan(0);
    expect(dash.kpis.atRiskValue).toBeGreaterThan(0);
    expect(dash.chart14).toHaveLength(14);
    expect(dash.urgent.every((b) => b.status !== 'ok')).toBe(true);

    const statuses = new Set((await service.listBatches(S, 'all')).map((b) => b.status));
    expect(statuses).toEqual(new Set(['expired', 'critical', 'soon', 'ok']));
  });

  it('التنبيهات مستوياتها صح ورسائلها عربية', async () => {
    const alerts = await service.alerts(demoUser);
    expect(alerts.length).toBeGreaterThan(0);
    expect(alerts.some((a) => a.level === 'expired')).toBe(true);
    expect(alerts.some((a) => a.level === 'urgent')).toBe(true);
    expect(alerts.every((a) => /[\u0600-\u06FF]/.test(a.message))).toBe(true);
  });

  it('ممنوع البيع من دفعة منتهية', async () => {
    const [expired] = await service.listBatches(S, 'expired');
    await expect(
      service.createMovement(S, expired.id, { type: 'sale', qty: 1 }),
    ).rejects.toThrow('لا يمكن البيع من دفعة منتهية الصلاحية');
  });

  it('ممنوع كمية سالبة أو أكبر من المتاح', async () => {
    const [ok] = await service.listBatches(S, 'ok');
    await expect(service.createMovement(S, ok.id, { type: 'sale', qty: -3 })).rejects.toThrow(
      'الكمية لا يمكن أن تكون سالبة',
    );
    await expect(
      service.createMovement(S, ok.id, { type: 'waste', qty: ok.qty + 1 }),
    ).rejects.toThrow('أكبر من المتاح');
    await expect(
      service.createMovement(S, ok.id, { type: 'adjustment', qty: -(ok.qty + 1) }),
    ).rejects.toThrow('سالبة');
  });

  it('حركة بيع صحيحة بتخصم الكمية، والتسوية الموجبة بتزودها', async () => {
    const [soon] = await service.listBatches(S, 'soon');
    const afterSale = await service.createMovement(S, soon.id, { type: 'sale', qty: 2 });
    expect(afterSale.batch.qty).toBe(soon.qty - 2);
    const afterAdjust = await service.createMovement(S, soon.id, { type: 'adjustment', qty: 5 });
    expect(afterAdjust.batch.qty).toBe(soon.qty + 3);
  });

  it('العرض ممنوع على المنتهية ومسموح على القريبة', async () => {
    const [expired] = await service.listBatches(S, 'expired');
    const [critical] = await service.listBatches(S, 'critical');
    await expect(service.setOffer(S, expired.id, { discountPercent: 30 })).rejects.toThrow('منتهية');
    const offered = await service.setOffer(S, critical.id, { discountPercent: 30 });
    expect(offered.offerDiscount).toBe(30);
  });

  it('إنشاء منتج ودفعة ثم ظهورهم في القوائم والتقارير', async () => {
    const product = await service.createProduct(S, {
      name: 'جبنة رومي 250 جم',
      category: 'ألبان وأجبان',
      unit: 'علبة',
    });
    expect(product?.batchCount).toBe(0);
    expect(product?.nearestExpiry).toBeNull();

    const expiry = new Date(Date.now() + 5 * 86_400_000).toISOString();
    const batch = await service.createBatch(S, {
      productId: product!.id,
      batchCode: 'ROMY-1',
      qty: 10,
      expiryDate: expiry,
      purchasePrice: 80,
      salePrice: 110,
      location: 'ثلاجة الأجبان',
    });
    expect(batch.status).toBe('soon');
    expect(batch.atRiskValue).toBe(800);

    const reports = await service.reports(S);
    expect(reports.byStatus.soon).toBeGreaterThan(0);
    expect(reports.movements).toHaveProperty('sale');
  });

  it('الإعدادات بتتحدث وترجع زي ما اتحفظت', async () => {
    const saved = await service.updateSettings(S, {
      alertDays: [7, 3, 7],
      channels: { telegram: true, email: false, whatsapp: true },
    });
    expect(saved.alertDays).toEqual([7, 3]);
    expect(await service.getSettings(S)).toEqual(saved);
  });
});
