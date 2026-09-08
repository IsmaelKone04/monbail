import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  forgotPasswordSchema,
  resetPasswordSchema,
  verifyResetOtpSchema,
  type ForgotPasswordInput,
  type ResetPasswordInput,
  type VerifyResetOtpInput,
} from '@monbail/domain';
import { ClientInfoParam, type ClientInfo } from '../common/decorators/client-info.decorator.js';
import { Public } from '../common/decorators/public.decorator.js';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe.js';
import { ForgotPasswordDto, ResetPasswordDto, VerifyResetOtpDto } from './dto/password-reset.dto.js';
import { PasswordResetService } from './password-reset.service.js';

const REPONSE_GENERIQUE = {
  message:
    'Si un compte correspond à ce numéro, les instructions de réinitialisation viennent d’être envoyées.',
};

@ApiTags('auth')
@Controller('auth/mot-de-passe')
export class PasswordResetController {
  constructor(private readonly service: PasswordResetService) {}

  @Public()
  @Throttle({ default: { limit: 5, ttl: 900_000 } })
  @Post('oublie')
  @HttpCode(202)
  @ApiOperation({ summary: 'Demander la réinitialisation de son mot de passe (SMS ou e-mail)' })
  @ApiBody({ type: ForgotPasswordDto })
  async oublie(
    @Body(new ZodValidationPipe(forgotPasswordSchema)) dto: ForgotPasswordInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<{ message: string }> {
    await this.service.demander(dto, ctx);
    return REPONSE_GENERIQUE;
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 900_000 } })
  @Post('otp')
  @HttpCode(200)
  @ApiOperation({ summary: 'Vérifier le code reçu par SMS et obtenir un jeton de réinitialisation' })
  @ApiBody({ type: VerifyResetOtpDto })
  async otp(
    @Body(new ZodValidationPipe(verifyResetOtpSchema)) dto: VerifyResetOtpInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<{ resetToken: string }> {
    return this.service.verifierOtp(dto, ctx);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 900_000 } })
  @Post('reinitialiser')
  @HttpCode(204)
  @ApiOperation({ summary: 'Définir un nouveau mot de passe à partir du jeton de réinitialisation' })
  @ApiBody({ type: ResetPasswordDto })
  async reinitialiser(
    @Body(new ZodValidationPipe(resetPasswordSchema)) dto: ResetPasswordInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<void> {
    await this.service.reinitialiser(dto, ctx);
  }
}
