export type StoreType = 'shop' | 'hyper' | 'warehouse';

/** حساب المحل/الهايبر/المخزن — هو نفسه الـ store اللي البيانات مربوطة بيه (storeId = user.id). */
export interface User {
  id: string;
  storeName: string;
  storeType: StoreType;
  ownerName?: string;
  phone?: string;
  email: string;
  passwordHash: string;
  /** هاش توكن إعادة تعيين كلمة المرور (التوكن نفسه ما بيتخزنش ولا بيرجع في أي رد). */
  passwordResetTokenHash?: string;
  passwordResetExpiresAt?: string;
  createdAt: string;
  updatedAt: string;
}

/** بيانات اليوزر الآمنة للردود والجلسة (من غير هاش الباسورد). */
export interface AuthUser {
  id: string;
  storeName: string;
  storeType: StoreType;
  ownerName?: string;
  phone?: string;
  email: string;
}

export const toAuthUser = (u: User): AuthUser => ({
  id: u.id,
  storeName: u.storeName,
  storeType: u.storeType,
  ownerName: u.ownerName,
  phone: u.phone,
  email: u.email,
});

export interface Product {
  id: string;
  storeId: string;
  name: string;
  category: string;
  /** الوحدة الأساسية اللي بتتخزن بيها كل الكميات (عبوة/علبة...). */
  unit: string;
  barcode?: string;
  /** وحدة تعبئة أكبر (كرتونة) — اختيارية، للإدخال والعرض بس، التخزين دايمًا بالوحدة الأساسية. */
  packUnit?: string;
  /** الكرتونة فيها كام وحدة أساسية. */
  unitsPerPack?: number;
  /** باركود الكرتونة — مختلف عن باركود العبوة وبيحرّك unitsPerPack مرة واحدة. */
  packBarcode?: string;
  imageUrl?: string;
  /** حذف ناعم: المنتج يختفي من القوائم لكن حركاته تفضل في السجل والتقارير. */
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Batch {
  id: string;
  storeId: string;
  productId: string;
  /** كود الدفعة اختياري — ممكن الدفعة تتسجل من غير كود. */
  batchCode?: string;
  /** الكمية بالوحدة الأساسية دايمًا. */
  qty: number;
  initialQty: number;
  /** لقطة الإدخال: اتكتبت كام وبأي وحدة ومعامل التحويل وقت الاستلام. */
  enteredQty?: number;
  enteredUnit?: 'base' | 'pack';
  unitsPerPackSnapshot?: number;
  expiryDate: string;
  productionDate?: string;
  /** تاريخ نزول/استلام الدفعة (اختياري). */
  receivedDate?: string;
  /** الشركة الموردة (اختياري). */
  supplierName?: string;
  /** اسم المندوب اللي سلّم الدفعة (اختياري). */
  courierName?: string;
  purchasePrice: number;
  salePrice: number;
  location: string;
  offerDiscount: number | null;
  /** كتم تنبيهات الدفعة دي بس — ما بتظهرش في التنبيهات ولا بتتبعت. */
  alertsMuted?: boolean;
  /** حذف ناعم: الدفعة تختفي من القوائم لكن حركاتها تفضل في السجل والتقارير. */
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * أنواع الحركات:
 * sale بيع، waste هالك، return مرتجع للمورد (يخصم زي الهالك)،
 * adjustment تسوية بإشارة، inbound وارد (بيتسجل تلقائيًا عند إدخال دفعة).
 */
export type MovementType = 'sale' | 'waste' | 'adjustment' | 'return' | 'inbound';

export interface Movement {
  id: string;
  storeId: string;
  batchId: string;
  type: MovementType;
  /** للبيع/الهالك/المرتجع/الوارد: كمية موجبة. للتسوية: فرق بإشارة (+ زيادة / - نقص / 0 لتعديل تاريخ). */
  /** الكمية بالوحدة الأساسية دايمًا. */
  qty: number;
  enteredQty?: number;
  enteredUnit?: 'base' | 'pack';
  conversionFactor?: number;
  note?: string;
  reason?: string;
  // Snapshots وقت الحركة — عشان السجل يفضل مفهوم حتى لو المنتج/الدفعة اتحذفوا (soft delete).
  productId?: string;
  productName?: string;
  batchCode?: string;
  unit?: string;
  /** قيمة الحركة: qty × سعر الشراء، وللبيع qty × سعر البيع (وقت الحركة). */
  value?: number;
  createdAt: string;
}

export interface Settings {
  alertDays: number[];
  channels: { telegram: boolean; email: boolean; whatsapp: boolean; push: boolean };
  /** معرّف شات تيليجرام المرتبط بالمحل (بيتحفظ من webhook الـ /start أو يدويًا من الإعدادات). */
  telegramChatId?: string;
}

/** مراحل التنبيه المسموحة بس — أي قيمة تانية بتتفلتر في الإعدادات. */
export const ALLOWED_ALERT_DAYS = [14, 7, 3, 1, 0];

export const DEFAULT_SETTINGS: Settings = {
  alertDays: [7, 3, 1],
  channels: { telegram: false, email: true, whatsapp: false, push: true },
};

export type EmailOutboxStatus = 'queued_no_provider' | 'sent' | 'failed';
export type DeliveryChannel = 'email' | 'telegram' | 'push';

/** اشتراك تنبيهات Push لجهاز/متصفح واحد تابع لمحل — بيتبعت له ملخص التنبيهات حتى والتطبيق مقفول. */
export interface PushSubscriptionRecord {
  id: string;
  storeId: string;
  endpoint: string;
  keys: { p256dh: string; auth: string };
  userAgent?: string;
  createdAt: string;
  updatedAt: string;
}

export type NewPushSubscription = Omit<PushSubscriptionRecord, 'id' | 'createdAt' | 'updatedAt'>;

/**
 * سجل إرسال موحّد لملخصات التنبيهات ورسائل التجربة (إيميل وتيليجرام).
 * بيتصرح بحالته الحقيقية — مفيش ادعاء إرسال من غير مزود.
 * السجلات القديمة من غير channel بتتعامل كإيميل.
 */
export interface EmailOutboxEntry {
  id: string;
  storeId: string;
  channel?: DeliveryChannel;
  /** إيميل المحل أو معرّف شات تيليجرام حسب القناة. */
  to: string;
  subject: string;
  body: string;
  alertCount: number;
  status: EmailOutboxStatus;
  /** مفتاح منع التكرار: نفس الملخص لنفس المحل في نفس اليوم لا يتكرر. */
  dedupeKey: string;
  error?: string;
  sentAt?: string;
  createdAt: string;
}

/** صورة منتج مرفوعة مباشرة (base64 في قاعدة البيانات/الذاكرة) — scoped بالمحل. */
export interface StoredImage {
  id: string;
  storeId: string;
  contentType: string;
  dataBase64: string;
  createdAt: string;
}

export type NewUser = Omit<User, 'id' | 'createdAt' | 'updatedAt'>;
export type NewProduct = Omit<Product, 'id' | 'createdAt' | 'updatedAt'>;
export type NewBatch = Omit<Batch, 'id' | 'createdAt' | 'updatedAt'>;
export type NewMovement = Omit<Movement, 'id' | 'createdAt'>;
export type NewEmailOutboxEntry = Omit<EmailOutboxEntry, 'id' | 'createdAt'>;
export type NewStoredImage = Omit<StoredImage, 'id' | 'createdAt'>;

/**
 * واجهة التخزين: تنفيذان — MongoDB (Mongoose) أو ذاكرة مؤقتة (memory، للاختبارات والتطوير).
 * كل بيانات التشغيل scoped بـ storeId بتاع اليوزر المسجل.
 * الحذف ناعم (deletedAt) والحركات لا تُحذف أبدًا — مفيش أي عملية حذف حركات في الواجهة.
 */
export interface StoreRepository {
  readonly storage: 'mongodb' | 'memory';

  getUserByEmail(email: string): Promise<User | null>;
  getUserById(id: string): Promise<User | null>;
  getUserByPasswordResetTokenHash(tokenHash: string): Promise<User | null>;
  listUsers(): Promise<User[]>;
  createUser(data: NewUser): Promise<User>;
  /** تحديث يوزر — قيمة undefined في الـ patch بتمسح الحقل. */
  updateUser(id: string, patch: Partial<NewUser>): Promise<User | null>;
  /** حذف حساب وكل بياناته نهائيًا — لتنضيف حساب العرض القديم. */
  deleteUserCascade(id: string): Promise<boolean>;

  listProducts(storeId: string): Promise<Product[]>;
  getProduct(storeId: string, id: string): Promise<Product | null>;
  createProduct(data: NewProduct): Promise<Product>;
  updateProduct(storeId: string, id: string, patch: Partial<NewProduct>): Promise<Product | null>;
  /** حذف ناعم (deletedAt) — الحركات تفضل. */
  deleteProduct(storeId: string, id: string): Promise<boolean>;

  listBatches(storeId: string): Promise<Batch[]>;
  getBatch(storeId: string, id: string): Promise<Batch | null>;
  createBatch(data: NewBatch): Promise<Batch>;
  updateBatch(storeId: string, id: string, patch: Partial<NewBatch>): Promise<Batch | null>;
  /** حذف ناعم (deletedAt) — الحركات تفضل. */
  deleteBatch(storeId: string, id: string): Promise<boolean>;
  /** حذف ناعم لكل دفعات منتج — الحركات تفضل. */
  deleteBatchesByProduct(storeId: string, productId: string): Promise<void>;

  listMovements(storeId: string): Promise<Movement[]>;
  createMovement(data: NewMovement): Promise<Movement>;

  getSettings(storeId: string): Promise<Settings>;
  saveSettings(storeId: string, settings: Settings): Promise<Settings>;

  listEmailOutbox(storeId: string): Promise<EmailOutboxEntry[]>;
  findEmailOutboxByDedupe(storeId: string, dedupeKey: string): Promise<EmailOutboxEntry | null>;
  createEmailOutbox(data: NewEmailOutboxEntry): Promise<EmailOutboxEntry>;
  updateEmailOutbox(
    id: string,
    patch: Partial<Pick<EmailOutboxEntry, 'status' | 'error' | 'sentAt' | 'to'>>,
  ): Promise<EmailOutboxEntry | null>;

  createImage(data: NewStoredImage): Promise<StoredImage>;
  getImage(storeId: string, id: string): Promise<StoredImage | null>;

  listPushSubscriptions(storeId: string): Promise<PushSubscriptionRecord[]>;
  /** نفس الجهاز (endpoint) لنفس المحل بيتحدّث مش بيتكرر. */
  upsertPushSubscription(data: NewPushSubscription): Promise<PushSubscriptionRecord>;
  deletePushSubscription(storeId: string, endpoint: string): Promise<boolean>;
}

export const STORE = Symbol('STORE_REPOSITORY');
