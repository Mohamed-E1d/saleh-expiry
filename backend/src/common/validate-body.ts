import { Type, ValidationPipe } from '@nestjs/common';

/**
 * Validation صريح بنوع الـ DTO — مش معتمد على decorator metadata،
 * فبيشتغل بنفس الشكل في البناء والاختبارات والـ serverless.
 * الاستخدام: @Body(validateBody(CreateProductDto)) dto: CreateProductDto
 */
export const validateBody = (type: Type<unknown>) =>
  new ValidationPipe({ whitelist: true, forbidNonWhitelisted: false, transform: true, expectedType: type });
