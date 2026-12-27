import { Schema } from 'mongoose';

/** Mongoose schemas الحقيقية — بتُستخدم لما MONGODB_URI موجود. كل بيانات التشغيل مربوطة بـ storeId. */

export const UserSchema = new Schema(
  {
    storeName: { type: String, required: true, trim: true },
    storeType: { type: String, required: true, enum: ['shop', 'hyper', 'warehouse'] },
    ownerName: { type: String, trim: true },
    phone: { type: String, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    passwordHash: { type: String, required: true },
    passwordResetTokenHash: { type: String, index: true },
    passwordResetExpiresAt: { type: Date },
  },
  { timestamps: true, collection: 'users' },
);

export const ProductSchema = new Schema(
  {
    storeId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true, index: true },
    unit: { type: String, required: true, trim: true },
    barcode: { type: String, trim: true },
    packUnit: { type: String, trim: true },
    unitsPerPack: { type: Number, min: 1 },
    packBarcode: { type: String, trim: true },
    imageUrl: { type: String, trim: true },
    // حذف ناعم: المنتج يختفي من القوائم وحركاته تفضل.
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'products' },
);

export const BatchSchema = new Schema(
  {
    storeId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    batchCode: { type: String, trim: true },
    qty: { type: Number, required: true, min: 0 },
    initialQty: { type: Number, required: true, min: 0 },
    enteredQty: { type: Number },
    enteredUnit: { type: String, enum: ['base', 'pack'] },
    unitsPerPackSnapshot: { type: Number, min: 1 },
    expiryDate: { type: Date, required: true, index: true },
    productionDate: { type: Date },
    receivedDate: { type: Date },
    supplierName: { type: String, trim: true },
    courierName: { type: String, trim: true },
    purchasePrice: { type: Number, required: true, min: 0 },
    salePrice: { type: Number, required: true, min: 0 },
    location: { type: String, required: true, trim: true },
    offerDiscount: { type: Number, default: null, min: 0, max: 90 },
    alertsMuted: { type: Boolean, default: false },
    // حذف ناعم: الدفعة تختفي من القوائم وحركاتها تفضل.
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'batches' },
);

export const MovementSchema = new Schema(
  {
    storeId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    batchId: { type: Schema.Types.ObjectId, ref: 'Batch', required: true, index: true },
    type: {
      type: String,
      required: true,
      enum: ['sale', 'waste', 'adjustment', 'return', 'inbound'],
    },
    qty: { type: Number, required: true },
    enteredQty: { type: Number },
    enteredUnit: { type: String, enum: ['base', 'pack'] },
    conversionFactor: { type: Number, min: 1 },
    note: { type: String, trim: true },
    reason: { type: String, trim: true },
    // Snapshots وقت الحركة — السجل يفضل مفهوم بعد حذف المنتج/الدفعة (soft delete).
    productId: { type: Schema.Types.ObjectId, ref: 'Product' },
    productName: { type: String, trim: true },
    batchCode: { type: String, trim: true },
    unit: { type: String, trim: true },
    value: { type: Number },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: 'movements' },
);

export const SettingsSchema = new Schema(
  {
    // key = storeId (إعدادات لكل محل)
    key: { type: String, required: true, unique: true, index: true },
    alertDays: { type: [Number], default: [7, 3, 1] },
    channels: {
      telegram: { type: Boolean, default: false },
      email: { type: Boolean, default: true },
      whatsapp: { type: Boolean, default: false },
      push: { type: Boolean, default: true },
    },
    telegramChatId: { type: String, trim: true },
  },
  { timestamps: true, collection: 'settings' },
);

export const EmailOutboxSchema = new Schema(
  {
    storeId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // سجل إرسال موحّد: إيميل وتيليجرام. القديم من غير channel يتعامل إيميل.
    channel: { type: String, enum: ['email', 'telegram', 'push'], default: 'email' },
    to: { type: String, required: true, trim: true },
    subject: { type: String, required: true },
    body: { type: String, required: true },
    alertCount: { type: Number, required: true },
    status: {
      type: String,
      required: true,
      enum: ['queued_no_provider', 'sent', 'failed'],
      default: 'queued_no_provider',
    },
    dedupeKey: { type: String, required: true, index: true },
    error: { type: String },
    sentAt: { type: Date },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: 'email_outbox' },
);

export const ImageSchema = new Schema(
  {
    storeId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    contentType: { type: String, required: true, enum: ['image/jpeg', 'image/png', 'image/webp'] },
    dataBase64: { type: String, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: 'images' },
);

export const PushSubscriptionSchema = new Schema(
  {
    storeId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    endpoint: { type: String, required: true, trim: true },
    keys: {
      p256dh: { type: String, required: true },
      auth: { type: String, required: true },
    },
    userAgent: { type: String, trim: true },
  },
  { timestamps: true, collection: 'push_subscriptions' },
);
PushSubscriptionSchema.index({ storeId: 1, endpoint: 1 }, { unique: true });
