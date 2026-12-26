import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import { Response } from 'express';

/** كل الأخطاء بترجع بصيغة واحدة بسيطة: { message: 'رسالة عربية واضحة' } */
@Catch()
export class ArabicExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    if (exception instanceof HttpException) {
      const body = exception.getResponse();
      const raw =
        typeof body === 'string' ? body : (body as { message?: string | string[] }).message;
      const message = Array.isArray(raw) ? raw.join('، ') : (raw ?? 'حدث خطأ غير متوقع');
      response.status(exception.getStatus()).json({ message });
      return;
    }
    console.error(exception);
    response
      .status(HttpStatus.INTERNAL_SERVER_ERROR)
      .json({ message: 'حدث خطأ في الخادم، حاول مرة أخرى' });
  }
}
