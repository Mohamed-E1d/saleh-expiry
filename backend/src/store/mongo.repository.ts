import { Injectable } from '@nestjs/common';
import mongoose, { Connection, Model, Types } from 'mongoose';
import {
  BatchSchema,
  EmailOutboxSchema,
  ImageSchema,
  MovementSchema,
  ProductSchema,
  PushSubscriptionSchema,
  SettingsSchema,
  UserSchema,
} from './schemas';
import {
  Batch,
  DEFAULT_SETTINGS,
  EmailOutboxEntry,
  Movement,
  NewBatch,
  NewEmailOutboxEntry,
  NewMovement,
  NewProduct,
  NewPushSubscription,
  NewStoredImage,
  NewUser,
  Product,
  PushSubscriptionRecord,
  Settings,
  StoredImage,
  StoreRepository,
  User,
} from './types';

// كاش للاتصال عبر استدعاءات serverless (Vercel) عشان منفتحش اتصال جديد كل مرة.
let cachedConnection: Promise<Connection> | null = null;

function connect(uri: string): Promise<Connection> {
  if (!cachedConnection) {
    cachedConnection = mongoose
      .createConnection(uri, { serverSelectionTimeoutMS: 10_000 })
      .asPromise()
      .catch((err) => {
        cachedConnection = null;
        throw err;
      });
  }
  return cachedConnection;
}

const iso = (v: unknown): string =>
  v instanceof Date ? v.toISOString() : new Date(v as string).toISOString();

type Doc = Record<string, unknown>;

/** يحوّل patch فيه undefined لمسح فعلي ($unset) وباقيه $set. */
function toUpdate(patch: Record<string, unknown>): Record<string, unknown> {
  const $set: Record<string, unknown> = {};
  const $unset: Record<string, string> = {};
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) $unset[key] = '';
    else $set[key] = value;
  }
  const update: Record<string, unknown> = {};
  if (Object.keys($set).length) update.$set = $set;
  if (Object.keys($unset).length) update.$unset = $unset;
  return update;
}

@Injectable()
export class MongoRepository implements StoreRepository {
  readonly storage = 'mongodb' as const;
  constructor(private readonly uri: string) {}

  private async models() {
    const conn = await connect(this.uri);
    const model = (name: string, schema: unknown): Model<Doc> =>
      (conn.models[name] as Model<Doc>) ?? conn.model<Doc>(name, schema as never);
    return {
      User: model('User', UserSchema),
      Product: model('Product', ProductSchema),
      Batch: model('Batch', BatchSchema),
      Movement: model('Movement', MovementSchema),
      Settings: model('Settings', SettingsSchema),
      EmailOutbox: model('EmailOutbox', EmailOutboxSchema),
      Image: model('Image', ImageSchema),
      PushSubscription: model('PushSubscription', PushSubscriptionSchema),
    };
  }

  private toUser = (d: Doc): User => ({
    id: String(d._id),
    storeName: d.storeName as string,
    storeType: d.storeType as User['storeType'],
    ownerName: (d.ownerName as string) || undefined,
    phone: (d.phone as string) || undefined,
    email: d.email as string,
    passwordHash: d.passwordHash as string,
    passwordResetTokenHash: (d.passwordResetTokenHash as string) || undefined,
    passwordResetExpiresAt: d.passwordResetExpiresAt ? iso(d.passwordResetExpiresAt) : undefined,
    createdAt: iso(d.createdAt),
    updatedAt: iso(d.updatedAt),
  });

  private toProduct = (d: Doc): Product => ({
    id: String(d._id),
    storeId: String(d.storeId),
    name: d.name as string,
    category: d.category as string,
    unit: d.unit as string,
    barcode: (d.barcode as string) || undefined,
    imageUrl: (d.imageUrl as string) || undefined,
    deletedAt: d.deletedAt ? iso(d.deletedAt) : null,
    createdAt: iso(d.createdAt),
    updatedAt: iso(d.updatedAt),
  });

  private toBatch = (d: Doc): Batch => ({
    id: String(d._id),
    storeId: String(d.storeId),
    productId: String(d.productId),
    batchCode: (d.batchCode as string) || undefined,
    qty: d.qty as number,
    initialQty: d.initialQty as number,
    expiryDate: iso(d.expiryDate),
    productionDate: d.productionDate ? iso(d.productionDate) : undefined,
    receivedDate: d.receivedDate ? iso(d.receivedDate) : undefined,
    supplierName: (d.supplierName as string) || undefined,
    courierName: (d.courierName as string) || undefined,
    purchasePrice: d.purchasePrice as number,
    salePrice: d.salePrice as number,
    location: d.location as string,
    offerDiscount: (d.offerDiscount as number | null) ?? null,
    alertsMuted: Boolean(d.alertsMuted),
    deletedAt: d.deletedAt ? iso(d.deletedAt) : null,
    createdAt: iso(d.createdAt),
    updatedAt: iso(d.updatedAt),
  });

  private toMovement = (d: Doc): Movement => ({
    id: String(d._id),
    storeId: String(d.storeId),
    batchId: String(d.batchId),
    type: d.type as Movement['type'],
    qty: d.qty as number,
    note: (d.note as string) || undefined,
    reason: (d.reason as string) || undefined,
    productId: d.productId ? String(d.productId) : undefined,
    productName: (d.productName as string) || undefined,
    batchCode: (d.batchCode as string) || undefined,
    unit: (d.unit as string) || undefined,
    value: typeof d.value === 'number' ? d.value : undefined,
    createdAt: iso(d.createdAt),
  });

  private toOutbox = (d: Doc): EmailOutboxEntry => ({
    id: String(d._id),
    storeId: String(d.storeId),
    channel: (d.channel as EmailOutboxEntry['channel']) ?? 'email',
    to: d.to as string,
    subject: d.subject as string,
    body: d.body as string,
    alertCount: d.alertCount as number,
    status: d.status as EmailOutboxEntry['status'],
    dedupeKey: d.dedupeKey as string,
    error: (d.error as string) || undefined,
    sentAt: d.sentAt ? iso(d.sentAt) : undefined,
    createdAt: iso(d.createdAt),
  });

  private toPushSubscription = (d: Doc): PushSubscriptionRecord => ({
    id: String(d._id),
    storeId: String(d.storeId),
    endpoint: d.endpoint as string,
    keys: {
      p256dh: (d.keys as Doc)?.p256dh as string,
      auth: (d.keys as Doc)?.auth as string,
    },
    userAgent: (d.userAgent as string) || undefined,
    createdAt: iso(d.createdAt),
    updatedAt: iso(d.updatedAt),
  });

  private toImage = (d: Doc): StoredImage => ({
    id: String(d._id),
    storeId: String(d.storeId),
    contentType: d.contentType as string,
    dataBase64: d.dataBase64 as string,
    createdAt: iso(d.createdAt),
  });

  private validId(id: string) {
    return Types.ObjectId.isValid(id);
  }

  async getUserByEmail(email: string) {
    const { User } = await this.models();
    const doc = await User.findOne({ email: email.toLowerCase() }).lean();
    return doc ? this.toUser(doc) : null;
  }
  async getUserById(id: string) {
    if (!this.validId(id)) return null;
    const { User } = await this.models();
    const doc = await User.findById(id).lean();
    return doc ? this.toUser(doc) : null;
  }
  async getUserByPasswordResetTokenHash(tokenHash: string) {
    const { User } = await this.models();
    const doc = await User.findOne({ passwordResetTokenHash: tokenHash }).lean();
    return doc ? this.toUser(doc) : null;
  }
  async listUsers() {
    const { User } = await this.models();
    return (await User.find({}).lean()).map(this.toUser);
  }
  async createUser(data: NewUser) {
    const { User } = await this.models();
    return this.toUser((await User.create(data)).toObject());
  }
  async updateUser(id: string, patch: Partial<NewUser>) {
    if (!this.validId(id)) return null;
    const { User } = await this.models();
    const doc = await User.findByIdAndUpdate(id, toUpdate(patch as Record<string, unknown>), {
      new: true,
    }).lean();
    return doc ? this.toUser(doc) : null;
  }

  async deleteUserCascade(id: string) {
    if (!this.validId(id)) return false;
    const m = await this.models();
    await Promise.all([
      m.Product.deleteMany({ storeId: id }),
      m.Batch.deleteMany({ storeId: id }),
      m.Movement.deleteMany({ storeId: id }),
      m.EmailOutbox.deleteMany({ storeId: id }),
      m.Image.deleteMany({ storeId: id }),
      m.PushSubscription.deleteMany({ storeId: id }),
      m.Settings.deleteMany({ key: id }),
    ]);
    const res = await m.User.deleteOne({ _id: id });
    return (res.deletedCount ?? 0) > 0;
  }

  // deletedAt: null بيمسك المحذوف ناعمًا بس — المستندات القديمة من غير الحقل بتظهر عادي.
  async listProducts(storeId: string) {
    const { Product } = await this.models();
    return (await Product.find({ storeId, deletedAt: null }).lean()).map(this.toProduct);
  }
  async getProduct(storeId: string, id: string) {
    if (!this.validId(id)) return null;
    const { Product } = await this.models();
    const doc = await Product.findOne({ _id: id, storeId, deletedAt: null }).lean();
    return doc ? this.toProduct(doc) : null;
  }
  async createProduct(data: NewProduct) {
    const { Product } = await this.models();
    return this.toProduct((await Product.create(data)).toObject());
  }
  async updateProduct(storeId: string, id: string, patch: Partial<NewProduct>) {
    if (!this.validId(id)) return null;
    const { Product } = await this.models();
    const doc = await Product.findOneAndUpdate(
      { _id: id, storeId, deletedAt: null },
      toUpdate(patch as Record<string, unknown>),
      { new: true },
    ).lean();
    return doc ? this.toProduct(doc) : null;
  }
  async deleteProduct(storeId: string, id: string) {
    if (!this.validId(id)) return false;
    const { Product } = await this.models();
    const doc = await Product.findOneAndUpdate(
      { _id: id, storeId, deletedAt: null },
      { $set: { deletedAt: new Date() } },
      { new: true },
    ).lean();
    return Boolean(doc);
  }

  async listBatches(storeId: string) {
    const { Batch } = await this.models();
    return (await Batch.find({ storeId, deletedAt: null }).lean()).map(this.toBatch);
  }
  async getBatch(storeId: string, id: string) {
    if (!this.validId(id)) return null;
    const { Batch } = await this.models();
    const doc = await Batch.findOne({ _id: id, storeId, deletedAt: null }).lean();
    return doc ? this.toBatch(doc) : null;
  }
  async createBatch(data: NewBatch) {
    const { Batch } = await this.models();
    return this.toBatch((await Batch.create(data)).toObject());
  }
  async updateBatch(storeId: string, id: string, patch: Partial<NewBatch>) {
    if (!this.validId(id)) return null;
    const { Batch } = await this.models();
    const doc = await Batch.findOneAndUpdate(
      { _id: id, storeId, deletedAt: null },
      toUpdate(patch as Record<string, unknown>),
      { new: true },
    ).lean();
    return doc ? this.toBatch(doc) : null;
  }
  async deleteBatch(storeId: string, id: string) {
    if (!this.validId(id)) return false;
    const { Batch } = await this.models();
    const doc = await Batch.findOneAndUpdate(
      { _id: id, storeId, deletedAt: null },
      { $set: { deletedAt: new Date() } },
      { new: true },
    ).lean();
    return Boolean(doc);
  }
  async deleteBatchesByProduct(storeId: string, productId: string) {
    if (!this.validId(productId)) return;
    const { Batch } = await this.models();
    await Batch.updateMany(
      { storeId, productId, deletedAt: null },
      { $set: { deletedAt: new Date() } },
    );
    // الحركات لا تُحذف أبدًا — تفضل في السجل والتقارير.
  }

  async listMovements(storeId: string) {
    const { Movement } = await this.models();
    return (await Movement.find({ storeId }).lean()).map(this.toMovement);
  }
  async createMovement(data: NewMovement) {
    const { Movement } = await this.models();
    return this.toMovement((await Movement.create(data)).toObject());
  }

  async getSettings(storeId: string): Promise<Settings> {
    const { Settings } = await this.models();
    const doc = await Settings.findOne({ key: storeId }).lean();
    if (!doc) return JSON.parse(JSON.stringify(DEFAULT_SETTINGS)) as Settings;
    const channels = doc.channels as Settings['channels'];
    return {
      alertDays: (doc.alertDays as number[]) ?? [...DEFAULT_SETTINGS.alertDays],
      channels: {
        telegram: Boolean(channels?.telegram),
        email: Boolean(channels?.email),
        whatsapp: Boolean(channels?.whatsapp),
        // الإعدادات القديمة من قبل قناة Push: مفعّلة افتراضيًا لحد ما اليوزر يقفلها.
        push: channels?.push === undefined ? true : Boolean(channels.push),
      },
      telegramChatId: (doc.telegramChatId as string) || undefined,
    };
  }
  async saveSettings(storeId: string, settings: Settings): Promise<Settings> {
    const { Settings } = await this.models();
    await Settings.findOneAndUpdate(
      { key: storeId },
      toUpdate({
        key: storeId,
        alertDays: settings.alertDays,
        channels: settings.channels,
        telegramChatId: settings.telegramChatId,
      }),
      { upsert: true, new: true },
    ).lean();
    return this.getSettings(storeId);
  }

  async listEmailOutbox(storeId: string) {
    const { EmailOutbox } = await this.models();
    return (await EmailOutbox.find({ storeId }).sort({ createdAt: -1 }).lean()).map(this.toOutbox);
  }
  async findEmailOutboxByDedupe(storeId: string, dedupeKey: string) {
    const { EmailOutbox } = await this.models();
    const doc = await EmailOutbox.findOne({ storeId, dedupeKey }).lean();
    return doc ? this.toOutbox(doc) : null;
  }
  async createEmailOutbox(data: NewEmailOutboxEntry) {
    const { EmailOutbox } = await this.models();
    return this.toOutbox((await EmailOutbox.create(data)).toObject());
  }
  async updateEmailOutbox(
    id: string,
    patch: Partial<Pick<EmailOutboxEntry, 'status' | 'error' | 'sentAt' | 'to'>>,
  ) {
    if (!this.validId(id)) return null;
    const { EmailOutbox } = await this.models();
    const doc = await EmailOutbox.findByIdAndUpdate(
      id,
      toUpdate(patch as Record<string, unknown>),
      { new: true },
    ).lean();
    return doc ? this.toOutbox(doc) : null;
  }

  async createImage(data: NewStoredImage) {
    const { Image } = await this.models();
    return this.toImage((await Image.create(data)).toObject());
  }
  async getImage(storeId: string, id: string) {
    if (!this.validId(id) || !this.validId(storeId)) return null;
    const { Image } = await this.models();
    const doc = await Image.findOne({ _id: id, storeId }).lean();
    return doc ? this.toImage(doc) : null;
  }

  async listPushSubscriptions(storeId: string) {
    if (!this.validId(storeId)) return [];
    const { PushSubscription } = await this.models();
    return (await PushSubscription.find({ storeId }).lean()).map(this.toPushSubscription);
  }
  async upsertPushSubscription(data: NewPushSubscription) {
    const { PushSubscription } = await this.models();
    const doc = await PushSubscription.findOneAndUpdate(
      { storeId: data.storeId, endpoint: data.endpoint },
      { $set: { keys: data.keys, userAgent: data.userAgent } },
      { upsert: true, new: true },
    ).lean();
    return this.toPushSubscription(doc as Doc);
  }
  async deletePushSubscription(storeId: string, endpoint: string) {
    if (!this.validId(storeId)) return false;
    const { PushSubscription } = await this.models();
    const res = await PushSubscription.deleteOne({ storeId, endpoint });
    return (res.deletedCount ?? 0) > 0;
  }
}
