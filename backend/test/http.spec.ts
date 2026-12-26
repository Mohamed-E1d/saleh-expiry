import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.factory';

describe('HTTP API (/api/v1) مع الجلسات', () => {
  let app: INestApplication;
  let demoCookie: string;

  beforeAll(async () => {
    delete process.env.MONGODB_URI;
    delete process.env.RESEND_API_KEY;
    delete process.env.TELEGRAM_BOT_TOKEN;
    delete process.env.TELEGRAM_BOT_USERNAME;
    delete process.env.CRON_SECRET;
    app = await createApp();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /health عام وبيصرّح بوضع memory-demo', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    expect(res.body).toEqual({ ok: true, service: 'saleh-api', storage: 'memory-demo' });
  });

  it('من غير جلسة: 401 برسالة عربية', async () => {
    for (const path of ['/api/v1/dashboard', '/api/v1/products', '/api/v1/alerts', '/api/v1/auth/me']) {
      const res = await request(app.getHttpServer()).get(path).expect(401);
      expect(res.body.message).toMatch(/[\u0600-\u06FF]/);
    }
  });

  it('دخول حساب الديمو بيحط كوكي HttpOnly و /auth/me بيرجع المحل', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'demo@saleh.local', password: 'Demo123!' })
      .expect(201);
    expect(res.body.user.storeName).toBe('سوبر ماركت النور');
    const setCookie = res.headers['set-cookie'] as unknown as string[];
    expect(setCookie[0]).toContain('saleh_session=');
    expect(setCookie[0]).toContain('HttpOnly');
    demoCookie = setCookie[0].split(';')[0];

    const me = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', demoCookie)
      .expect(200);
    expect(me.body.user.email).toBe('demo@saleh.local');
  });

  it('بيانات دخول غلط: 401 برسالة عربية واحدة', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'demo@saleh.local', password: 'wrong-password' })
      .expect(401);
    expect(res.body.message).toBe('الإيميل أو كلمة المرور غير صحيحة');
  });

  it('تسجيل محل جديد: جلسة فورية وبيانات فاضية معزولة عن الديمو', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        storeName: 'مخزن الأمل',
        storeType: 'warehouse',
        email: 'amal@warehouse.local',
        password: 'secret123',
      })
      .expect(201);
    expect(res.body.user.storeType).toBe('warehouse');
    const cookie = (res.headers['set-cookie'] as unknown as string[])[0].split(';')[0];

    const dash = await request(app.getHttpServer())
      .get('/api/v1/dashboard')
      .set('Cookie', cookie)
      .expect(200);
    expect(dash.body.kpis).toMatchObject({ products: 0, batches: 0 });

    // نفس الإيميل مرة تانية → 409 عربي
    const dup = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        storeName: 'مخزن تاني',
        storeType: 'shop',
        email: 'amal@warehouse.local',
        password: 'secret123',
      })
      .expect(409);
    expect(dup.body.message).toContain('مسجل قبل كده');

    // باسورد قصير → validation عربي
    const short = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ storeName: 'محل', storeType: 'shop', email: 'x@y.local', password: '123' })
      .expect(400);
    expect(short.body.message).toContain('8 أحرف');
  });

  it('بيانات الديمو بالكوكي: داشبورد وتنبيهات وتقارير وإعدادات', async () => {
    const dash = await request(app.getHttpServer())
      .get('/api/v1/dashboard')
      .set('Cookie', demoCookie)
      .expect(200);
    expect(dash.body.kpis.products).toBeGreaterThan(0);
    expect(dash.body.chart14).toHaveLength(14);

    const alerts = await request(app.getHttpServer())
      .get('/api/v1/alerts')
      .set('Cookie', demoCookie)
      .expect(200);
    expect(alerts.body.length).toBeGreaterThan(0);

    const reports = await request(app.getHttpServer())
      .get('/api/v1/reports')
      .set('Cookie', demoCookie)
      .expect(200);
    expect(reports.body.byStatus).toHaveProperty('expired');

    const settings = await request(app.getHttpServer())
      .get('/api/v1/settings')
      .set('Cookie', demoCookie)
      .expect(200);
    expect(settings.body.alertDays).toEqual([7, 3, 1]);
    expect(settings.body).toMatchObject({
      telegramChatId: null,
      emailConfigured: false,
      telegramConfigured: false,
      telegramBotUsername: null,
      telegramConnectUrl: null,
    });
  });

  it('إيميل التنبيهات: outbox صريح queued_no_provider من غير تكرار', async () => {
    const send = await request(app.getHttpServer())
      .post('/api/v1/alerts/send-email')
      .set('Cookie', demoCookie)
      .expect(201);
    expect(send.body.status).toBe('queued_no_provider');
    expect(send.body.message).toContain('لسه ما اتبعتش');

    const outbox = await request(app.getHttpServer())
      .get('/api/v1/alerts/email-outbox')
      .set('Cookie', demoCookie)
      .expect(200);
    expect(outbox.body).toHaveLength(1);
    expect(outbox.body[0].to).toBe('demo@saleh.local');
    expect(outbox.body[0].status).toBe('queued_no_provider');
  });

  it('validation وبيع منتهي بيرجعوا {message} عربي', async () => {
    const invalid = await request(app.getHttpServer())
      .post('/api/v1/products')
      .set('Cookie', demoCookie)
      .send({ name: '' })
      .expect(400);
    expect(invalid.body.message).toMatch(/[\u0600-\u06FF]/);

    const batches = await request(app.getHttpServer())
      .get('/api/v1/batches?status=expired')
      .set('Cookie', demoCookie)
      .expect(200);
    const res = await request(app.getHttpServer())
      .post(`/api/v1/batches/${batches.body[0].id}/movements`)
      .set('Cookie', demoCookie)
      .send({ type: 'sale', qty: 1 })
      .expect(400);
    expect(res.body.message).toContain('منتهية');
  });

  it('تسجيل الخروج بيمسح الكوكي', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .set('Cookie', demoCookie)
      .expect(201);
    expect((res.headers['set-cookie'] as unknown as string[])[0]).toContain('Max-Age=0');
  });
});
