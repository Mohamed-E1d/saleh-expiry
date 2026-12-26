import { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter } from '@nestjs/platform-express';
import express, { Express } from 'express';
import { AppModule } from './app.module';
import { ArabicExceptionFilter } from './common/http-exception.filter';

/** إنشاء تطبيق Nest — مشترك بين التشغيل المحلي (main.ts) و Vercel serverless (api/index.ts). */
export async function createApp(server?: Express): Promise<INestApplication> {
  // bodyParser الافتراضي بتاع Nest حدّه 100kb — رفع صورة منتج (dataUrl لحد ~2MB) محتاج حد أكبر.
  const app = server
    ? await NestFactory.create(AppModule, new ExpressAdapter(server), {
        logger: false,
        bodyParser: false,
      })
    : await NestFactory.create(AppModule, { bodyParser: false });
  app.use(express.json({ limit: '3mb' }));
  app.use(express.urlencoded({ extended: true, limit: '3mb' }));
  app.setGlobalPrefix('api/v1');
  app.enableCors({ origin: true, credentials: true });
  // الـ validation صريح لكل endpoint عبر validateBody (class-validator).
  app.useGlobalFilters(new ArabicExceptionFilter());
  return app;
}

export function createExpressServer(): Express {
  return express();
}
