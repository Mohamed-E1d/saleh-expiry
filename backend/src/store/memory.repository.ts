import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { buildSeed, TEST_STORE_ID } from './seed';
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

/**
 * وضع memory: تخزين مؤقت في الذاكرة لما MONGODB_URI مش موجود.
 * بيبدأ فاضي تمامًا (مفيش حساب عرض) — بيانات الاختبار بتتزرع في بيئة التيست بس.
 * البيانات بتتصفّر مع كل إعادة تشغيل / cold start.
 */
@Injectable()
export class MemoryRepository implements StoreRepository {
  readonly storage = 'memory' as const;
  private users: User[];
  private products: Product[];
  private batches: Batch[];
  private movements: Movement[];
  private settingsByStore = new Map<string, Settings>();
  private emailOutbox: EmailOutboxEntry[] = [];
  private images: StoredImage[] = [];
  private pushSubscriptions: PushSubscriptionRecord[] = [];

  constructor(seedFixture = process.env.NODE_ENV === 'test' || process.env.VITEST === 'true') {
    if (seedFixture) {
      const seed = buildSeed();
      this.users = seed.users;
      this.products = seed.products;
      this.batches = seed.batches;
      this.movements = seed.movements;
      this.settingsByStore.set(TEST_STORE_ID, seed.settings);
    } else {
      this.users = [];
      this.products = [];
      this.batches = [];
      this.movements = [];
    }
  }

  async getUserByEmail(email: string) {
    return this.users.find((u) => u.email === email.toLowerCase()) ?? null;
  }
  async getUserById(id: string) {
    return this.users.find((u) => u.id === id) ?? null;
  }
  async getUserByPasswordResetTokenHash(tokenHash: string) {
    return this.users.find((u) => u.passwordResetTokenHash === tokenHash) ?? null;
  }
  async listUsers() {
    return [...this.users];
  }
  async createUser(data: NewUser) {
    const now = new Date().toISOString();
    const user: User = { ...data, id: randomUUID(), createdAt: now, updatedAt: now };
    this.users.push(user);
    return user;
  }
  async updateUser(id: string, patch: Partial<NewUser>) {
    const user = await this.getUserById(id);
    if (!user) return null;
    Object.assign(user, patch, { updatedAt: new Date().toISOString() });
    return user;
  }

  async deleteUserCascade(id: string) {
    const before = this.users.length;
    this.users = this.users.filter((u) => u.id !== id);
    this.products = this.products.filter((x) => x.storeId !== id);
    this.batches = this.batches.filter((x) => x.storeId !== id);
    this.movements = this.movements.filter((x) => x.storeId !== id);
    this.emailOutbox = this.emailOutbox.filter((x) => x.storeId !== id);
    this.images = this.images.filter((x) => x.storeId !== id);
    this.pushSubscriptions = this.pushSubscriptions.filter((x) => x.storeId !== id);
    this.settingsByStore.delete(id);
    return this.users.length < before;
  }

  async listProducts(storeId: string) {
    return this.products.filter((p) => p.storeId === storeId && !p.deletedAt);
  }
  async getProduct(storeId: string, id: string) {
    return this.products.find((p) => p.storeId === storeId && p.id === id && !p.deletedAt) ?? null;
  }
  async createProduct(data: NewProduct) {
    const now = new Date().toISOString();
    const product: Product = { ...data, id: randomUUID(), createdAt: now, updatedAt: now };
    this.products.push(product);
    return product;
  }
  async updateProduct(storeId: string, id: string, patch: Partial<NewProduct>) {
    const product = await this.getProduct(storeId, id);
    if (!product) return null;
    Object.assign(product, patch, { updatedAt: new Date().toISOString() });
    return product;
  }
  async deleteProduct(storeId: string, id: string) {
    const product = await this.getProduct(storeId, id);
    if (!product) return false;
    product.deletedAt = new Date().toISOString();
    product.updatedAt = product.deletedAt;
    return true;
  }

  async listBatches(storeId: string) {
    return this.batches.filter((b) => b.storeId === storeId && !b.deletedAt);
  }
  async getBatch(storeId: string, id: string) {
    return this.batches.find((b) => b.storeId === storeId && b.id === id && !b.deletedAt) ?? null;
  }
  async createBatch(data: NewBatch) {
    const now = new Date().toISOString();
    const batch: Batch = { ...data, id: randomUUID(), createdAt: now, updatedAt: now };
    this.batches.push(batch);
    return batch;
  }
  async updateBatch(storeId: string, id: string, patch: Partial<NewBatch>) {
    const batch = await this.getBatch(storeId, id);
    if (!batch) return null;
    Object.assign(batch, patch, { updatedAt: new Date().toISOString() });
    return batch;
  }
  async deleteBatch(storeId: string, id: string) {
    const batch = await this.getBatch(storeId, id);
    if (!batch) return false;
    batch.deletedAt = new Date().toISOString();
    batch.updatedAt = batch.deletedAt;
    return true;
  }
  async deleteBatchesByProduct(storeId: string, productId: string) {
    const now = new Date().toISOString();
    for (const batch of this.batches) {
      if (batch.storeId === storeId && batch.productId === productId && !batch.deletedAt) {
        batch.deletedAt = now;
        batch.updatedAt = now;
      }
    }
    // الحركات لا تُحذف أبدًا — تفضل في السجل والتقارير.
  }

  async listMovements(storeId: string) {
    return this.movements.filter((m) => m.storeId === storeId);
  }
  async createMovement(data: NewMovement) {
    const movement: Movement = { ...data, id: randomUUID(), createdAt: new Date().toISOString() };
    this.movements.push(movement);
    return movement;
  }

  async getSettings(storeId: string) {
    const settings = this.settingsByStore.get(storeId) ?? DEFAULT_SETTINGS;
    return JSON.parse(JSON.stringify(settings)) as Settings;
  }
  async saveSettings(storeId: string, settings: Settings) {
    this.settingsByStore.set(storeId, JSON.parse(JSON.stringify(settings)) as Settings);
    return this.getSettings(storeId);
  }

  async listEmailOutbox(storeId: string) {
    return this.emailOutbox
      .filter((e) => e.storeId === storeId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  async findEmailOutboxByDedupe(storeId: string, dedupeKey: string) {
    return (
      this.emailOutbox.find((e) => e.storeId === storeId && e.dedupeKey === dedupeKey) ?? null
    );
  }
  async createEmailOutbox(data: NewEmailOutboxEntry) {
    const entry: EmailOutboxEntry = {
      ...data,
      id: randomUUID(),
      createdAt: new Date().toISOString(),
    };
    this.emailOutbox.push(entry);
    return entry;
  }
  async updateEmailOutbox(
    id: string,
    patch: Partial<Pick<EmailOutboxEntry, 'status' | 'error' | 'sentAt' | 'to'>>,
  ) {
    const entry = this.emailOutbox.find((e) => e.id === id);
    if (!entry) return null;
    Object.assign(entry, patch);
    return entry;
  }

  async createImage(data: NewStoredImage) {
    const image: StoredImage = { ...data, id: randomUUID(), createdAt: new Date().toISOString() };
    this.images.push(image);
    return image;
  }
  async getImage(storeId: string, id: string) {
    return this.images.find((i) => i.storeId === storeId && i.id === id) ?? null;
  }

  async listPushSubscriptions(storeId: string) {
    return this.pushSubscriptions.filter((s) => s.storeId === storeId);
  }
  async upsertPushSubscription(data: NewPushSubscription) {
    const now = new Date().toISOString();
    const existing = this.pushSubscriptions.find(
      (s) => s.storeId === data.storeId && s.endpoint === data.endpoint,
    );
    if (existing) {
      Object.assign(existing, data, { updatedAt: now });
      return existing;
    }
    const sub: PushSubscriptionRecord = { ...data, id: randomUUID(), createdAt: now, updatedAt: now };
    this.pushSubscriptions.push(sub);
    return sub;
  }
  async deletePushSubscription(storeId: string, endpoint: string) {
    const before = this.pushSubscriptions.length;
    this.pushSubscriptions = this.pushSubscriptions.filter(
      (s) => !(s.storeId === storeId && s.endpoint === endpoint),
    );
    return this.pushSubscriptions.length < before;
  }
}
