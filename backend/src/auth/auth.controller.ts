import { validateBody } from '../common/validate-body';
import { Body, Controller, Get, Inject, Patch, Post, Req, Res } from '@nestjs/common';
import { Request, Response } from 'express';
import { AuthUser } from '../store/types';
import { AuthService } from './auth.service';
import { CurrentUser, Public } from './auth.guard';
import {
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  ResetPasswordDto,
  UpdateAccountDto,
} from './dto';

const isSecure = (req: Request) =>
  req.secure || req.headers['x-forwarded-proto'] === 'https' || process.env.NODE_ENV === 'production';

@Controller('auth')
export class AuthController {
  constructor(@Inject(AuthService) private readonly auth: AuthService) {}

  private withSession(user: AuthUser, req: Request, res: Response) {
    res.setHeader('Set-Cookie', this.auth.sessionCookie(this.auth.issueSession(user), isSecure(req)));
    return { user };
  }

  @Public()
  @Post('register')
  async register(@Body(validateBody(RegisterDto)) dto: RegisterDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const user = await this.auth.register(dto);
    return this.withSession(user, req, res);
  }

  @Public()
  @Post('login')
  async login(@Body(validateBody(LoginDto)) dto: LoginDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const user = await this.auth.login(dto);
    return this.withSession(user, req, res);
  }

  @Public()
  @Post('logout')
  logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    res.setHeader('Set-Cookie', this.auth.clearSessionCookie(isSecure(req)));
    return { ok: true, message: 'تم تسجيل الخروج' };
  }

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return { user };
  }

  @Patch('account')
  async updateAccount(@CurrentUser() user: AuthUser, @Body(validateBody(UpdateAccountDto)) dto: UpdateAccountDto) {
    return { user: await this.auth.updateAccount(user.id, dto) };
  }

  @Post('change-password')
  changePassword(@CurrentUser() user: AuthUser, @Body(validateBody(ChangePasswordDto)) dto: ChangePasswordDto) {
    return this.auth.changePassword(user.id, dto);
  }

  /** رد عام دايمًا — التوكن بيتبعت على الإيميل بس وما بيرجعش في الرد أبدًا. */
  @Public()
  @Post('forgot-password')
  forgotPassword(@Body(validateBody(ForgotPasswordDto)) dto: ForgotPasswordDto) {
    return this.auth.forgotPassword(dto);
  }

  @Public()
  @Post('reset-password')
  resetPassword(@Body(validateBody(ResetPasswordDto)) dto: ResetPasswordDto) {
    return this.auth.resetPassword(dto);
  }
}
