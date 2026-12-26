import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { compare, hash } from 'bcryptjs';
import { createHash, randomBytes } from 'crypto';
import { sign, verify } from 'jsonwebtoken';
import { buildSeed, DEMO_EMAIL, DEMO_PASSWORD } from '../store/seed';
import { AuthUser, STORE, StoreRepository, toAuthUser } from '../store/types';
import {
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  ResetPasswordDto,
  UpdateAccountDto,
} from './dto';

export const SESSION_COOKIE = 'saleh_session';
const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;
const RESET_TOKEN_TTL_MS = 60 * 60 * 1000;

// هاش وهمي لمقارنة ثابتة الوقت لما الإيميل مش موجود (منع تسريب وجود الحساب من التوقيت).
const DUMMY_HASH = '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';

const hashResetToken = (token: string) => createHash('sha256').update(token).digest('hex');

@Injectable()
export class AuthService implements OnModuleInit {
  constructor(@Inject(STORE) private readonly store: StoreRepository) {}

  private secret(): string {
    const secret = process.env.AUTH_SECRET?.trim();
    if (secret) return secret;
    // fallback تطويري واضح: لازم AUTH_SECRET يتحط في بيئة النشر الحقيقية.
    console.warn('[saleh-api] AUTH_SECRET غير مضبوط — بيُستخدم سر تطويري مؤقت');
    return 'saleh-dev-secret-change-me-in-production';
  }

  /** زرع حساب الديمو وبياناته لو مش موجود (خصوصًا في وضع MongoDB). يتلغي بـ SEED_DEMO_ACCOUNT=false. */
  async onModuleInit() {
    if (process.env.SEED_DEMO_ACCOUNT === 'false') return;
    try {
      const existing = await this.store.getUserByEmail(DEMO_EMAIL);
      if (existing) return;
      const seed = buildSeed();
      const demo = await this.store.createUser({
        storeName: 'سوبر ماركت النور',
        storeType: 'shop',
        ownerName: 'حساب تجريبي',
        email: DEMO_EMAIL,
        passwordHash: await hash(DEMO_PASSWORD, 10),
      });
      const productIdMap = new Map<string, string>();
      for (const p of seed.products) {
        const created = await this.store.createProduct({
          storeId: demo.id,
          name: p.name,
          category: p.category,
          unit: p.unit,
          barcode: p.barcode,
          imageUrl: p.imageUrl,
        });
        productIdMap.set(p.id, created.id);
      }
      const batchIdMap = new Map<string, string>();
      for (const b of seed.batches) {
        const created = await this.store.createBatch({
          storeId: demo.id,
          productId: productIdMap.get(b.productId)!,
          batchCode: b.batchCode,
          qty: b.qty,
          initialQty: b.initialQty,
          expiryDate: b.expiryDate,
          productionDate: b.productionDate,
          purchasePrice: b.purchasePrice,
          salePrice: b.salePrice,
          location: b.location,
          offerDiscount: b.offerDiscount,
          alertsMuted: b.alertsMuted ?? false,
        });
        batchIdMap.set(b.id, created.id);
      }
      for (const m of seed.movements) {
        await this.store.createMovement({
          storeId: demo.id,
          batchId: batchIdMap.get(m.batchId)!,
          type: m.type,
          qty: m.qty,
          note: m.note,
          reason: m.reason,
          productId: m.productId ? productIdMap.get(m.productId) : undefined,
          productName: m.productName,
          batchCode: m.batchCode,
          unit: m.unit,
          value: m.value,
        });
      }
      await this.store.saveSettings(demo.id, seed.settings);
    } catch (err) {
      console.error('[saleh-api] تعذّر زرع حساب الديمو:', err);
    }
  }

  async register(dto: RegisterDto): Promise<AuthUser> {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.store.getUserByEmail(email);
    if (existing) {
      throw new ConflictException('الإيميل ده مسجل قبل كده — سجّل دخول أو استخدم إيميل تاني');
    }
    const user = await this.store.createUser({
      storeName: dto.storeName.trim(),
      storeType: dto.storeType,
      ownerName: dto.ownerName?.trim() || undefined,
      phone: dto.phone?.trim() || undefined,
      email,
      passwordHash: await hash(dto.password, 10),
    });
    return toAuthUser(user);
  }

  async login(dto: LoginDto): Promise<AuthUser> {
    const email = dto.email.trim().toLowerCase();
    const user = await this.store.getUserByEmail(email);
    const ok = await compare(dto.password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok) {
      // رسالة واحدة لبيانات غلط — من غير ما نكشف الإيميل موجود ولا لأ.
      throw new UnauthorizedException('الإيميل أو كلمة المرور غير صحيحة');
    }
    return toAuthUser(user);
  }

  /** تحديث بيانات الحساب (اسم المحل/النوع/المالك/الموبايل). */
  async updateAccount(userId: string, dto: UpdateAccountDto): Promise<AuthUser> {
    const patch: Record<string, unknown> = {};
    if (dto.storeName !== undefined) patch.storeName = dto.storeName.trim();
    if (dto.storeType !== undefined) patch.storeType = dto.storeType;
    if (dto.ownerName !== undefined) patch.ownerName = dto.ownerName.trim() || undefined;
    if (dto.phone !== undefined) patch.phone = dto.phone.trim() || undefined;
    const updated = await this.store.updateUser(userId, patch);
    if (!updated) throw new NotFoundException('الحساب غير موجود');
    return toAuthUser(updated);
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.store.getUserById(userId);
    if (!user) throw new NotFoundException('الحساب غير موجود');
    const ok = await compare(dto.currentPassword, user.passwordHash);
    if (!ok) throw new BadRequestException('كلمة المرور الحالية غير صحيحة');
    await this.store.updateUser(userId, { passwordHash: await hash(dto.newPassword, 10) });
    return { ok: true, message: 'تم تغيير كلمة المرور بنجاح' };
  }

  /**
   * نسيت كلمة المرور: رد عام دايمًا من غير كشف الإيميل مسجل ولا لأ،
   * والتوكن نفسه ما بيرجعش في الرد أبدًا — بيتبعت في لينك على الإيميل بس.
   */
  async forgotPassword(dto: ForgotPasswordDto) {
    const emailConfigured = Boolean(process.env.RESEND_API_KEY?.trim());
    const email = dto.email.trim().toLowerCase();
    const user = await this.store.getUserByEmail(email);
    if (user) {
      const token = randomBytes(32).toString('hex');
      await this.store.updateUser(user.id, {
        passwordResetTokenHash: hashResetToken(token),
        passwordResetExpiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS).toISOString(),
      });
      if (emailConfigured) {
        const appUrl = (process.env.APP_URL?.trim() || 'https://saleh-expiry.vercel.app').replace(/\/$/, '');
        const link = `${appUrl}/reset-password?token=${token}`;
        try {
          await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${process.env.RESEND_API_KEY!.trim()}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              from: process.env.EMAIL_FROM?.trim() || 'Saleh <onboarding@resend.dev>',
              to: [user.email],
              subject: 'صالِح: إعادة تعيين كلمة المرور',
              text: [
                `أهلًا ${user.storeName}،`,
                '',
                'طلبت إعادة تعيين كلمة المرور لحسابك في نظام صالِح.',
                'افتح اللينك ده خلال ساعة وعيّن كلمة مرور جديدة:',
                link,
                '',
                'لو ما طلبتش ده، تجاهل الإيميل وكلمة مرورك زي ما هي.',
              ].join('\n'),
            }),
          });
        } catch (err) {
          // ما نكشفش أي حاجة في الرد — الرد العام ثابت في كل الحالات.
          console.error('[saleh-api] تعذّر إرسال إيميل إعادة التعيين:', err);
        }
      }
    }
    return {
      ok: true,
      message: 'لو الإيميل ده مسجل عندنا، هيوصلك لينك إعادة تعيين كلمة المرور على بريدك خلال دقائق',
      emailConfigured,
    };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const user = await this.store.getUserByPasswordResetTokenHash(hashResetToken(dto.token.trim()));
    const expired =
      !user?.passwordResetExpiresAt || new Date(user.passwordResetExpiresAt).getTime() < Date.now();
    if (!user || expired) {
      throw new BadRequestException(
        'لينك إعادة التعيين غير صحيح أو انتهت صلاحيته — اطلب لينك جديد من صفحة نسيت كلمة المرور',
      );
    }
    await this.store.updateUser(user.id, {
      passwordHash: await hash(dto.newPassword, 10),
      passwordResetTokenHash: undefined,
      passwordResetExpiresAt: undefined,
    });
    return { ok: true, message: 'تم تعيين كلمة مرور جديدة — سجّل دخول بيها' };
  }

  issueSession(user: AuthUser): string {
    return sign({ sub: user.id, email: user.email }, this.secret(), {
      expiresIn: SESSION_MAX_AGE_SECONDS,
    });
  }

  sessionCookie(token: string, secure: boolean): string {
    const parts = [
      `${SESSION_COOKIE}=${token}`,
      'HttpOnly',
      'Path=/',
      `Max-Age=${SESSION_MAX_AGE_SECONDS}`,
      'SameSite=Lax',
    ];
    if (secure) parts.push('Secure');
    return parts.join('; ');
  }

  clearSessionCookie(secure: boolean): string {
    const parts = [`${SESSION_COOKIE}=`, 'HttpOnly', 'Path=/', 'Max-Age=0', 'SameSite=Lax'];
    if (secure) parts.push('Secure');
    return parts.join('; ');
  }

  /** يتحقق من كوكي الجلسة ويرجع اليوزر، أو null لو مفيش جلسة صالحة. */
  async userFromCookieHeader(cookieHeader: string | undefined): Promise<AuthUser | null> {
    if (!cookieHeader) return null;
    const token = cookieHeader
      .split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${SESSION_COOKIE}=`))
      ?.slice(SESSION_COOKIE.length + 1);
    if (!token) return null;
    try {
      const payload = verify(token, this.secret()) as { sub?: string };
      if (!payload.sub) return null;
      const user = await this.store.getUserById(payload.sub);
      return user ? toAuthUser(user) : null;
    } catch {
      return null;
    }
  }
}
