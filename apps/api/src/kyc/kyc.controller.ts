import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  UserRole,
  kycDecisionSchema,
  kycSubmitSchema,
  type KycDecisionInput,
  type KycDossier,
  type KycSubmitInput,
} from '@monbail/domain';
import {
  ClientInfoParam,
  type ClientInfo,
} from '../common/decorators/client-info.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe.js';
import type { RequestUser } from '../common/types/request-user.js';
import { KycDecisionDto, KycSubmitDto } from './dto/kyc.dto.js';
import { KycService } from './kyc.service.js';

@ApiTags('kyc')
@ApiBearerAuth()
@Controller('kyc')
export class KycController {
  constructor(private readonly kyc: KycService) {}

  @Get('me')
  @ApiOperation({ summary: 'Mon dossier de vérification d’identité' })
  myDossier(@CurrentUser() user: RequestUser): Promise<KycDossier> {
    return this.kyc.getOwnDossier(user.id);
  }

  @Post('submit')
  @ApiOperation({ summary: 'Soumettre ses pièces + compte Mobile Money pour vérification' })
  @ApiBody({ type: KycSubmitDto })
  submit(
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(kycSubmitSchema)) dto: KycSubmitInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<KycDossier> {
    return this.kyc.submit(user.id, dto, ctx);
  }

  @Get('pending')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: '[Admin] Dossiers KYC en attente de décision' })
  pending(): Promise<unknown> {
    return this.kyc.listPending();
  }

  @Get(':userId')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: '[Admin] Détail d’un dossier KYC (URLs de lecture signées)' })
  adminDossier(@Param('userId', ParseUUIDPipe) userId: string): Promise<KycDossier> {
    return this.kyc.adminGetDossier(userId);
  }

  @Post('decisions')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: '[Admin] Valider ou rejeter un dossier KYC' })
  @ApiBody({ type: KycDecisionDto })
  decide(
    @CurrentUser() admin: RequestUser,
    @Body(new ZodValidationPipe(kycDecisionSchema)) dto: KycDecisionInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<KycDossier> {
    return this.kyc.decide(admin.id, dto, ctx);
  }
}
