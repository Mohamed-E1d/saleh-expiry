import { IsEmail, IsIn, IsNotEmpty, IsOptional, IsString, MinLength } from 'class-validator';
import { StoreType } from '../store/types';

export class RegisterDto {
  @IsString({ message: 'اسم المحل لازم يكون نص' })
  @IsNotEmpty({ message: 'اسم المحل أو الهايبر أو المخزن مطلوب' })
  storeName!: string;

  @IsIn(['shop', 'hyper', 'warehouse'], { message: 'نوع المكان لازم يكون محل أو هايبر أو مخزن' })
  storeType!: StoreType;

  @IsOptional()
  @IsString({ message: 'اسم المالك لازم يكون نص' })
  ownerName?: string;

  @IsOptional()
  @IsString({ message: 'رقم الموبايل لازم يكون نص' })
  phone?: string;

  @IsEmail({}, { message: 'الإيميل غير صحيح' })
  email!: string;

  @IsString({ message: 'كلمة المرور لازم تكون نص' })
  @MinLength(8, { message: 'كلمة المرور لازم تكون 8 أحرف على الأقل' })
  password!: string;
}

export class LoginDto {
  @IsEmail({}, { message: 'الإيميل غير صحيح' })
  email!: string;

  @IsString({ message: 'كلمة المرور لازم تكون نص' })
  @IsNotEmpty({ message: 'كلمة المرور مطلوبة' })
  password!: string;
}

export class UpdateAccountDto {
  @IsOptional()
  @IsString({ message: 'اسم المحل لازم يكون نص' })
  @IsNotEmpty({ message: 'اسم المحل لا يمكن أن يكون فارغًا' })
  storeName?: string;

  @IsOptional()
  @IsIn(['shop', 'hyper', 'warehouse'], { message: 'نوع المكان لازم يكون محل أو هايبر أو مخزن' })
  storeType?: StoreType;

  @IsOptional()
  @IsString({ message: 'اسم المالك لازم يكون نص' })
  ownerName?: string;

  @IsOptional()
  @IsString({ message: 'رقم الموبايل لازم يكون نص' })
  phone?: string;
}

export class ChangePasswordDto {
  @IsString({ message: 'كلمة المرور الحالية لازم تكون نص' })
  @IsNotEmpty({ message: 'كلمة المرور الحالية مطلوبة' })
  currentPassword!: string;

  @IsString({ message: 'كلمة المرور الجديدة لازم تكون نص' })
  @MinLength(8, { message: 'كلمة المرور الجديدة لازم تكون 8 أحرف على الأقل' })
  newPassword!: string;
}

export class ForgotPasswordDto {
  @IsEmail({}, { message: 'الإيميل غير صحيح' })
  email!: string;
}

export class ResetPasswordDto {
  @IsString({ message: 'توكن إعادة التعيين لازم يكون نص' })
  @IsNotEmpty({ message: 'توكن إعادة التعيين مطلوب' })
  token!: string;

  @IsString({ message: 'كلمة المرور الجديدة لازم تكون نص' })
  @MinLength(8, { message: 'كلمة المرور الجديدة لازم تكون 8 أحرف على الأقل' })
  newPassword!: string;
}
