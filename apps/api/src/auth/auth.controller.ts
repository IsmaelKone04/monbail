import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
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
import {
  ClientInfoParam,
  type ClientInfo,
} from '../common/decorators/client-info.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { Public } from '../common/decorators/public.decorator.js';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe.js';
import type { RequestUser } from '../common/types/request-user.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthService } from './auth.service.js';
import { toAuthUser } from './auth.util.js';
import { ChangePasswordDto, LoginDto, RefreshDto, RegisterDto } from './dto/auth.dto.js';
import { TokensService } from './tokens.service.js';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly tokens: TokensService,
    private readonly prisma: PrismaService,
  ) {}

  @Public()
  @Post('register')
  @ApiOperation({ summary: 'Créer un compte locataire ou propriétaire' })
  @ApiBody({ type: RegisterDto })
  register(
    @Body(new ZodValidationPipe(registerSchema)) dto: RegisterInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<AuthSession> {
    return this.auth.register(dto, ctx);
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  @ApiOperation({ summary: 'Se connecter (numéro de téléphone + mot de passe)' })
  @ApiBody({ type: LoginDto })
  login(
    @Body(new ZodValidationPipe(loginSchema)) dto: LoginInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<AuthSession> {
    return this.auth.login(dto, ctx);
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  @ApiOperation({ summary: 'Échanger un jeton de rafraîchissement contre une nouvelle session' })
  @ApiBody({ type: RefreshDto })
  refresh(
    @Body(new ZodValidationPipe(refreshSchema)) dto: RefreshInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<AuthTokens> {
    return this.auth.refresh(dto.refreshToken, ctx);
  }

  @Post('logout')
  @HttpCode(204)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Révoquer le jeton de rafraîchissement courant' })
  @ApiBody({ type: RefreshDto })
  async logout(
    @Body(new ZodValidationPipe(refreshSchema)) dto: RefreshInput,
  ): Promise<void> {
    await this.auth.logout(dto.refreshToken);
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
  ): Promise<void> {
    await this.auth.changePassword(current.id, dto);
  }
}
