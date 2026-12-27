import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsISO8601,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class CreateProductDto {
  @IsString({ message: 'اسم المنتج لازم يكون نص' })
  @IsNotEmpty({ message: 'اسم المنتج مطلوب' })
  name!: string;

  @IsString({ message: 'التصنيف لازم يكون نص' })
  @IsNotEmpty({ message: 'التصنيف مطلوب' })
  category!: string;

  @IsString({ message: 'الوحدة لازم تكون نص' })
  @IsNotEmpty({ message: 'الوحدة مطلوبة' })
  unit!: string;

  @IsOptional()
  @IsString({ message: 'الباركود لازم يكون نص' })
  barcode?: string;

  @IsOptional()
  @IsString({ message: 'رابط الصورة لازم يكون نص' })
  imageUrl?: string;

  @IsOptional() @IsString({ message: 'وحدة التعبئة لازم تكون نص' }) packUnit?: string;
  @IsOptional() @IsNumber({}, { message: 'عدد الوحدات في الكرتونة لازم يكون رقم' }) @Min(1, { message: 'الكرتونة لازم يكون فيها وحدة واحدة على الأقل' }) unitsPerPack?: number;
  @IsOptional() @IsString({ message: 'باركود الكرتونة لازم يكون نص' }) packBarcode?: string;
}

export class UpdateProductDto {
  @IsOptional() @IsString({ message: 'اسم المنتج لازم يكون نص' }) @IsNotEmpty({ message: 'اسم المنتج لا يمكن أن يكون فارغًا' }) name?: string;
  @IsOptional() @IsString({ message: 'التصنيف لازم يكون نص' }) @IsNotEmpty({ message: 'التصنيف لا يمكن أن يكون فارغًا' }) category?: string;
  @IsOptional() @IsString({ message: 'الوحدة لازم تكون نص' }) @IsNotEmpty({ message: 'الوحدة لا يمكن أن تكون فارغة' }) unit?: string;
  @IsOptional() @IsString({ message: 'الباركود لازم يكون نص' }) barcode?: string | null;
  @IsOptional() @IsString({ message: 'رابط الصورة لازم يكون نص' }) imageUrl?: string | null;
  @IsOptional() @IsString({ message: 'وحدة التعبئة لازم تكون نص' }) packUnit?: string | null;
  @IsOptional() @IsNumber({}, { message: 'عدد الوحدات في الكرتونة لازم يكون رقم' }) @Min(1, { message: 'الكرتونة لازم يكون فيها وحدة واحدة على الأقل' }) unitsPerPack?: number | null;
  @IsOptional() @IsString({ message: 'باركود الكرتونة لازم يكون نص' }) packBarcode?: string | null;
}

export class CreateBatchDto {
  @IsString({ message: 'معرّف المنتج لازم يكون نص' })
  @IsNotEmpty({ message: 'المنتج مطلوب' })
  productId!: string;

  @IsOptional()
  @IsString({ message: 'كود الدفعة لازم يكون نص' })
  batchCode?: string | null;

  @IsNumber({}, { message: 'الكمية لازم تكون رقم' })
  @IsPositive({ message: 'كمية الدفعة لازم تكون أكبر من صفر' })
  qty!: number;

  @IsISO8601({}, { message: 'تاريخ الانتهاء غير صحيح' })
  expiryDate!: string;

  @IsOptional()
  @IsISO8601({}, { message: 'تاريخ الإنتاج غير صحيح' })
  productionDate?: string;

  @IsOptional()
  @IsISO8601({}, { message: 'تاريخ نزول الدفعة غير صحيح' })
  receivedDate?: string;

  @IsOptional()
  @IsString({ message: 'اسم الشركة الموردة لازم يكون نص' })
  supplierName?: string | null;

  @IsOptional()
  @IsString({ message: 'اسم المندوب لازم يكون نص' })
  courierName?: string | null;

  @IsNumber({}, { message: 'سعر الشراء لازم يكون رقم' })
  @Min(0, { message: 'سعر الشراء لا يمكن أن يكون سالبًا' })
  purchasePrice!: number;

  @IsNumber({}, { message: 'سعر البيع لازم يكون رقم' })
  @Min(0, { message: 'سعر البيع لا يمكن أن يكون سالبًا' })
  salePrice!: number;

  @IsString({ message: 'مكان التخزين لازم يكون نص' })
  @IsNotEmpty({ message: 'مكان التخزين مطلوب' })
  location!: string;

  /** الكمية مكتوبة بالوحدة الأساسية ولا بالكرتونة؟ الافتراضي الأساسية. */
  @IsOptional() @IsIn(['base', 'pack'], { message: 'وحدة الكمية لازم تكون عبوة أو كرتونة' }) qtyUnit?: 'base' | 'pack';
  /** الأسعار مكتوبة للوحدة الأساسية ولا للكرتونة؟ الافتراضي الأساسية. */
  @IsOptional() @IsIn(['base', 'pack'], { message: 'وحدة السعر لازم تكون عبوة أو كرتونة' }) priceUnit?: 'base' | 'pack';
  /** معامل تحويل الدفعة دي لو مختلف عن المنتج (مورد مختلف). */
  @IsOptional() @IsNumber({}, { message: 'عدد الوحدات في الكرتونة لازم يكون رقم' }) @Min(1, { message: 'الكرتونة لازم يكون فيها وحدة واحدة على الأقل' }) unitsPerPack?: number;
}

export class UpdateBatchDto {
  @IsOptional() @IsString({ message: 'كود الدفعة لازم يكون نص' }) batchCode?: string | null;
  @IsOptional() @IsNumber({}, { message: 'الكمية لازم تكون رقم' }) @Min(0, { message: 'الكمية لا يمكن أن تكون سالبة' }) qty?: number;
  @IsOptional() @IsISO8601({}, { message: 'تاريخ الانتهاء غير صحيح' }) expiryDate?: string;
  @IsOptional() @IsISO8601({}, { message: 'تاريخ الإنتاج غير صحيح' }) productionDate?: string | null;
  @IsOptional() @IsISO8601({}, { message: 'تاريخ نزول الدفعة غير صحيح' }) receivedDate?: string | null;
  @IsOptional() @IsString({ message: 'اسم الشركة الموردة لازم يكون نص' }) supplierName?: string | null;
  @IsOptional() @IsString({ message: 'اسم المندوب لازم يكون نص' }) courierName?: string | null;
  @IsOptional() @IsNumber({}, { message: 'سعر الشراء لازم يكون رقم' }) @Min(0, { message: 'سعر الشراء لا يمكن أن يكون سالبًا' }) purchasePrice?: number;
  @IsOptional() @IsNumber({}, { message: 'سعر البيع لازم يكون رقم' }) @Min(0, { message: 'سعر البيع لا يمكن أن يكون سالبًا' }) salePrice?: number;
  @IsOptional() @IsString({ message: 'مكان التخزين لازم يكون نص' }) @IsNotEmpty({ message: 'مكان التخزين لا يمكن أن يكون فارغًا' }) location?: string;
}

export class CreateMovementDto {
  @IsIn(['sale', 'waste', 'adjustment', 'return'], {
    message: 'نوع الحركة لازم يكون بيع أو هالك أو تسوية أو مرتجع للمورد',
  })
  type!: 'sale' | 'waste' | 'adjustment' | 'return';

  @IsNumber({}, { message: 'الكمية لازم تكون رقم' })
  qty!: number;

  @IsOptional()
  @IsString({ message: 'الملحوظة لازم تكون نص' })
  note?: string;

  @IsOptional()
  @IsString({ message: 'السبب لازم يكون نص' })
  reason?: string;

  @IsOptional() @IsIn(['base', 'pack'], { message: 'وحدة الكمية لازم تكون عبوة أو كرتونة' }) qtyUnit?: 'base' | 'pack';
}

/** بيع منتج بخصم FEFO تلقائي من أقرب الدفعات انتهاءً. */
export class SellProductDto {
  @IsNumber({}, { message: 'الكمية لازم تكون رقم' })
  @IsPositive({ message: 'كمية البيع لازم تكون أكبر من صفر' })
  qty!: number;

  @IsOptional()
  @IsString({ message: 'الملحوظة لازم تكون نص' })
  note?: string;

  @IsOptional() @IsIn(['base', 'pack'], { message: 'وحدة الكمية لازم تكون عبوة أو كرتونة' }) qtyUnit?: 'base' | 'pack';
}

export class MuteBatchAlertsDto {
  @IsBoolean({ message: 'كتم التنبيهات لازم يكون true أو false' })
  muted!: boolean;
}

export class OfferDto {
  @IsNumber({}, { message: 'نسبة الخصم لازم تكون رقم' })
  @Min(0, { message: 'نسبة الخصم لا يمكن أن تكون سالبة' })
  @Max(90, { message: 'نسبة الخصم لا يمكن أن تتجاوز 90%' })
  discountPercent!: number;
}

class ChannelsDto {
  @IsBoolean({ message: 'قناة تيليجرام لازم تكون true أو false' }) telegram!: boolean;
  @IsBoolean({ message: 'قناة البريد لازم تكون true أو false' }) email!: boolean;
  @IsBoolean({ message: 'قناة واتساب لازم تكون true أو false' }) whatsapp!: boolean;
  // اختياري عشان العملاء القدامى — لو مش مبعوت بيحتفظ بقيمته الحالية.
  @IsOptional() @IsBoolean({ message: 'قناة تنبيهات التطبيق لازم تكون true أو false' }) push?: boolean;
}

class PushKeysDto {
  @IsString({ message: 'مفتاح الاشتراك غير صحيح' })
  @IsNotEmpty({ message: 'مفتاح الاشتراك مطلوب' })
  p256dh!: string;

  @IsString({ message: 'مفتاح الاشتراك غير صحيح' })
  @IsNotEmpty({ message: 'مفتاح الاشتراك مطلوب' })
  auth!: string;
}

/** اشتراك Push من المتصفح (PushSubscription.toJSON()). */
export class PushSubscribeDto {
  @IsString({ message: 'رابط الاشتراك غير صحيح' })
  @IsNotEmpty({ message: 'رابط الاشتراك مطلوب' })
  endpoint!: string;

  @ValidateNested({ message: 'مفاتيح الاشتراك غير صحيحة' })
  @Type(() => PushKeysDto)
  keys!: PushKeysDto;

  @IsOptional()
  @IsString({ message: 'بيانات الجهاز لازم تكون نص' })
  userAgent?: string;
}

export class PushUnsubscribeDto {
  @IsString({ message: 'رابط الاشتراك غير صحيح' })
  @IsNotEmpty({ message: 'رابط الاشتراك مطلوب' })
  endpoint!: string;
}

export class UpdateSettingsDto {
  // المراحل المسموحة 14/7/3/1/0 بس — أي قيمة تانية بتتفلتر في السيرفس مش بتترفض.
  @IsArray({ message: 'أيام التنبيه لازم تكون قائمة أرقام' })
  @IsNumber({}, { each: true, message: 'كل يوم تنبيه لازم يكون رقم' })
  alertDays!: number[];

  @ValidateNested({ message: 'قنوات التنبيه غير صحيحة' })
  @Type(() => ChannelsDto)
  channels!: ChannelsDto;

  @IsOptional()
  @IsString({ message: 'معرّف شات تيليجرام لازم يكون نص' })
  telegramChatId?: string;
}

export class UploadImageDto {
  @IsString({ message: 'بيانات الصورة لازم تكون نص' })
  @IsNotEmpty({ message: 'بيانات الصورة مطلوبة' })
  dataUrl!: string;
}
