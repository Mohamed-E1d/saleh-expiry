import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthController } from './auth/auth.controller';
import { AuthGuard } from './auth/auth.guard';
import { AuthService } from './auth/auth.service';
import { SalehController } from './saleh/saleh.controller';
import { SalehService } from './saleh/saleh.service';
import { MemoryRepository } from './store/memory.repository';
import { MongoRepository } from './store/mongo.repository';
import { STORE } from './store/types';

@Module({
  controllers: [SalehController, AuthController],
  providers: [
    SalehService,
    AuthService,
    // كل المسارات محتاجة جلسة ما عدا المعلّمة بـ @Public() (health/register/login/logout).
    { provide: APP_GUARD, useClass: AuthGuard },
    {
      provide: STORE,
      // MONGODB_URI موجود → MongoDB حقيقي بـ Mongoose.
      // مش موجود → memory-demo بحساب ديمو وبيانات تجريبية مزروعة (للايف المجاني).
      useFactory: () => {
        const uri = process.env.MONGODB_URI?.trim();
        return uri ? new MongoRepository(uri) : new MemoryRepository();
      },
    },
  ],
})
export class AppModule {}
