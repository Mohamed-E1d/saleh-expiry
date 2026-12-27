import { validateBody } from '../common/validate-body';
import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Inject,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { timingSafeEqual } from 'crypto';
import { Response } from 'express';
import { CurrentUser, Public } from '../auth/auth.guard';
import { AuthUser } from '../store/types';
import {
  CreateBatchDto,
  CreateMovementDto,
  CreateProductDto,
  MuteBatchAlertsDto,
  OfferDto,
  PushSubscribeDto,
  PushUnsubscribeDto,
  SellProductDto,
  UpdateBatchDto,
  UpdateProductDto,
  UpdateSettingsDto,
  UploadImageDto,
} from './dto';
import { SalehService } from './saleh.service';

/**
 * كل المسارات هنا (ما عدا health وwebhook تيليجرام والكرون) محتاجة جلسة،
 * وبياناتها scoped بـ storeId بتاع اليوزر المسجل — كل محل بيشوف بياناته هو بس.
 */
@Controller()
export class SalehController {
  constructor(@Inject(SalehService) private readonly service: SalehService) {}

  @Public()
  @Get('health')
  health() {
    return this.service.health();
  }

  @Get('dashboard')
  dashboard(@CurrentUser() user: AuthUser) {
    return this.service.dashboard(user.id);
  }

  @Get('products')
  listProducts(
    @CurrentUser() user: AuthUser,
    @Query('q') q?: string,
    @Query('category') category?: string,
  ) {
    return this.service.listProducts(user.id, q, category);
  }

  @Post('products')
  createProduct(@CurrentUser() user: AuthUser, @Body(validateBody(CreateProductDto)) dto: CreateProductDto) {
    return this.service.createProduct(user.id, dto);
  }

  @Patch('products/:id')
  updateProduct(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body(validateBody(UpdateProductDto)) dto: UpdateProductDto) {
    return this.service.updateProduct(user.id, id, dto);
  }

  @Delete('products/:id')
  deleteProduct(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.deleteProduct(user.id, id);
  }

  /** بيع منتج بخصم FEFO تلقائي من أقرب الدفعات انتهاءً. */
  @Post('products/:id/sell')
  sellProduct(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body(validateBody(SellProductDto)) dto: SellProductDto) {
    return this.service.sellProduct(user.id, id, dto);
  }

  @Get('batches')
  listBatches(
    @CurrentUser() user: AuthUser,
    @Query('status') status?: string,
    @Query('q') q?: string,
  ) {
    return this.service.listBatches(user.id, status ?? 'all', q);
  }

  @Post('batches')
  createBatch(@CurrentUser() user: AuthUser, @Body(validateBody(CreateBatchDto)) dto: CreateBatchDto) {
    return this.service.createBatch(user.id, dto);
  }

  @Patch('batches/:id')
  updateBatch(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body(validateBody(UpdateBatchDto)) dto: UpdateBatchDto) {
    return this.service.updateBatch(user.id, id, dto);
  }

  @Delete('batches/:id')
  deleteBatch(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.deleteBatch(user.id, id);
  }

  /** كتم/فك كتم تنبيهات دفعة واحدة. */
  @Patch('batches/:id/alerts')
  setBatchAlertsMuted(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(validateBody(MuteBatchAlertsDto)) dto: MuteBatchAlertsDto,
  ) {
    return this.service.setBatchAlertsMuted(user.id, id, dto.muted);
  }

  @Post('batches/:id/movements')
  createMovement(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(validateBody(CreateMovementDto)) dto: CreateMovementDto,
  ) {
    return this.service.createMovement(user.id, id, dto);
  }

  @Post('batches/:id/offer')
  setOffer(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body(validateBody(OfferDto)) dto: OfferDto) {
    return this.service.setOffer(user.id, id, dto);
  }

  /** إلغاء عرض الخصم من دفعة. */
  @Delete('batches/:id/offer')
  removeOffer(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.removeOffer(user.id, id);
  }

  /** سجل الحركات — الأحدث أولًا، فلاتر: type/q/from/to. */
  @Get('movements')
  listMovements(
    @CurrentUser() user: AuthUser,
    @Query('type') type?: string,
    @Query('q') q?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.service.listMovements(user.id, { type, q, from, to });
  }

  @Get('movements/export.csv')
  async exportMovementsCsv(
    @CurrentUser() user: AuthUser,
    @Query('type') type: string | undefined,
    @Query('q') q: string | undefined,
    @Query('from') from: string | undefined,
    @Query('to') to: string | undefined,
    @Res() res: Response,
  ) {
    const csv = await this.service.movementsCsv(user.id, { type, q, from, to });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="movements.csv"');
    res.send(csv);
  }

  /** قراءة التنبيهات بس — من غير أي إرسال أو تسجيل. */
  @Get('alerts')
  alerts(@CurrentUser() user: AuthUser) {
    return this.service.alerts(user);
  }

  /** الدفعات المكتومة تنبيهاتها — لفك الكتم. */
  @Get('alerts/muted')
  mutedAlerts(@CurrentUser() user: AuthUser) {
    return this.service.mutedAlerts(user);
  }

  /** سجل الإرسال الموحّد (إيميل + تيليجرام). */
  @Get('alerts/deliveries')
  deliveries(@CurrentUser() user: AuthUser) {
    return this.service.deliveries(user.id);
  }

  @Get('alerts/email-outbox')
  emailOutbox(@CurrentUser() user: AuthUser) {
    return this.service.emailOutbox(user.id);
  }

  @Post('alerts/send-email')
  sendAlertEmail(@CurrentUser() user: AuthUser) {
    return this.service.sendAlertEmail(user);
  }

  @Post('alerts/send-telegram')
  sendAlertTelegram(@CurrentUser() user: AuthUser) {
    return this.service.sendAlertTelegram(user);
  }

  @Post('alerts/test-email')
  testEmail(@CurrentUser() user: AuthUser) {
    return this.service.testEmail(user);
  }

  @Post('alerts/test-telegram')
  testTelegram(@CurrentUser() user: AuthUser) {
    return this.service.testTelegram(user);
  }

  /** اشتراك الجهاز الحالي في تنبيهات التطبيق (Web Push). */
  @Post('alerts/push/subscribe')
  subscribePush(
    @CurrentUser() user: AuthUser,
    @Body(validateBody(PushSubscribeDto)) dto: PushSubscribeDto,
  ) {
    return this.service.subscribePush(user, dto);
  }

  @Post('alerts/push/unsubscribe')
  unsubscribePush(
    @CurrentUser() user: AuthUser,
    @Body(validateBody(PushUnsubscribeDto)) dto: PushUnsubscribeDto,
  ) {
    return this.service.unsubscribePush(user, dto);
  }

  @Post('alerts/send-push')
  sendAlertPush(@CurrentUser() user: AuthUser) {
    return this.service.sendAlertPush(user);
  }

  @Post('alerts/test-push')
  testPush(@CurrentUser() user: AuthUser) {
    return this.service.testPush(user);
  }

  /** Webhook تيليجرام لربط الشات بالمحل عبر /start <storeId> — عام وبيرجع {ok:true} دايمًا. */
  @Public()
  @Post('telegram/webhook')
  telegramWebhook(@Body() body: unknown) {
    return this.service.telegramWebhook(body);
  }

  private assertCronSecret(authorization?: string) {
    const secret = process.env.CRON_SECRET?.trim();
    if (!secret) return;
    const provided = authorization?.startsWith('Bearer ') ? authorization.slice(7) : '';
    const a = Buffer.from(provided);
    const b = Buffer.from(secret);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new UnauthorizedException('غير مصرح — سر الكرون غير صحيح');
    }
  }

  /** كرون التنبيهات اليومي (Vercel Cron بينده GET مع Authorization: Bearer CRON_SECRET). */
  @Public()
  @Get('cron/alerts')
  cronAlertsGet(@Headers('authorization') authorization?: string) {
    this.assertCronSecret(authorization);
    return this.service.cronAlerts();
  }

  @Public()
  @Post('cron/alerts')
  cronAlertsPost(@Headers('authorization') authorization?: string) {
    this.assertCronSecret(authorization);
    return this.service.cronAlerts();
  }

  @Get('reports')
  reports(
    @CurrentUser() user: AuthUser,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.service.reports(user.id, { from, to });
  }

  @Get('settings')
  getSettings(@CurrentUser() user: AuthUser) {
    return this.service.getSettings(user.id);
  }

  @Put('settings')
  updateSettings(@CurrentUser() user: AuthUser, @Body(validateBody(UpdateSettingsDto)) dto: UpdateSettingsDto) {
    return this.service.updateSettings(user.id, dto);
  }

  /** رفع صورة منتج مباشرة (dataUrl) — بيرجع {id, url} والرابط بيتحط في Product.imageUrl. */
  @Post('uploads/image')
  uploadImage(@CurrentUser() user: AuthUser, @Body(validateBody(UploadImageDto)) dto: UploadImageDto) {
    return this.service.uploadImage(user.id, dto);
  }

  /** الصورة المرفوعة — جلسة مطلوبة وscoped بالمحل، كاش خاص طويل. */
  @Get('images/:id')
  async getImage(@CurrentUser() user: AuthUser, @Param('id') id: string, @Res() res: Response) {
    const image = await this.service.getImage(user.id, id);
    const buffer = Buffer.from(image.dataBase64, 'base64');
    res.setHeader('Content-Type', image.contentType);
    res.setHeader('Content-Length', String(buffer.length));
    res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
    res.send(buffer);
  }
}
