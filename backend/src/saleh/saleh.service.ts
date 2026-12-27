import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'crypto';
import webpush from 'web-push';
import {
  addDays,
  atRiskValue,
  batchStatus,
  BatchStatus,
  daysLeft,
  discountSuggestion,
  normalizeArabic,
  round2,
  todayInCairo,
} from '../domain/expiry';
import {
  ALLOWED_ALERT_DAYS,
  AuthUser,
  Batch,
  DeliveryChannel,
  EmailOutboxEntry,
  Movement,
  MovementType,
  Product,
  Settings,
  STORE,
  StoreRepository,
  toAuthUser,
} from '../store/types';
import {
  CreateBatchDto,
  CreateMovementDto,
  CreateProductDto,
  OfferDto,
  PushSubscribeDto,
  PushUnsubscribeDto,
  SellProductDto,
  UpdateBatchDto,
  UpdateProductDto,
  UpdateSettingsDto,
  UploadImageDto,
} from './dto';

export interface BatchView {
  id: string;
  productId: string;
  productName: string;
  category: string;
  unit: string;
  packUnit: string | null;
  unitsPerPack: number | null;
  barcode: string | null;
  packBarcode: string | null;
  imageUrl: string | null;
  batchCode: string | null;
  qty: number;
  initialQty: number;
  enteredQty: number | null;
  enteredUnit: 'base' | 'pack' | null;
  unitsPerPackSnapshot: number | null;
  expiryDate: string;
  productionDate?: string;
  receivedDate?: string;
  supplierName?: string;
  courierName?: string;
  purchasePrice: number;
  salePrice: number;
  location: string;
  status: BatchStatus;
  daysLeft: number;
  atRiskValue: number;
  discountSuggestion: number;
  offerDiscount: number | null;
  alertsMuted: boolean;
}

export interface AlertItem {
  id: string;
  batchId: string;
  productName: string;
  batchCode: string | null;
  level: 'expired' | 'urgent' | 'soon';
  daysLeft: number;
  qty: number;
  unit: string;
  expiryDate: string;
  message: string;
  alertsMuted: false;
}

export interface SettingsView {
  alertDays: number[];
  channels: Settings['channels'];
  telegramChatId: string | null;
  emailConfigured: boolean;
  telegramConfigured: boolean;
  telegramBotUsername: string | null;
  telegramConnectUrl: string | null;
  /** تنبيهات التطبيق (Web Push): هل مفاتيح VAPID مضبوطة، والمفتاح العام للاشتراك، وعدد الأجهزة المشتركة. */
  pushConfigured: boolean;
  vapidPublicKey: string | null;
  pushDevices: number;
}

export interface MovementView {
  id: string;
  storeId: string;
  batchId: string;
  productId: string | null;
  productName: string;
  batchCode: string;
  unit: string;
  type: MovementType;
  qty: number;
  enteredQty?: number;
  enteredUnit?: 'base' | 'pack';
  conversionFactor?: number;
  value: number;
  note?: string;
  reason?: string;
  createdAt: string;
}

export interface MovementFilters {
  type?: string;
  q?: string;
  from?: string;
  to?: string;
}

const MOVEMENT_TYPE_LABELS: Record<MovementType, string> = {
  sale: 'بيع',
  waste: 'هالك',
  adjustment: 'تسوية',
  return: 'مرتجع للمورد',
  inbound: 'وارد',
};

export function daysPhrase(n: number): string {
  if (n === 1) return 'يوم واحد';
  if (n === 2) return 'يومين';
  if (n >= 3 && n <= 10) return `${n} أيام`;
  return `${n} يوم`;
}
export function friendlyDeliveryError(error?: string, channel?: string): string | undefined {
  if (!error) return undefined;
  if (/only send testing emails|testing emails to your own|verify a domain|domain.*verif/i.test(error))
    return 'خدمة الإيميل لسه في وضع التجربة، محتاج دومين متحقق عشان الإيميلات توصل لأي محل';
  if (channel === 'email' && /resend|403/i.test(error))
    return 'خدمة الإيميل رفضت الإرسال — غالبًا لسه في وضع التجربة ومحتاج دومين متحقق';
  if (/^[\x00-\x7F\s{}[\]":,._-]+$/.test(error)) return 'فشل الإرسال — راجع إعدادات القناة وحاول تاني';
  return error;
}
const MAX_IMAGE_BYTES = Math.floor(1.5 * 1024 * 1024);

const emailConfigured = () => Boolean(process.env.RESEND_API_KEY?.trim());
const telegramToken = () => process.env.TELEGRAM_BOT_TOKEN?.trim() || null;
const telegramBotUsername = () =>
  process.env.TELEGRAM_BOT_USERNAME?.trim().replace(/^@/, '') || null;
const vapidPublicKey = () => process.env.VAPID_PUBLIC_KEY?.trim() || null;
const vapidPrivateKey = () => process.env.VAPID_PRIVATE_KEY?.trim() || null;
const pushConfigured = () => Boolean(vapidPublicKey() && vapidPrivateKey());

@Injectable()
export class SalehService {
  constructor(@Inject(STORE) private readonly store: StoreRepository) {}

  health() {
    return { ok: true, service: 'saleh-api', storage: this.store.storage };
  }

  private cleanDate(value?: string): string | undefined {
    // بيانات قديمة اتكتبت 1970-01-01 مكان «مفيش تاريخ» — بتتعامل كأنها مش موجودة.
    return value && value.slice(0, 10) > '1970-01-01' ? value : undefined;
  }

  private toBatchView(batch: Batch, product: Product | undefined, today: string): BatchView {
    const days = daysLeft(batch.expiryDate, today);
    return {
      id: batch.id,
      productId: batch.productId,
      productName: product?.name ?? 'منتج محذوف',
      category: product?.category ?? 'غير مصنف',
      unit: product?.unit ?? '',
      packUnit: product?.packUnit ?? null,
      unitsPerPack: batch.unitsPerPackSnapshot ?? product?.unitsPerPack ?? null,
      barcode: product?.barcode ?? null,
      packBarcode: product?.packBarcode ?? null,
      imageUrl: product?.imageUrl ?? null,
      batchCode: batch.batchCode ?? null,
      qty: batch.qty,
      initialQty: batch.initialQty,
      enteredQty: batch.enteredQty ?? null,
      enteredUnit: batch.enteredUnit ?? null,
      unitsPerPackSnapshot: batch.unitsPerPackSnapshot ?? null,
      expiryDate: batch.expiryDate,
      productionDate: this.cleanDate(batch.productionDate),
      receivedDate: this.cleanDate(batch.receivedDate),
      supplierName: batch.supplierName,
      courierName: batch.courierName,
      purchasePrice: batch.purchasePrice,
      salePrice: batch.salePrice,
      location: batch.location,
      status: batch.qty > 0 ? batchStatus(days) : 'ok',
      daysLeft: days,
      atRiskValue: atRiskValue(batch.qty, batch.purchasePrice, days),
      discountSuggestion: batch.qty > 0 ? discountSuggestion(days) : 0,
      offerDiscount: batch.offerDiscount,
      alertsMuted: Boolean(batch.alertsMuted),
    };
  }

  private async batchViews(storeId: string): Promise<BatchView[]> {
    const [products, batches] = await Promise.all([
      this.store.listProducts(storeId),
      this.store.listBatches(storeId),
    ]);
    // تنضيف فعلي للتواريخ القديمة 1970 في الداتا نفسها، مش إخفاء في العرض بس.
    await Promise.all(
      batches
        .filter(
          (b) =>
            (b.productionDate && !this.cleanDate(b.productionDate)) ||
            (b.receivedDate && !this.cleanDate(b.receivedDate)),
        )
        .map(async (b) => {
          const patch: Partial<Batch> = {};
          if (b.productionDate && !this.cleanDate(b.productionDate)) patch.productionDate = undefined;
          if (b.receivedDate && !this.cleanDate(b.receivedDate)) patch.receivedDate = undefined;
          await this.store.updateBatch(storeId, b.id, patch).catch(() => null);
          Object.assign(b, patch);
        }),
    );
    const byId = new Map(products.map((p) => [p.id, p]));
    const today = todayInCairo();
    return batches
      .map((b) => this.toBatchView(b, byId.get(b.productId), today))
      .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
  }

  // ---------- الداشبورد (أرقام متسقة مع صفحة التنبيهات) ----------

  async dashboard(storeId: string) {
    const [products, views, settings, allMovements] = await Promise.all([
      this.store.listProducts(storeId),
      this.batchViews(storeId),
      this.store.getSettings(storeId),
      this.movementViews(storeId),
    ]);
    const today = todayInCairo();
    const monthPrefix = today.slice(0, 7);
    const monthMovements = allMovements.filter((m) => m.createdAt.slice(0, 7) === monthPrefix);
    const chart14 = Array.from({ length: 14 }, (_, i) => {
      const date = addDays(today, i);
      return { date, count: views.filter((v) => v.qty > 0 && v.expiryDate.slice(0, 10) === date).length };
    });
    const alerts = this.computeAlertsFrom(views, settings);
    const threshold = settings.alertDays.length ? Math.max(...settings.alertDays) : null;
    return {
      kpis: {
        products: products.length,
        batches: views.length,
        expiring7: views.filter((v) => v.qty > 0 && v.daysLeft >= 0 && v.daysLeft <= 7).length,
        expired: views.filter((v) => v.qty > 0 && v.status === 'expired').length,
        atRiskValue: round2(views.reduce((sum, v) => sum + v.atRiskValue, 0)),
        // نفس حساب صفحة التنبيهات بالظبط (كتم ومراحل وكمية).
        alerts: alerts.length,
        expiringSoon:
          threshold === null
            ? 0
            : views.filter(
                (v) => v.qty > 0 && v.daysLeft >= 0 && v.daysLeft <= threshold,
              ).length,
        alertThreshold: threshold,
      },
      chart14,
      // نفس دفعات التنبيهات مرتّبة بالأولوية (منتهي الأول ثم الأقرب انتهاءً) لحد 10.
      money: { month: monthPrefix, ...this.moneySummary(monthMovements, views.reduce((sum, v) => sum + v.atRiskValue, 0)) },
      // الكتم بيخفي التنبيه بس، مش الدفعة من نظرة الصبح في الداشبورد.
      urgent: views
        .filter((v) => v.qty > 0 && (v.daysLeft < 0 || (threshold !== null && v.daysLeft <= threshold)))
        .sort((a, b) => a.daysLeft - b.daysLeft || a.expiryDate.localeCompare(b.expiryDate))
        .slice(0, 10),
    };
  }

  // ---------- المنتجات ----------

  async listProducts(storeId: string, q?: string, category?: string) {
    const [products, batches] = await Promise.all([
      this.store.listProducts(storeId),
      this.store.listBatches(storeId),
    ]);
    const today = todayInCairo();
    return products
      .filter((p) => !category || normalizeArabic(p.category) === normalizeArabic(category))
      .filter(
        (p) =>
          !q ||
          normalizeArabic(p.name).includes(normalizeArabic(q)) ||
          normalizeArabic(p.category).includes(normalizeArabic(q)) ||
          (p.barcode ?? '').includes(q.trim()) || (p.packBarcode ?? '').includes(q.trim()),
      )
      .map((p) => {
        const own = batches.filter((b) => b.productId === p.id);
        const expiries = own.map((b) => b.expiryDate).sort();
        const nearestExpiry = expiries[0] ?? null;
        return {
          id: p.id,
          name: p.name,
          category: p.category,
          unit: p.unit,
          packUnit: p.packUnit,
          unitsPerPack: p.unitsPerPack,
          barcode: p.barcode,
          packBarcode: p.packBarcode,
          imageUrl: p.imageUrl,
          batchCount: own.length,
          hasBatches: own.length > 0,
          totalQty: own.reduce((sum, b) => sum + b.qty, 0),
          nearestExpiry,
          nearestDaysLeft: nearestExpiry ? daysLeft(nearestExpiry, today) : null,
        };
      });
  }

  private async assertProductNameAvailable(storeId: string, name: string, excludeId?: string) {
    const products = await this.store.listProducts(storeId);
    const duplicate = products.find(
      (p) => p.id !== excludeId && normalizeArabic(p.name) === normalizeArabic(name),
    );
    if (duplicate) {
      throw new ConflictException(
        `فيه منتج بنفس الاسم «${duplicate.name}» موجود بالفعل — ضيف دفعة جديدة للمنتج الموجود بدل ما تعمل منتج مكرر`,
      );
    }
  }

  private async assertBarcodeAvailable(storeId: string, barcode: string, excludeId?: string) {
    const products = await this.store.listProducts(storeId);
    const duplicate = products.find(
      (p) =>
        p.id !== excludeId &&
        ((p.barcode && p.barcode.trim() === barcode.trim()) ||
          (p.packBarcode && p.packBarcode.trim() === barcode.trim())),
    );
    if (duplicate) {
      throw new ConflictException(
        `الباركود ده مستخدم بالفعل في منتج «${duplicate.name}» — الباركود لازم يكون فريد داخل المحل`,
      );
    }
  }

  async createProduct(storeId: string, dto: CreateProductDto) {
    await this.assertProductNameAvailable(storeId, dto.name);
    const barcode = dto.barcode?.trim() || undefined;
    const packBarcode = dto.packBarcode?.trim() || undefined;
    if (barcode && packBarcode && barcode === packBarcode)
      throw new ConflictException('باركود العبوة وباركود الكرتونة لازم يكونوا مختلفين');
    if (barcode) await this.assertBarcodeAvailable(storeId, barcode);
    if (packBarcode) await this.assertBarcodeAvailable(storeId, packBarcode);
    const created = await this.store.createProduct({
      storeId,
      name: dto.name.trim(),
      category: dto.category.trim(),
      unit: dto.unit.trim(),
      barcode,
      packUnit: dto.unitsPerPack ? dto.packUnit?.trim() || 'كرتونة' : dto.packUnit?.trim() || undefined,
      unitsPerPack: dto.unitsPerPack,
      packBarcode,
      imageUrl: dto.imageUrl?.trim() || undefined,
    });
    return (await this.listProducts(storeId)).find((p) => p.id === created.id);
  }

  async updateProduct(storeId: string, id: string, dto: UpdateProductDto) {
    const existing = await this.store.getProduct(storeId, id);
    if (!existing) throw new NotFoundException('المنتج غير موجود');
    if (dto.name !== undefined) await this.assertProductNameAvailable(storeId, dto.name, id);
    const barcode = dto.barcode == null ? undefined : dto.barcode.trim() || undefined;
    const packBarcode = dto.packBarcode == null ? undefined : dto.packBarcode.trim() || undefined;
    const finalBarcode = dto.barcode !== undefined ? barcode : existing.barcode;
    const finalPackBarcode = dto.packBarcode !== undefined ? packBarcode : existing.packBarcode;
    if (finalBarcode && finalPackBarcode && finalBarcode === finalPackBarcode)
      throw new ConflictException('باركود العبوة وباركود الكرتونة لازم يكونوا مختلفين');
    if (barcode) await this.assertBarcodeAvailable(storeId, barcode, id);
    if (packBarcode) await this.assertBarcodeAvailable(storeId, packBarcode, id);
    const patch: Partial<Product> = {};
    if (dto.name !== undefined) patch.name = dto.name.trim();
    if (dto.category !== undefined) patch.category = dto.category.trim();
    if (dto.unit !== undefined) patch.unit = dto.unit.trim();
    if (dto.barcode !== undefined) patch.barcode = barcode;
    if (dto.packUnit !== undefined) patch.packUnit = dto.packUnit?.trim() || undefined;
    if (dto.unitsPerPack !== undefined) patch.unitsPerPack = dto.unitsPerPack ?? undefined;
    if (dto.packBarcode !== undefined) patch.packBarcode = packBarcode;
    if (dto.imageUrl !== undefined) patch.imageUrl = dto.imageUrl?.trim() || undefined;
    await this.store.updateProduct(storeId, id, patch);
    return (await this.listProducts(storeId)).find((p) => p.id === id);
  }

  async deleteProduct(storeId: string, id: string) {
    const product = await this.store.getProduct(storeId, id);
    if (!product) throw new NotFoundException('المنتج غير موجود');
    // حذف ناعم للمنتج ودفعاته — الحركات تفضل في السجل والتقارير ما تتغيرش.
    await this.store.deleteBatchesByProduct(storeId, id);
    await this.store.deleteProduct(storeId, id);
    return { ok: true, message: 'تم حذف المنتج ودفعاته' };
  }

  // ---------- الدفعات ----------

  async listBatches(storeId: string, status = 'all', q?: string) {
    const views = await this.batchViews(storeId);
    return views
      .filter((v) => status === 'all' || v.status === status)
      .filter(
        (v) =>
          !q ||
          normalizeArabic(v.productName).includes(normalizeArabic(q)) ||
          normalizeArabic(v.batchCode ?? '').includes(normalizeArabic(q)) ||
          normalizeArabic(v.supplierName ?? '').includes(normalizeArabic(q)) ||
          normalizeArabic(v.courierName ?? '').includes(normalizeArabic(q)) ||
          normalizeArabic(v.category).includes(normalizeArabic(q)) ||
          normalizeArabic(v.location).includes(normalizeArabic(q)) ||
          (v.barcode ?? '').includes(q.trim()) || (v.packBarcode ?? '').includes(q.trim()),
      );
  }

  private async assertBatchCodeAvailable(
    storeId: string,
    productId: string,
    batchCode: string,
    excludeBatchId?: string,
  ) {
    const batches = await this.store.listBatches(storeId);
    const duplicate = batches.find(
      (b) =>
        b.productId === productId &&
        b.id !== excludeBatchId &&
        (b.batchCode ?? '').trim().toLowerCase() === batchCode.trim().toLowerCase(),
    );
    if (duplicate) {
      throw new ConflictException(
        `كود الدفعة «${batchCode.trim()}» مستخدم بالفعل في دفعة تانية لنفس المنتج — اختار كود مختلف`,
      );
    }
  }

  /** Snapshot الحقول اللي بتتخزن مع كل حركة عشان السجل يفضل مفهوم بعد أي حذف. */
  private movementSnapshot(batch: Batch, product: Product | undefined) {
    return {
      productId: batch.productId,
      productName: product?.name ?? 'منتج محذوف',
      batchCode: batch.batchCode,
      unit: product?.unit ?? '',
    };
  }

  /** قيمة الحركة وقت حدوثها: البيع بسعر البيع، والباقي بسعر الشراء. */
  private movementValue(type: MovementType, qty: number, batch: Batch): number {
    return round2(qty * (type === 'sale' ? batch.salePrice : batch.purchasePrice));
  }

  /** معامل التحويل للوحدة الأساسية — الكرتونة من غير معامل معروف خطأ واضح مش تخمين. */
  private conversionFactor(product: Product | undefined, qtyUnit?: 'base' | 'pack', override?: number): number {
    if (qtyUnit !== 'pack') return 1;
    const factor = override ?? product?.unitsPerPack;
    if (!factor || factor < 1)
      throw new BadRequestException('حدد الكرتونة فيها كام عبوة الأول عشان نحسب الكمية صح');
    return factor;
  }

  private async recordMovement(
    storeId: string,
    batch: Batch,
    product: Product | undefined,
    type: MovementType,
    qty: number,
    extra: { note?: string; reason?: string; enteredQty?: number; enteredUnit?: 'base' | 'pack'; conversionFactor?: number } = {},
  ): Promise<Movement> {
    return this.store.createMovement({
      storeId,
      batchId: batch.id,
      type,
      qty,
      note: extra.note,
      reason: extra.reason,
      enteredQty: extra.enteredQty,
      enteredUnit: extra.enteredUnit,
      conversionFactor: extra.conversionFactor,
      ...this.movementSnapshot(batch, product),
      value: this.movementValue(type, qty, batch),
    });
  }

  async createBatch(storeId: string, dto: CreateBatchDto) {
    const product = await this.store.getProduct(storeId, dto.productId);
    if (!product) throw new BadRequestException('المنتج المختار غير موجود');
    if (dto.productionDate && dto.productionDate.slice(0, 10) > dto.expiryDate.slice(0, 10)) {
      throw new BadRequestException('تاريخ الإنتاج لا يمكن أن يكون بعد تاريخ الانتهاء');
    }
    const batchCode = dto.batchCode?.trim() || undefined;
    if (batchCode) await this.assertBatchCodeAvailable(storeId, dto.productId, batchCode);
    if (dto.receivedDate && dto.receivedDate.slice(0, 10) > dto.expiryDate.slice(0, 10)) {
      throw new BadRequestException('تاريخ نزول الدفعة لا يمكن أن يكون بعد تاريخ الانتهاء');
    }
    const qtyFactor = this.conversionFactor(product, dto.qtyUnit, dto.unitsPerPack);
    const priceFactor = this.conversionFactor(product, dto.priceUnit, dto.unitsPerPack);
    const qtyBase = round2(dto.qty * qtyFactor);
    const batch = await this.store.createBatch({
      storeId,
      productId: dto.productId,
      batchCode,
      qty: qtyBase,
      initialQty: qtyBase,
      enteredQty: dto.qty,
      enteredUnit: dto.qtyUnit ?? 'base',
      unitsPerPackSnapshot: dto.unitsPerPack ?? product.unitsPerPack,
      expiryDate: new Date(dto.expiryDate).toISOString(),
      productionDate: dto.productionDate ? new Date(dto.productionDate).toISOString() : undefined,
      receivedDate: dto.receivedDate ? new Date(dto.receivedDate).toISOString() : undefined,
      supplierName: dto.supplierName?.trim() || undefined,
      courierName: dto.courierName?.trim() || undefined,
      // الأسعار بتتخزن للوحدة الأساسية دايمًا عشان الخسارة تتحسب صح.
      purchasePrice: round2(dto.purchasePrice / priceFactor),
      salePrice: round2(dto.salePrice / priceFactor),
      location: dto.location.trim(),
      offerDiscount: null,
      alertsMuted: false,
    });
    // إدخال دفعة = حركة وارد بكمية الدفعة.
    await this.recordMovement(storeId, batch, product, 'inbound', batch.qty, {
      note: 'إدخال دفعة جديدة',
      enteredQty: dto.qty,
      enteredUnit: dto.qtyUnit ?? 'base',
      conversionFactor: qtyFactor,
    });
    return this.toBatchView(batch, product, todayInCairo());
  }

  async updateBatch(storeId: string, id: string, dto: UpdateBatchDto) {
    const existing = await this.store.getBatch(storeId, id);
    if (!existing) throw new NotFoundException('الدفعة غير موجودة');
    if (dto.batchCode?.trim()) {
      await this.assertBatchCodeAvailable(storeId, existing.productId, dto.batchCode, id);
    }
    const patch: Partial<Batch> = {};
    if (dto.batchCode !== undefined) patch.batchCode = dto.batchCode?.trim() || undefined;
    if (dto.qty !== undefined) patch.qty = dto.qty;
    if (dto.expiryDate !== undefined) patch.expiryDate = new Date(dto.expiryDate).toISOString();
    if (dto.productionDate !== undefined) {
      patch.productionDate = dto.productionDate
        ? new Date(dto.productionDate).toISOString()
        : undefined;
    }
    if (dto.receivedDate !== undefined) {
      patch.receivedDate = dto.receivedDate
        ? new Date(dto.receivedDate).toISOString()
        : undefined;
    }
    if (dto.supplierName !== undefined) patch.supplierName = dto.supplierName?.trim() || undefined;
    if (dto.courierName !== undefined) patch.courierName = dto.courierName?.trim() || undefined;
    if (dto.purchasePrice !== undefined) patch.purchasePrice = dto.purchasePrice;
    if (dto.salePrice !== undefined) patch.salePrice = dto.salePrice;
    if (dto.location !== undefined) patch.location = dto.location.trim();

    const expiry = patch.expiryDate ?? existing.expiryDate;
    const production = patch.productionDate ?? existing.productionDate;
    if (production && production.slice(0, 10) > expiry.slice(0, 10)) {
      throw new BadRequestException('تاريخ الإنتاج لا يمكن أن يكون بعد تاريخ الانتهاء');
    }
    const received = 'receivedDate' in patch ? patch.receivedDate : existing.receivedDate;
    if (received && received.slice(0, 10) > expiry.slice(0, 10)) {
      throw new BadRequestException('تاريخ نزول الدفعة لا يمكن أن يكون بعد تاريخ الانتهاء');
    }
    // القيم القديمة بتتاخد قبل التحديث (ريبو الذاكرة بيرجع نفس المرجع وبيتعدل في مكانه).
    const oldQty = existing.qty;
    const oldExpiryDate = existing.expiryDate;
    const updated = await this.store.updateBatch(storeId, id, {
      ...patch,
      initialQty:
        patch.qty !== undefined ? Math.max(existing.initialQty, patch.qty) : existing.initialQty,
    });
    const product = (await this.store.getProduct(storeId, existing.productId)) ?? undefined;

    // تعديل الكمية يدويًا بيتسجل تسوية بالفرق، وتعديل تاريخ الانتهاء بيتسجل تسوية صفرية بملحوظة.
    if (patch.qty !== undefined && patch.qty !== oldQty) {
      await this.recordMovement(storeId, updated!, product, 'adjustment', patch.qty - oldQty, {
        note: 'تعديل يدوي',
      });
    }
    if (patch.expiryDate !== undefined && patch.expiryDate.slice(0, 10) !== oldExpiryDate.slice(0, 10)) {
      await this.recordMovement(storeId, updated!, product, 'adjustment', 0, {
        note: `تعديل تاريخ الانتهاء من ${oldExpiryDate.slice(0, 10)} إلى ${patch.expiryDate.slice(0, 10)}`,
      });
    }
    return this.toBatchView(updated!, product, todayInCairo());
  }

  async deleteBatch(storeId: string, id: string) {
    const batch = await this.store.getBatch(storeId, id);
    if (!batch) throw new NotFoundException('الدفعة غير موجودة');
    // حذف ناعم — الحركات تفضل في السجل والتقارير ما تتغيرش.
    await this.store.deleteBatch(storeId, id);
    return { ok: true, message: 'تم حذف الدفعة' };
  }

  /** كتم/فك كتم تنبيهات دفعة واحدة. */
  async setBatchAlertsMuted(storeId: string, id: string, muted: boolean) {
    const batch = await this.store.getBatch(storeId, id);
    if (!batch) throw new NotFoundException('الدفعة غير موجودة');
    const updated = await this.store.updateBatch(storeId, id, { alertsMuted: muted });
    const product = (await this.store.getProduct(storeId, batch.productId)) ?? undefined;
    return this.toBatchView(updated!, product, todayInCairo());
  }

  // ---------- الحركات ----------

  /**
   * حركة مخزون:
   * - sale / waste / return: qty موجبة تُخصم من الكمية، وممنوع تتجاوز المتاح (كمية سالبة).
   * - البيع ممنوع من دفعة منتهية الصلاحية (الهالك والمرتجع مسموحين للمنتهية).
   * - adjustment: qty فرق بإشارة (+ زيادة / - نقص)، والنتيجة لا يمكن أن تكون سالبة.
   */
  async createMovement(storeId: string, batchId: string, dto: CreateMovementDto) {
    const batch = await this.store.getBatch(storeId, batchId);
    if (!batch) throw new NotFoundException('الدفعة غير موجودة');
    const days = daysLeft(batch.expiryDate);
    const productForUnit = (await this.store.getProduct(storeId, batch.productId)) ?? undefined;
    const factor = this.conversionFactor(productForUnit, dto.qtyUnit, batch.unitsPerPackSnapshot);
    const qtyBase = round2(dto.qty * factor);

    if (dto.qty === 0) throw new BadRequestException('الكمية لا يمكن أن تكون صفرًا');

    let newQty: number;
    if (dto.type === 'adjustment') {
      newQty = batch.qty + qtyBase;
      if (newQty < 0) {
        throw new BadRequestException(
          `التسوية دي هتخلي الكمية سالبة — المتاح حاليًا ${batch.qty} فقط`,
        );
      }
    } else {
      if (dto.qty < 0) throw new BadRequestException('الكمية لا يمكن أن تكون سالبة');
      if (dto.type === 'sale' && days < 0) {
        throw new BadRequestException('لا يمكن البيع من دفعة منتهية الصلاحية');
      }
      if (qtyBase > batch.qty) {
        throw new BadRequestException(
          `الكمية المطلوبة أكبر من المتاح — المتاح حاليًا ${batch.qty} فقط`,
        );
      }
      newQty = batch.qty - qtyBase;
    }

    const product = (await this.store.getProduct(storeId, batch.productId)) ?? undefined;
    const movement = await this.recordMovement(storeId, batch, product, dto.type, qtyBase, {
      note: dto.note?.trim() || undefined,
      reason: dto.reason?.trim() || undefined,
      enteredQty: dto.qty,
      enteredUnit: dto.qtyUnit ?? 'base',
      conversionFactor: factor,
    });
    const updated = await this.store.updateBatch(storeId, batchId, { qty: newQty });
    return {
      movement,
      batch: this.toBatchView(updated!, product, todayInCairo()),
    };
  }

  /** بيع منتج بخصم FEFO: أقرب الدفعات انتهاءً الأول، والمنتهية ما تتخصمش أبدًا. */
  async sellProduct(storeId: string, productId: string, dto: SellProductDto) {
    const product = await this.store.getProduct(storeId, productId);
    if (!product) throw new NotFoundException('المنتج غير موجود');
    const today = todayInCairo();
    const candidates = (await this.store.listBatches(storeId))
      .filter((b) => b.productId === productId && b.qty > 0 && daysLeft(b.expiryDate, today) >= 0)
      .sort(
        (a, b) =>
          a.expiryDate.localeCompare(b.expiryDate) || a.createdAt.localeCompare(b.createdAt),
      );
    const factor = this.conversionFactor(product, dto.qtyUnit);
    const qtyBase = round2(dto.qty * factor);
    const available = candidates.reduce((sum, b) => sum + b.qty, 0);
    if (qtyBase > available) {
      throw new BadRequestException(
        `الكمية المطلوبة أكبر من المتاح غير المنتهي — المتاح حاليًا ${available} ${product.unit} فقط`,
      );
    }
    let remaining = qtyBase;
    const allocations: Array<{
      batchId: string;
      batchCode: string | null;
      expiryDate: string;
      qty: number;
      remainingQty: number;
    }> = [];
    for (const batch of candidates) {
      if (remaining <= 0) break;
      const take = Math.min(batch.qty, remaining);
      remaining -= take;
      await this.recordMovement(storeId, batch, product, 'sale', take, {
        note: dto.note?.trim() || undefined,
        enteredQty: dto.qty,
        enteredUnit: dto.qtyUnit ?? 'base',
        conversionFactor: factor,
      });
      const updated = await this.store.updateBatch(storeId, batch.id, { qty: batch.qty - take });
      allocations.push({
        batchId: batch.id,
        batchCode: batch.batchCode ?? null,
        expiryDate: batch.expiryDate,
        qty: take,
        remainingQty: updated!.qty,
      });
    }
    return { productId, totalQty: qtyBase, enteredQty: dto.qty, enteredUnit: dto.qtyUnit ?? 'base', allocations };
  }

  async setOffer(storeId: string, batchId: string, dto: OfferDto) {
    const batch = await this.store.getBatch(storeId, batchId);
    if (!batch) throw new NotFoundException('الدفعة غير موجودة');
    if (daysLeft(batch.expiryDate) < 0) {
      throw new BadRequestException('لا يمكن عمل عرض على دفعة منتهية الصلاحية');
    }
    const updated = await this.store.updateBatch(storeId, batchId, {
      offerDiscount: dto.discountPercent === 0 ? null : dto.discountPercent,
    });
    const product = (await this.store.getProduct(storeId, batch.productId)) ?? undefined;
    return this.toBatchView(updated!, product, todayInCairo());
  }

  /** إلغاء عرض الخصم من دفعة — بيرجع BatchView بعد الشيل. */
  async removeOffer(storeId: string, batchId: string) {
    const batch = await this.store.getBatch(storeId, batchId);
    if (!batch) throw new NotFoundException('الدفعة غير موجودة');
    const updated = await this.store.updateBatch(storeId, batchId, { offerDiscount: null });
    const product = (await this.store.getProduct(storeId, batch.productId)) ?? undefined;
    return this.toBatchView(updated!, product, todayInCairo());
  }

  private toMovementView(
    movement: Movement,
    batchesById: Map<string, Batch>,
    productsById: Map<string, Product>,
  ): MovementView {
    // الـ snapshots هي الأساس؛ الحركات القديمة من غيرها بنكمّلها من الدفعة/المنتج الحاليين لو موجودين.
    const batch = batchesById.get(movement.batchId);
    const product =
      (movement.productId ? productsById.get(movement.productId) : undefined) ??
      (batch ? productsById.get(batch.productId) : undefined);
    return {
      id: movement.id,
      storeId: movement.storeId,
      batchId: movement.batchId,
      productId: movement.productId ?? batch?.productId ?? null,
      productName: movement.productName ?? product?.name ?? 'منتج محذوف',
      batchCode: movement.batchCode ?? batch?.batchCode ?? '',
      unit: movement.unit ?? product?.unit ?? '',
      type: movement.type,
      qty: movement.qty,
      enteredQty: movement.enteredQty,
      enteredUnit: movement.enteredUnit,
      conversionFactor: movement.conversionFactor,
      value:
        movement.value ??
        (batch ? this.movementValue(movement.type, movement.qty, batch) : 0),
      note: movement.note,
      reason: movement.reason,
      createdAt: movement.createdAt,
    };
  }

  private async movementViews(storeId: string): Promise<MovementView[]> {
    const [movements, batches, products] = await Promise.all([
      this.store.listMovements(storeId),
      this.store.listBatches(storeId),
      this.store.listProducts(storeId),
    ]);
    const batchesById = new Map(batches.map((b) => [b.id, b]));
    const productsById = new Map(products.map((p) => [p.id, p]));
    return movements
      .map((m, index) => ({ view: this.toMovementView(m, batchesById, productsById), index }))
      .sort(
        (a, b) =>
          b.view.createdAt.localeCompare(a.view.createdAt) || b.index - a.index,
      )
      .map(({ view }) => view);
  }

  private filterMovements(views: MovementView[], filters: MovementFilters): MovementView[] {
    const fromDay = filters.from?.slice(0, 10);
    const toDay = filters.to?.slice(0, 10);
    return views.filter((v) => {
      if (filters.type && v.type !== filters.type) return false;
      const day = v.createdAt.slice(0, 10);
      if (fromDay && day < fromDay) return false;
      if (toDay && day > toDay) return false;
      if (filters.q) {
        const q = normalizeArabic(filters.q);
        const haystack = [
          v.productName,
          v.batchCode,
          v.note ?? '',
          v.reason ?? '',
          v.type,
          MOVEMENT_TYPE_LABELS[v.type],
        ];
        if (!haystack.some((field) => normalizeArabic(field).includes(q))) return false;
      }
      return true;
    });
  }

  /** سجل الحركات — الأحدث أولًا، بفلاتر نوع/بحث/تاريخ. */
  async listMovements(storeId: string, filters: MovementFilters = {}) {
    return this.filterMovements(await this.movementViews(storeId), filters);
  }

  /** تصدير الحركات CSV بعناوين عربية وBOM (عشان Excel يقرأ العربي صح). */
  async movementsCsv(storeId: string, filters: MovementFilters = {}): Promise<string> {
    const views = await this.listMovements(storeId, filters);
    const escape = (value: string | number) => {
      const text = String(value);
      return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    const header = ['التاريخ', 'المنتج', 'كود الدفعة', 'نوع الحركة', 'الكمية', 'الوحدة', 'القيمة', 'السبب', 'ملحوظة'];
    const rows = views.map((v) =>
      [
        v.createdAt.slice(0, 10),
        v.productName,
        v.batchCode,
        MOVEMENT_TYPE_LABELS[v.type],
        v.qty,
        v.unit,
        v.value,
        v.reason ?? '',
        v.note ?? '',
      ]
        .map(escape)
        .join(','),
    );
    return `\uFEFF${[header.join(','), ...rows].join('\r\n')}\r\n`;
  }

  // ---------- التنبيهات ----------

  /**
   * حساب التنبيهات: دفعة qty>0 ومش مكتومة، وتدخل لو منتهية أو
   * daysLeft <= أكبر مرحلة مفعّلة. لو كل المراحل مطفية، المنتهية بس تظهر.
   * مرتّبة بالأولوية: المنتهي الأول ثم الأقرب انتهاءً.
   */
  private computeAlertsFrom(views: BatchView[], settings: Settings): AlertItem[] {
    const threshold = settings.alertDays.length ? Math.max(...settings.alertDays) : null;
    return views
      .filter(
        (v) =>
          v.qty > 0 &&
          !v.alertsMuted &&
          (v.daysLeft < 0 || (threshold !== null && v.daysLeft <= threshold)),
      )
      .sort((a, b) => a.daysLeft - b.daysLeft || a.expiryDate.localeCompare(b.expiryDate))
      .map((v) => {
        const level = v.daysLeft < 0 ? 'expired' : v.daysLeft <= 3 ? 'urgent' : 'soon';
        const batchLabel = v.batchCode ? ` (دفعة ${v.batchCode})` : '';
        const message =
          level === 'expired'
            ? `«${v.productName}»${batchLabel} انتهت صلاحيتها من ${daysPhrase(Math.abs(v.daysLeft))} — الكمية المتبقية ${v.qty} ${v.unit}`
            : v.daysLeft === 0
              ? `«${v.productName}»${batchLabel} تنتهي صلاحيتها اليوم — الكمية ${v.qty} ${v.unit}`
              : `«${v.productName}»${batchLabel} تنتهي صلاحيتها خلال ${daysPhrase(v.daysLeft)} — الكمية ${v.qty} ${v.unit}`;
        return {
          id: `alert-${v.id}`,
          batchId: v.id,
          productName: v.productName,
          batchCode: v.batchCode,
          level,
          daysLeft: v.daysLeft,
          qty: v.qty,
          unit: v.unit,
          expiryDate: v.expiryDate,
          message,
          alertsMuted: false as const,
        };
      });
  }

  private async computeAlerts(storeId: string): Promise<AlertItem[]> {
    const [views, settings] = await Promise.all([
      this.batchViews(storeId),
      this.store.getSettings(storeId),
    ]);
    return this.computeAlertsFrom(views, settings);
  }

  /** قراءة التنبيهات بس — من غير أي إرسال أو تسجيل (الإرسال من الزرار والكرون بس). */
  async alerts(user: AuthUser) {
    return this.computeAlerts(user.id);
  }

  /** الدفعات المكتومة — عشان فك الكتم يبقى له مكان واضح ويرجع التنبيه. */
  async mutedAlerts(user: AuthUser) {
    const views = await this.batchViews(user.id);
    return views.filter((v) => v.alertsMuted && v.qty > 0);
  }

  /** فلوس الفترة: قيمة البيع والتلف والمرتجع والتسويات من الحركات نفسها. */
  private moneySummary(movements: MovementView[], atRiskValue: number) {
    const sum = (type: MovementType) =>
      round2(movements.filter((m) => m.type === type).reduce((a, m) => a + Math.abs(m.value), 0));
    return {
      salesValue: sum('sale'),
      wasteValue: sum('waste'),
      returnValue: sum('return'),
      adjustmentValue: round2(
        movements.filter((m) => m.type === 'adjustment').reduce((a, m) => a + m.value, 0),
      ),
      inboundValue: sum('inbound'),
      atRiskValue: round2(atRiskValue),
      // «الشهر ده كلّفني كام» = تلف + مرتجع للمورد
      lossValue: round2(sum('waste') + sum('return')),
    };
  }

  /** سجل الإرسال الموحّد (إيميل + تيليجرام) — الأحدث أولًا. */
  async deliveries(storeId: string) {
    const entries = await this.store.listEmailOutbox(storeId);
    return entries.map((e) => ({ ...e, channel: e.channel ?? ('email' as DeliveryChannel), error: friendlyDeliveryError(e.error, e.channel ?? 'email') }));
  }

  /** صندوق صادر الإيميل بس (زي ما كان) — السجلات القديمة من غير channel إيميل. */
  async emailOutbox(storeId: string) {
    const entries = await this.deliveries(storeId);
    return entries.filter((e) => e.channel === 'email');
  }

  // ---------- إرسال ملخصات التنبيهات ----------

  private alertSummaryText(user: AuthUser, alerts: AlertItem[]) {
    const subject = `صالِح: ${alerts.length} تنبيه صلاحية — ${user.storeName}`;
    const body = [
      `تنبيهات صلاحية ${user.storeName}:`,
      '',
      ...alerts.map((a) => `- ${a.message}`),
      '',
      'افتح نظام صالِح لمراجعة الدفعات واتخاذ إجراء (عرض خصم أو هالك).',
    ].join('\n');
    return { subject, body };
  }

  /**
   * تسجيل إرسال في السجل الموحّد مع dedupe، ومحاولة إرسال فعلية لو المزود متاح.
   * نفس الملخص لنفس المحل في نفس اليوم لا يتكرر — الاستثناء: كان queued وبقى فيه مزود.
   */
  private async recordDelivery(
    data: {
      storeId: string;
      channel: DeliveryChannel;
      to: string;
      subject: string;
      body: string;
      alertCount: number;
      dedupeKey: string;
    },
    deliver: ((entry: EmailOutboxEntry) => Promise<EmailOutboxEntry>) | null,
  ): Promise<{ entry: EmailOutboxEntry; deduped: boolean }> {
    const existing = await this.store.findEmailOutboxByDedupe(data.storeId, data.dedupeKey);
    if (existing) {
      if (existing.status === 'queued_no_provider' && deliver) {
        return { entry: await deliver(existing), deduped: true };
      }
      return { entry: existing, deduped: true };
    }
    const entry = await this.store.createEmailOutbox({ ...data, status: 'queued_no_provider' });
    if (deliver) return { entry: await deliver(entry), deduped: false };
    return { entry, deduped: false };
  }

  /** إرسال/تسجيل ملخص التنبيهات على قناة واحدة (القناة مفعّلة وفيه تنبيهات). */
  private async dispatchAlertSummary(
    user: AuthUser,
    channel: DeliveryChannel,
    alerts: AlertItem[],
    settings: Settings,
  ): Promise<{ entry: EmailOutboxEntry; deduped: boolean }> {
    const { subject, body } = this.alertSummaryText(user, alerts);
    const summaryHash = createHash('sha256').update(`${subject}\n${body}`).digest('hex').slice(0, 16);
    if (channel === 'email') {
      return this.recordDelivery(
        {
          storeId: user.id,
          channel,
          to: user.email,
          subject,
          body,
          alertCount: alerts.length,
          dedupeKey: `${todayInCairo()}:${summaryHash}`,
        },
        emailConfigured() ? (entry) => this.deliverEmail(entry) : null,
      );
    }
    if (channel === 'push') {
      const subs = await this.store.listPushSubscriptions(user.id);
      const urgent = alerts.filter((a) => a.level !== 'soon').length;
      const payload = {
        title: `صالِح: ${alerts.length} تنبيه صلاحية`,
        body:
          urgent > 0
            ? `${urgent} منها عاجل أو منتهي — افتح التطبيق واتصرف قبل ما تبقى خسارة.`
            : 'فيه منتجات قربت تنتهي — افتح التطبيق وراجع الدفعات.',
        url: '/alerts',
      };
      return this.recordDelivery(
        {
          storeId: user.id,
          channel,
          to: subs.length > 0 ? `${subs.length} جهاز` : 'مفيش جهاز مشترك',
          subject,
          body,
          alertCount: alerts.length,
          dedupeKey: `push:${todayInCairo()}:${summaryHash}`,
        },
        pushConfigured() && subs.length > 0
          ? (entry) => this.deliverPush(entry, user.id, payload)
          : null,
      );
    }
    const chatId = settings.telegramChatId?.trim() || null;
    return this.recordDelivery(
      {
        storeId: user.id,
        channel,
        to: chatId ?? 'غير مرتبط',
        subject,
        body: `${subject}\n\n${body}`,
        alertCount: alerts.length,
        dedupeKey: `telegram:${todayInCairo()}:${summaryHash}`,
      },
      telegramToken() && chatId ? (entry) => this.deliverTelegram(entry, chatId) : null,
    );
  }

  /** طلب صريح لإرسال ملخص التنبيهات بالإيميل — الرد بيصرّح بالحالة الحقيقية. */
  async sendAlertEmail(user: AuthUser) {
    const [settings, alerts] = await Promise.all([
      this.store.getSettings(user.id),
      this.computeAlerts(user.id),
    ]);
    if (!settings.channels.email) {
      return {
        status: 'channel_off' as const,
        alertCount: alerts.length,
        deduped: false,
        outbox: null,
        message: 'قناة البريد الإلكتروني مطفية في الإعدادات — فعّلها الأول عشان يتبعت ملخص التنبيهات',
      };
    }
    if (alerts.length === 0) {
      return {
        status: 'no_alerts' as const,
        alertCount: 0,
        deduped: false,
        outbox: null,
        message: 'مفيش تنبيهات صلاحية مستحقة دلوقتي، فمفيش إيميل يتبعت',
      };
    }
    const { entry, deduped } = await this.dispatchAlertSummary(user, 'email', alerts, settings);
    const message =
      entry.status === 'sent'
        ? deduped
          ? `ملخص التنبيهات ده اتبعت النهاردة قبل كده على ${entry.to}، فمش هيتكرر`
          : `اتبعت ملخص التنبيهات على إيميل المحل ${entry.to}`
        : entry.status === 'failed'
          ? 'حاولنا نبعت ملخص التنبيهات بس الإرسال فشل — التفاصيل مسجلة في سجل الإرسال'
          : 'اتسجل ملخص التنبيهات في سجل الإرسال، لكن مفيش مزود إيميل مفعّل (RESEND_API_KEY) فلسه ما اتبعتش فعليًا';
    return { status: entry.status, alertCount: alerts.length, deduped, outbox: entry, message };
  }

  /** طلب صريح لإرسال ملخص التنبيهات على تيليجرام — الرد بيصرّح بالحالة الحقيقية. */
  async sendAlertTelegram(user: AuthUser) {
    const [settings, alerts] = await Promise.all([
      this.store.getSettings(user.id),
      this.computeAlerts(user.id),
    ]);
    if (!settings.channels.telegram) {
      return {
        status: 'channel_off' as const,
        alertCount: alerts.length,
        deduped: false,
        message: 'قناة تيليجرام مطفية في الإعدادات — فعّلها واربط حسابك الأول عشان توصلك التنبيهات',
      };
    }
    if (alerts.length === 0) {
      return {
        status: 'no_alerts' as const,
        alertCount: 0,
        deduped: false,
        message: 'مفيش تنبيهات صلاحية مستحقة دلوقتي، فمفيش رسالة تيليجرام تتبعت',
      };
    }
    const { entry, deduped } = await this.dispatchAlertSummary(user, 'telegram', alerts, settings);
    const message =
      entry.status === 'sent'
        ? deduped
          ? 'ملخص التنبيهات ده اتبعت على تيليجرام النهاردة قبل كده، فمش هيتكرر'
          : 'اتبعت ملخص التنبيهات على تيليجرام'
        : entry.status === 'failed'
          ? 'حاولنا نبعت ملخص التنبيهات على تيليجرام بس الإرسال فشل — التفاصيل مسجلة في سجل الإرسال'
          : !telegramToken()
            ? 'اتسجل ملخص التنبيهات في سجل الإرسال، لكن مفيش بوت تيليجرام مفعّل (TELEGRAM_BOT_TOKEN) فلسه ما اتبعتش فعليًا'
            : 'اتسجل ملخص التنبيهات في سجل الإرسال، لكن حساب تيليجرام مش مرتبط بالمحل لسه فلسه ما اتبعتش فعليًا — اربطه من الإعدادات الأول';
    return { status: entry.status, alertCount: alerts.length, deduped, message };
  }

  /** رسالة تجربة فورية على الإيميل (من غير dedupe) وبتتسجل في سجل الإرسال. */
  async testEmail(user: AuthUser) {
    const settings = await this.store.getSettings(user.id);
    if (!settings.channels.email) {
      return {
        status: 'channel_off' as const,
        message: 'قناة البريد الإلكتروني مطفية في الإعدادات — فعّلها الأول عشان توصلك رسالة التجربة',
      };
    }
    const { entry } = await this.recordDelivery(
      {
        storeId: user.id,
        channel: 'email',
        to: user.email,
        subject: `صالِح: رسالة تجربة — ${user.storeName}`,
        body: `دي رسالة تجربة من نظام صالِح لمحل «${user.storeName}».\nلو وصلتك، يبقى تنبيهات الصلاحية هتوصلك على الإيميل ده.`,
        alertCount: 0,
        dedupeKey: `test:email:${randomUUID()}`,
      },
      emailConfigured() ? (e) => this.deliverEmail(e) : null,
    );
    const message =
      entry.status === 'sent'
        ? `اتبعتت رسالة التجربة على إيميل المحل ${entry.to} — شيّك على بريدك`
        : entry.status === 'failed'
          ? 'حاولنا نبعت رسالة التجربة بس الإرسال فشل — التفاصيل مسجلة في سجل الإرسال'
          : 'اتسجلت رسالة التجربة في سجل الإرسال، لكن مفيش مزود إيميل مفعّل (RESEND_API_KEY) فلسه ما اتبعتش فعليًا';
    return { status: entry.status, message };
  }

  /** رسالة تجربة فورية على تيليجرام (من غير dedupe) وبتتسجل في سجل الإرسال. */
  async testTelegram(user: AuthUser) {
    const settings = await this.store.getSettings(user.id);
    if (!settings.channels.telegram) {
      return {
        status: 'channel_off' as const,
        message: 'قناة تيليجرام مطفية في الإعدادات — فعّلها واربط حسابك الأول عشان توصلك رسالة التجربة',
      };
    }
    const chatId = settings.telegramChatId?.trim() || null;
    const text = `صالِح: رسالة تجربة لمحل «${user.storeName}».\nلو وصلتك، يبقى تنبيهات الصلاحية هتوصلك هنا على تيليجرام.`;
    const { entry } = await this.recordDelivery(
      {
        storeId: user.id,
        channel: 'telegram',
        to: chatId ?? 'غير مرتبط',
        subject: `صالِح: رسالة تجربة — ${user.storeName}`,
        body: text,
        alertCount: 0,
        dedupeKey: `test:telegram:${randomUUID()}`,
      },
      telegramToken() && chatId ? (e) => this.deliverTelegram(e, chatId) : null,
    );
    const message =
      entry.status === 'sent'
        ? 'اتبعتت رسالة التجربة على تيليجرام — شيّك على الشات'
        : entry.status === 'failed'
          ? 'حاولنا نبعت رسالة التجربة على تيليجرام بس الإرسال فشل — التفاصيل مسجلة في سجل الإرسال'
          : !telegramToken()
            ? 'اتسجلت رسالة التجربة في سجل الإرسال، لكن مفيش بوت تيليجرام مفعّل (TELEGRAM_BOT_TOKEN) فلسه ما اتبعتش فعليًا'
            : 'اتسجلت رسالة التجربة في سجل الإرسال، لكن حساب تيليجرام مش مرتبط بالمحل لسه فلسه ما اتبعتش فعليًا — اربطه من الإعدادات الأول';
    return { status: entry.status, message };
  }

  // ---------- تنبيهات التطبيق (Web Push) ----------

  /** اشتراك جهاز في تنبيهات Push — نفس الجهاز بيتحدّث مش بيتكرر، وبيفعّل القناة. */
  async subscribePush(user: AuthUser, dto: PushSubscribeDto) {
    if (!/^https:\/\//.test(dto.endpoint)) {
      throw new BadRequestException('رابط اشتراك التنبيهات غير صحيح');
    }
    await this.store.upsertPushSubscription({
      storeId: user.id,
      endpoint: dto.endpoint,
      keys: { p256dh: dto.keys.p256dh, auth: dto.keys.auth },
      userAgent: dto.userAgent?.slice(0, 300),
    });
    const settings = await this.store.getSettings(user.id);
    if (!settings.channels.push) {
      await this.store.saveSettings(user.id, {
        ...settings,
        channels: { ...settings.channels, push: true },
      });
    }
    const subs = await this.store.listPushSubscriptions(user.id);
    return {
      subscribed: true,
      pushConfigured: pushConfigured(),
      pushDevices: subs.length,
      message: pushConfigured()
        ? 'اتفعّلت تنبيهات التطبيق على الجهاز ده — هتوصلك حتى والتطبيق مقفول'
        : 'اتسجّل الجهاز، لكن خدمة التنبيهات لسه مش مفعّلة على السيرفر (مفاتيح VAPID)',
    };
  }

  async unsubscribePush(user: AuthUser, dto: PushUnsubscribeDto) {
    const removed = await this.store.deletePushSubscription(user.id, dto.endpoint);
    const subs = await this.store.listPushSubscriptions(user.id);
    return { subscribed: false, removed, pushDevices: subs.length };
  }

  /** طلب صريح لإرسال ملخص التنبيهات على التطبيق — الرد بيصرّح بالحالة الحقيقية. */
  async sendAlertPush(user: AuthUser) {
    const [settings, alerts] = await Promise.all([
      this.store.getSettings(user.id),
      this.computeAlerts(user.id),
    ]);
    if (!settings.channels.push) {
      return {
        status: 'channel_off' as const,
        alertCount: alerts.length,
        deduped: false,
        message: 'قناة تنبيهات التطبيق مطفية في الإعدادات — فعّلها الأول',
      };
    }
    if (alerts.length === 0) {
      return {
        status: 'no_alerts' as const,
        alertCount: 0,
        deduped: false,
        message: 'مفيش تنبيهات صلاحية مستحقة دلوقتي، فمفيش إشعار يتبعت',
      };
    }
    const { entry, deduped } = await this.dispatchAlertSummary(user, 'push', alerts, settings);
    const message =
      entry.status === 'sent'
        ? deduped
          ? 'ملخص التنبيهات ده اتبعت على التطبيق النهاردة قبل كده، فمش هيتكرر'
          : `اتبعت ملخص التنبيهات على ${entry.to}`
        : entry.status === 'failed'
          ? 'حاولنا نبعت الإشعار بس الإرسال فشل — التفاصيل مسجلة في سجل الإرسال'
          : !pushConfigured()
            ? 'اتسجل الملخص في سجل الإرسال، لكن خدمة تنبيهات التطبيق مش مفعّلة على السيرفر لسه'
            : 'اتسجل الملخص في سجل الإرسال، لكن مفيش جهاز مشترك في التنبيهات لسه — فعّلها من الجهاز الأول';
    return { status: entry.status, alertCount: alerts.length, deduped, message };
  }

  /** إشعار تجربة فوري على أجهزة المحل المشتركة (من غير dedupe) وبيتسجل في سجل الإرسال. */
  async testPush(user: AuthUser) {
    const settings = await this.store.getSettings(user.id);
    if (!settings.channels.push) {
      return {
        status: 'channel_off' as const,
        message: 'قناة تنبيهات التطبيق مطفية في الإعدادات — فعّلها الأول',
      };
    }
    const subs = await this.store.listPushSubscriptions(user.id);
    const payload = {
      title: 'صالِح: إشعار تجربة',
      body: `لو وصلك الإشعار ده، يبقى تنبيهات صلاحية «${user.storeName}» هتوصلك على الجهاز ده حتى والتطبيق مقفول.`,
      url: '/alerts',
    };
    const { entry } = await this.recordDelivery(
      {
        storeId: user.id,
        channel: 'push',
        to: subs.length > 0 ? `${subs.length} جهاز` : 'مفيش جهاز مشترك',
        subject: `صالِح: إشعار تجربة — ${user.storeName}`,
        body: payload.body,
        alertCount: 0,
        dedupeKey: `test:push:${randomUUID()}`,
      },
      pushConfigured() && subs.length > 0
        ? (e) => this.deliverPush(e, user.id, payload)
        : null,
    );
    const message =
      entry.status === 'sent'
        ? `اتبعت إشعار التجربة على ${entry.to} — شيّك على إشعارات الجهاز`
        : entry.status === 'failed'
          ? 'حاولنا نبعت إشعار التجربة بس الإرسال فشل — التفاصيل مسجلة في سجل الإرسال'
          : !pushConfigured()
            ? 'اتسجل إشعار التجربة في سجل الإرسال، لكن خدمة تنبيهات التطبيق مش مفعّلة على السيرفر لسه'
            : 'اتسجل إشعار التجربة في سجل الإرسال، لكن مفيش جهاز مشترك لسه — فعّل التنبيهات من الجهاز الأول';
    return { status: entry.status, message };
  }

  /** إرسال فعلي عبر Web Push لكل أجهزة المحل — الاشتراكات المنتهية (404/410) بتتشال. */
  private async deliverPush(
    entry: EmailOutboxEntry,
    storeId: string,
    payload: { title: string; body: string; url: string },
  ): Promise<EmailOutboxEntry> {
    const publicKey = vapidPublicKey();
    const privateKey = vapidPrivateKey();
    if (!publicKey || !privateKey) return entry;
    webpush.setVapidDetails(
      process.env.VAPID_SUBJECT?.trim() || 'mailto:meid29013@gmail.com',
      publicKey,
      privateKey,
    );
    const subs = await this.store.listPushSubscriptions(storeId);
    let sent = 0;
    const errors: string[] = [];
    for (const sub of subs) {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: sub.keys },
          JSON.stringify(payload),
          { TTL: 24 * 60 * 60 },
        );
        sent += 1;
      } catch (err) {
        const statusCode = (err as { statusCode?: number })?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          await this.store.deletePushSubscription(storeId, sub.endpoint).catch(() => false);
        } else {
          errors.push(
            `Push ${statusCode ?? ''}: ${err instanceof Error ? err.message : 'خطأ غير معروف'}`.slice(0, 200),
          );
        }
      }
    }
    const updated = await this.store.updateEmailOutbox(entry.id, {
      status: sent > 0 ? 'sent' : 'failed',
      to: `${sent} جهاز`,
      sentAt: sent > 0 ? new Date().toISOString() : undefined,
      error: errors.length > 0 ? errors.join(' | ').slice(0, 300) : undefined,
    });
    return updated ?? entry;
  }

  /** إرسال فعلي عبر Resend — الحالة بتتحدث لـ sent بس بعد نجاح مؤكد من المزود. */
  private async deliverEmail(entry: EmailOutboxEntry): Promise<EmailOutboxEntry> {
    const apiKey = process.env.RESEND_API_KEY?.trim();
    if (!apiKey) return entry;
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: process.env.EMAIL_FROM?.trim() || 'Saleh <onboarding@resend.dev>',
          to: [entry.to],
          subject: entry.subject,
          text: entry.body,
        }),
      });
      if (!response.ok) {
        const detail = await response.text().catch(() => '');
        const updated = await this.store.updateEmailOutbox(entry.id, {
          status: 'failed',
          error: friendlyDeliveryError(detail, 'email') ?? 'فشل إرسال الإيميل — راجع إعدادات خدمة الإيميل',
        });
        return updated ?? entry;
      }
      const updated = await this.store.updateEmailOutbox(entry.id, {
        status: 'sent',
        sentAt: new Date().toISOString(),
        error: undefined,
      });
      return updated ?? entry;
    } catch (err) {
      const updated = await this.store.updateEmailOutbox(entry.id, {
        status: 'failed',
        error: 'فشل إرسال الإيميل — اتأكد من الاتصال وإعدادات خدمة الإيميل وحاول تاني',
      });
      return updated ?? entry;
    }
  }

  /** إرسال فعلي عبر Telegram Bot API — الحالة بتتحدث لـ sent بس بعد نجاح مؤكد. */
  private async deliverTelegram(entry: EmailOutboxEntry, chatId: string): Promise<EmailOutboxEntry> {
    const token = telegramToken();
    if (!token) return entry;
    try {
      const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, text: entry.body }),
      });
      const payload = (await response.json().catch(() => null)) as { ok?: boolean; description?: string } | null;
      if (!response.ok || payload?.ok === false) {
        const updated = await this.store.updateEmailOutbox(entry.id, {
          status: 'failed',
          to: chatId,
          error: `Telegram ${response.status}: ${(payload?.description ?? '').slice(0, 300)}`,
        });
        return updated ?? entry;
      }
      const updated = await this.store.updateEmailOutbox(entry.id, {
        status: 'sent',
        to: chatId,
        sentAt: new Date().toISOString(),
        error: undefined,
      });
      return updated ?? entry;
    } catch (err) {
      const updated = await this.store.updateEmailOutbox(entry.id, {
        status: 'failed',
        to: chatId,
        error: err instanceof Error ? err.message : 'خطأ غير معروف أثناء الإرسال',
      });
      return updated ?? entry;
    }
  }

  // ---------- ربط تيليجرام (webhook) والكرون اليومي ----------

  /**
   * Webhook تيليجرام: /start <storeId> بيربط الشات بالمحل ويفعّل قناة تيليجرام
   * ويرد برسالة تأكيد عربية. بيرجع {ok:true} دايمًا مهما كان الـ update.
   */
  async telegramWebhook(update: unknown): Promise<{ ok: true }> {
    try {
      const message = (update as { message?: { text?: unknown; chat?: { id?: unknown } } })?.message;
      const text = typeof message?.text === 'string' ? message.text.trim() : '';
      const chatId = message?.chat?.id;
      const match = text.match(/^\/start(?:@\S+)?\s+(\S+)$/);
      if (match && (typeof chatId === 'number' || typeof chatId === 'string')) {
        const storeId = match[1];
        const user = await this.store.getUserById(storeId);
        if (user) {
          const settings = await this.store.getSettings(storeId);
          await this.store.saveSettings(storeId, {
            ...settings,
            telegramChatId: String(chatId),
            channels: { ...settings.channels, telegram: true },
          });
          const token = telegramToken();
          if (token) {
            await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                chat_id: String(chatId),
                text: `تم ربط حساب تيليجرام بنجاح. هتوصلك تنبيهات صلاحية منتجات «${user.storeName}» هنا على تيليجرام.`,
              }),
            }).catch(() => undefined);
          }
        }
      }
    } catch (err) {
      console.error('[saleh-api] خطأ في webhook تيليجرام:', err);
    }
    return { ok: true };
  }

  /** الكرون اليومي: يلف على كل المحلات ويبعت ملخص التنبيهات حسب القنوات المفعّلة (dedupe يومي). */
  async cronAlerts() {
    const users = await this.store.listUsers();
    const summary = {
      stores: users.length,
      withAlerts: 0,
      email: { sent: 0, queued: 0, failed: 0 },
      telegram: { sent: 0, queued: 0, failed: 0 },
      push: { sent: 0, queued: 0, failed: 0 },
    };
    for (const record of users) {
      try {
        const user = toAuthUser(record);
        const [settings, alerts] = await Promise.all([
          this.store.getSettings(user.id),
          this.computeAlerts(user.id),
        ]);
        if (alerts.length === 0) continue;
        summary.withAlerts += 1;
        for (const channel of ['email', 'telegram', 'push'] as DeliveryChannel[]) {
          if (!settings.channels[channel]) continue;
          const { entry } = await this.dispatchAlertSummary(user, channel, alerts, settings);
          if (entry.status === 'sent') summary[channel].sent += 1;
          else if (entry.status === 'failed') summary[channel].failed += 1;
          else summary[channel].queued += 1;
        }
      } catch (err) {
        console.error('[saleh-api] خطأ في كرون التنبيهات لمحل:', err);
      }
    }
    return summary;
  }

  // ---------- التقارير ----------

  async reports(storeId: string, filters: { from?: string; to?: string } = {}) {
    const [views, movementViews] = await Promise.all([
      this.batchViews(storeId),
      this.movementViews(storeId),
    ]);
    const byCategoryMap = new Map<string, { category: string; batches: number; qty: number; atRiskValue: number }>();
    for (const v of views) {
      const row = byCategoryMap.get(v.category) ?? {
        category: v.category,
        batches: 0,
        qty: 0,
        atRiskValue: 0,
      };
      row.batches += 1;
      row.qty += v.qty;
      row.atRiskValue = round2(row.atRiskValue + v.atRiskValue);
      byCategoryMap.set(v.category, row);
    }
    // مجاميع الحركات وعددها وآخرها بتتفلتر بالتاريخ لو اتبعت from/to.
    const filtered = this.filterMovements(movementViews, filters);
    const movementTotals: Record<MovementType, number> = {
      sale: 0,
      waste: 0,
      adjustment: 0,
      return: 0,
      inbound: 0,
    };
    for (const m of filtered) movementTotals[m.type] += m.qty;
    return {
      byCategory: [...byCategoryMap.values()].sort((a, b) => b.atRiskValue - a.atRiskValue),
      byStatus: {
        expired: views.filter((v) => v.qty > 0 && v.status === 'expired').length,
        critical: views.filter((v) => v.qty > 0 && v.status === 'critical').length,
        soon: views.filter((v) => v.qty > 0 && v.status === 'soon').length,
        ok: views.filter((v) => v.qty > 0 && v.status === 'ok').length,
      },
      expiryNext30: views.filter((v) => v.qty > 0 && v.daysLeft >= 0 && v.daysLeft <= 30).length,
      atRiskValue: round2(views.reduce((sum, v) => sum + v.atRiskValue, 0)),
      topAtRisk: [...views]
        .filter((v) => v.atRiskValue > 0)
        .sort((a, b) => b.atRiskValue - a.atRiskValue)
        .slice(0, 5),
      money: this.moneySummary(filtered, views.reduce((sum, v) => sum + v.atRiskValue, 0)),
      movements: movementTotals,
      movementsCount: filtered.length,
      recentMovements: filtered.slice(0, 10),
    };
  }

  // ---------- الإعدادات ----------

  private async settingsView(storeId: string, settings: Settings): Promise<SettingsView> {
    const username = telegramBotUsername();
    const subs = await this.store.listPushSubscriptions(storeId).catch(() => []);
    return {
      alertDays: settings.alertDays,
      channels: settings.channels,
      telegramChatId: settings.telegramChatId ?? null,
      emailConfigured: emailConfigured(),
      telegramConfigured: Boolean(telegramToken()),
      telegramBotUsername: username,
      telegramConnectUrl: username ? `https://t.me/${username}?start=${storeId}` : null,
      pushConfigured: pushConfigured(),
      vapidPublicKey: vapidPublicKey(),
      pushDevices: subs.length,
    };
  }

  async getSettings(storeId: string): Promise<SettingsView> {
    return this.settingsView(storeId, await this.store.getSettings(storeId));
  }

  async updateSettings(storeId: string, dto: UpdateSettingsDto): Promise<SettingsView> {
    // المراحل المسموحة بس (14/7/3/1/0) — أي قيمة تانية بتتفلتر.
    const alertDays = [...new Set(dto.alertDays.map((d) => Math.round(d)))]
      .filter((d) => ALLOWED_ALERT_DAYS.includes(d))
      .sort((a, b) => b - a);
    const existing = await this.store.getSettings(storeId);
    const telegramChatId =
      dto.telegramChatId === undefined
        ? existing.telegramChatId
        : dto.telegramChatId.trim() || undefined;
    const saved = await this.store.saveSettings(storeId, {
      alertDays,
      channels: {
        telegram: dto.channels.telegram,
        email: dto.channels.email,
        whatsapp: dto.channels.whatsapp,
        push: dto.channels.push ?? existing.channels.push,
      },
      telegramChatId,
    });
    return this.settingsView(storeId, saved);
  }

  // ---------- رفع صور المنتجات ----------

  /** رفع صورة منتج مباشرة (dataUrl) — تحقق من النوع والحجم والـ magic bytes قبل التخزين. */
  async uploadImage(storeId: string, dto: UploadImageDto) {
    const match = dto.dataUrl
      .trim()
      .match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=\s]+)$/);
    if (!match) {
      throw new BadRequestException('الصورة لازم تكون JPEG أو PNG أو WebP بصيغة data URL صحيحة');
    }
    const contentType = `image/${match[1]}`;
    const buffer = Buffer.from(match[2].replace(/\s/g, ''), 'base64');
    if (buffer.length === 0) {
      throw new BadRequestException('بيانات الصورة فاضية أو غير صحيحة');
    }
    if (buffer.length > MAX_IMAGE_BYTES) {
      throw new BadRequestException('حجم الصورة أكبر من 1.5 ميجا — صغّرها وحاول تاني');
    }
    const magicOk =
      contentType === 'image/jpeg'
        ? buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff
        : contentType === 'image/png'
          ? buffer.length >= 8 &&
            buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
          : buffer.length >= 12 &&
            buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
            buffer.subarray(8, 12).toString('ascii') === 'WEBP';
    if (!magicOk) {
      throw new BadRequestException('محتوى الملف مش صورة صحيحة من النوع المعلن');
    }
    const image = await this.store.createImage({
      storeId,
      contentType,
      dataBase64: buffer.toString('base64'),
    });
    return { id: image.id, url: `/api/v1/images/${image.id}` };
  }

  async getImage(storeId: string, id: string) {
    const image = await this.store.getImage(storeId, id);
    if (!image) throw new NotFoundException('الصورة غير موجودة');
    return image;
  }
}
