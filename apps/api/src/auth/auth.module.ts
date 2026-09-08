import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { CsrfGuard } from './csrf.guard.js';
import { LoginAttemptService } from './login-attempt.service.js';
import { PasswordResetController } from './password-reset.controller.js';
import { PasswordResetService } from './password-reset.service.js';
import { SessionCookieService } from './session-cookie.service.js';
import { JwtStrategy } from './strategies/jwt.strategy.js';
import { TokensService } from './tokens.service.js';

@Module({
  imports: [PassportModule, JwtModule.register({}), NotificationsModule],
  controllers: [AuthController, PasswordResetController],
  providers: [
    AuthService,
    TokensService,
    JwtStrategy,
    LoginAttemptService,
    PasswordResetService,
    SessionCookieService,
    CsrfGuard,
  ],
  exports: [TokensService],
})
export class AuthModule {}
