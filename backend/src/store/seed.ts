import { addDays, todayInCairo } from '../domain/expiry';
import { randomUUID } from 'crypto';
import { hashSync } from 'bcryptjs';
import { Batch, DEFAULT_SETTINGS, Movement, Product, Settings, User } from './types';

/** بيانات اختبار داخلية بس — مش حساب عرض ومش قابلة للدخول (باسورد عشوائي مجهول). */
export const TEST_STORE_ID = 'store-fixture';
export const LEGACY_DEMO_EMAIL = 'demo@saleh.local';

/**
 * بيانات اختبار مصرية واقعية للاختبارات الآلية بس.
 * كل التواريخ نسبية لليوم (بتوقيت القاهرة) عشان الدفعات تفضل
 * فيها منتهية وقريبة وسليمة مهما كان يوم التشغيل.
 */
export function buildSeed(today = todayInCairo()): {
  users: User[];
  products: Product[];
  batches: Batch[];
  movements: Movement[];
  settings: Settings;
} {
  const now = new Date().toISOString();
  const iso = (offsetDays: number) => `${addDays(today, offsetDays)}T00:00:00.000Z`;

  const productDefs: Array<[string, string, string, string]> = [
    // name, category, unit, barcode
    ['لبن كامل الدسم 1 لتر', 'ألبان وأجبان', 'علبة', '6221001001015'],
    ['زبادي بلدي 170 جم', 'ألبان وأجبان', 'علبة', '6221001002029'],
    ['جبنة قريش 500 جم', 'ألبان وأجبان', 'علبة', '6221001003033'],
    ['فراخ مجمدة كاملة 1.2 كجم', 'مجمدات', 'كيس', '6221002001012'],
    ['لحمة مفرومة مجمدة 500 جم', 'مجمدات', 'علبة', '6221002002026'],
    ['خضار مشكل مجمد 400 جم', 'مجمدات', 'كيس', '6221002003030'],
    ['أرز مصري 5 كجم', 'مواد جافة', 'شكارة', '6221003001011'],
    ['مكرونة إسباجتي 500 جم', 'مواد جافة', 'كيس', '6221003002025'],
    ['زيت عباد الشمس 1 لتر', 'مواد جافة', 'زجاجة', '6221003003039'],
    ['عصير مانجو 1 لتر', 'مشروبات', 'علبة', '6221004001010'],
    ['بيض بلدي 30 بيضة', 'ألبان وأجبان', 'طبق', '6221001004047'],
    ['سمك بلطي مجمد 1 كجم', 'مجمدات', 'كيس', '6221002004044'],
  ];

  const users: User[] = [
    {
      id: TEST_STORE_ID,
      storeName: 'سوبر ماركت النور',
      storeType: 'shop',
      ownerName: 'بيانات اختبار',
      email: 'fixture@saleh.invalid',
      passwordHash: hashSync(process.env.SALEH_TEST_FIXTURE_PASSWORD || randomUUID(), 10),
      createdAt: now,
      updatedAt: now,
    },
  ];

  const products: Product[] = productDefs.map(([name, category, unit, barcode], i) => ({
    id: `prod-${i + 1}`,
    storeId: TEST_STORE_ID,
    name,
    category,
    unit,
    barcode,
    createdAt: now,
    updatedAt: now,
  }));

  // productIndex, batchCode, qty, initialQty, expiryOffset, productionOffset, purchase, sale, location
  const batchDefs: Array<[number, string, number, number, number, number, number, number, string]> = [
    [0, 'MLK-2401', 18, 60, -2, -16, 32, 42, 'ثلاجة الألبان — رف 1'],
    [0, 'MLK-2402', 45, 60, 2, -12, 32, 42, 'ثلاجة الألبان — رف 1'],
    [0, 'MLK-2403', 60, 60, 9, -5, 33, 43, 'ثلاجة الألبان — رف 2'],
    [1, 'YOG-118', 24, 48, 0, -7, 9, 14, 'ثلاجة الألبان — رف 3'],
    [1, 'YOG-119', 48, 48, 6, -1, 9, 14, 'ثلاجة الألبان — رف 3'],
    [2, 'CHS-077', 12, 30, -5, -20, 55, 75, 'ثلاجة الأجبان'],
    [2, 'CHS-078', 26, 30, 4, -11, 55, 75, 'ثلاجة الأجبان'],
    [3, 'CHK-310', 35, 50, 21, -39, 145, 185, 'فريزر 1'],
    [4, 'MEAT-204', 20, 40, 3, -57, 160, 210, 'فريزر 1'],
    [5, 'VEG-512', 40, 40, 45, -45, 38, 55, 'فريزر 2'],
    [6, 'RICE-090', 25, 25, 180, -90, 210, 265, 'مخزن جاف — رف أ'],
    [7, 'PSTA-331', 80, 100, 12, -168, 18, 26, 'مخزن جاف — رف ب'],
    [8, 'OIL-145', 30, 36, 7, -173, 72, 95, 'مخزن جاف — رف ج'],
    [9, 'JCE-260', 22, 36, 1, -29, 28, 40, 'ثلاجة المشروبات'],
    [10, 'EGG-619', 15, 20, 5, -9, 135, 170, 'ثلاجة الألبان — رف 4'],
    [11, 'FSH-402', 16, 25, 14, -76, 95, 130, 'فريزر 2'],
  ];

  const batches: Batch[] = batchDefs.map(
    ([pi, batchCode, qty, initialQty, expiryOff, prodOff, purchasePrice, salePrice, location], i) => ({
      id: `batch-${i + 1}`,
      storeId: TEST_STORE_ID,
      productId: products[pi].id,
      batchCode,
      qty,
      initialQty,
      expiryDate: iso(expiryOff),
      productionDate: iso(prodOff),
      purchasePrice,
      salePrice,
      location,
      offerDiscount: null,
      alertsMuted: false,
      createdAt: now,
      updatedAt: now,
    }),
  );

  // حركات seed بـ snapshots كاملة (منتج/كود/وحدة/قيمة) زي الحركات الحقيقية.
  const snapshot = (batchIndex: number) => {
    const batch = batches[batchIndex];
    const product = products.find((p) => p.id === batch.productId)!;
    return {
      productId: product.id,
      productName: product.name,
      batchCode: batch.batchCode,
      unit: product.unit,
    };
  };
  const movements: Movement[] = [
    { id: 'mov-1', storeId: TEST_STORE_ID, batchId: 'batch-1', type: 'sale', qty: 42, note: 'مبيعات قبل الانتهاء', reason: 'مبيعات قبل الانتهاء', value: 42 * 42, ...snapshot(0), createdAt: iso(-3) },
    { id: 'mov-2', storeId: TEST_STORE_ID, batchId: 'batch-6', type: 'waste', qty: 18, note: 'هالك — انتهت الصلاحية', reason: 'انتهت الصلاحية', value: 18 * 55, ...snapshot(5), createdAt: iso(-1) },
    { id: 'mov-3', storeId: TEST_STORE_ID, batchId: 'batch-12', type: 'sale', qty: 20, value: 20 * 26, ...snapshot(11), createdAt: iso(-2) },
    { id: 'mov-4', storeId: TEST_STORE_ID, batchId: 'batch-15', type: 'adjustment', qty: -5, note: 'كسر أثناء النقل', reason: 'كسر أثناء النقل', value: -5 * 135, ...snapshot(14), createdAt: iso(-1) },
    { id: 'mov-5', storeId: TEST_STORE_ID, batchId: 'batch-14', type: 'sale', qty: 14, value: 14 * 40, ...snapshot(13), createdAt: iso(0) },
  ];

  return {
    users,
    products,
    batches,
    movements,
    settings: {
      ...(JSON.parse(JSON.stringify(DEFAULT_SETTINGS)) as Settings),
      telegramChatId: undefined,
    },
  };
}
