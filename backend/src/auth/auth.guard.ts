import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  Inject,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { AuthUser } from '../store/types';
import { AuthService } from './auth.service';

export const IS_PUBLIC = 'isPublic';
/** مسار عام من غير جلسة (health / register / login / logout). */
export const Public = () => SetMetadata(IS_PUBLIC, true);

export type AuthedRequest = Request & { user?: AuthUser };

/** اليوزر المسجل من الجلسة — بياناته هي نطاق كل الاستعلامات (storeId = user.id). */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser => {
    return ctx.switchToHttp().getRequest<AuthedRequest>().user!;
  },
);

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(AuthService) private readonly auth: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;
    const request = context.switchToHttp().getRequest<AuthedRequest>();
    const user = await this.auth.userFromCookieHeader(request.headers.cookie);
    if (!user) {
      throw new UnauthorizedException('لازم تسجل دخول الأول عشان توصل لبيانات محلك');
    }
    request.user = user;
    return true;
  }
}
