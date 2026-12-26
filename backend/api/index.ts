import 'reflect-metadata';
import { Request, Response } from 'express';
import { createApp, createExpressServer } from '../src/app.factory';

/**
 * مدخل Vercel serverless: بيهيّئ تطبيق Nest مرة واحدة ويعيد استخدامه
 * في الاستدعاءات التالية على نفس الـ instance.
 */
const server = createExpressServer();
let ready: Promise<void> | null = null;

function init(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      const app = await createApp(server);
      await app.init();
    })().catch((err) => {
      ready = null;
      throw err;
    });
  }
  return ready;
}

export default async function handler(req: Request, res: Response) {
  await init();
  server(req, res);
}
