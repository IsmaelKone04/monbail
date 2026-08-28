import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import {
  changePasswordSchema,
  loginSchema,
  refreshSchema,
  registerSchema,
  type AuthSession,
  type AuthTokens,
  type AuthUser,
  type ChangePasswordInput,
  type LoginInput,
  type RefreshInput,
  type RegisterInput,
} from '@monbail/domain';
import { ClientInfoParam, type ClientInfo } from '../common/decorators/client-info.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { Public } from '../common/decorators/public.decorator.js';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe.js';
import type { RequestUser } from '../common/types/request-user.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthService } from './auth.service.js';
import { toAuthUser } from './auth.util.js';
import { CsrfGuard } from './csrf.guard.js';
import { ChangePasswordDto, LoginDto, RefreshDto, RegisterDto } from './dto/auth.dto.js';
import { SessionCookieService } from './session-cookie.service.js';
import { TokensService } from './tokens.service.js';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly tokens: TokensService,
    private readonly prisma: PrismaService,
    private readonly cookies: SessionCookieService,
  ) {}

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('register')
  @ApiOperation({ summary: 'Créer un compte locataire ou propriétaire' })
  @ApiBody({ type: RegisterDto })
  async register(
    @Body(new ZodValidationPipe(registerSchema)) dto: RegisterInput,
    @ClientInfoParam() ctx: ClientInfo,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthSession> {
    const session = await this.auth.register(dto, ctx);
    this.openWebSession(res, session.tokens.refreshToken);
    return session;
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('login')
  @HttpCode(200)
  @ApiOperation({ summary: 'Se connecter (numéro de téléphone + mot de passe)' })
  @ApiBody({ type: LoginDto })
  async login(
    @Body(new ZodValidationPipe(loginSchema)) dto: LoginInput,
    @ClientInfoParam() ctx: ClientInfo,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthSession> {
    const session = await this.auth.login(dto, ctx);
    this.openWebSession(res, session.tokens.refreshToken);
    return session;
  }

  @Public()
  @Get('csrf')
  @ApiOperation({ summary: 'Obtenir un jeton anti-CSRF (double soumission) pour le web' })
  csrf(@Res({ passthrough: true }) res: Response): { csrfToken: string } {
    return { csrfToken: this.cookies.issueCsrf(res) };
  }

  @Public()
  @UseGuards(CsrfGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('refresh')
  @HttpCode(200)
  @ApiOperation({ summary: 'Échanger un jeton de rafraîchissement contre une nouvelle session' })
  @ApiBody({ type: RefreshDto })
  async refresh(
    @Body(new ZodValidationPipe(refreshSchema)) dto: RefreshInput,
    @ClientInfoParam() ctx: ClientInfo,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthTokens> {
    const token = dto.refreshToken ?? this.cookies.readRefresh(req);
    if (!token) throw new UnauthorizedException('Jeton de rafraîchissement absent');

    const tokens = await this.auth.refresh(token, ctx);
    if (this.cookies.usesCookieAuth(req)) {
      this.openWebSession(res, tokens.refreshToken);
    }
    return tokens;
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Révoquer le jeton de rafraîchissement courant' })
  @ApiBody({ type: RefreshDto })
  async logout(
    @Body(new ZodValidationPipe(refreshSchema)) dto: RefreshInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    const token = dto.refreshToken ?? this.cookies.readRefresh(req);
    if (token) await this.auth.logout(token);
    this.cookies.clearRefresh(res);
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Identité de l’utilisateur authentifié' })
  async me(@CurrentUser() current: RequestUser): Promise<AuthUser> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: current.id } });
    const organisationId = await this.tokens.resolveOrganisationId(user.id);
    return toAuthUser(user, organisationId);
  }

  @Post('change-password')
  @HttpCode(204)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Changer son mot de passe (révoque toutes les sessions)' })
  @ApiBody({ type: ChangePasswordDto })
  async changePassword(
    @CurrentUser() current: RequestUser,
    @Body(new ZodValidationPipe(changePasswordSchema)) dto: ChangePasswordInput,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.auth.changePassword(current.id, dto);
    this.cookies.clearRefresh(res);
  }

  /** Pose le cookie de session web + un jeton anti-CSRF frais. */
  private openWebSession(res: Response, refreshToken: string): void {
    this.cookies.setRefresh(res, refreshToken);
    this.cookies.issueCsrf(res);
  }
}
