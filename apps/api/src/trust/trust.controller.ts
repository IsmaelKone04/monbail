import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole, type ModerationDashboard, type Transparence } from '@monbail/domain';
import { Public } from '../common/decorators/public.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { TrustService } from './trust.service.js';

@ApiTags('confiance')
@Controller()
export class TrustController {
  constructor(private readonly trust: TrustService) {}

  @Get('transparence')
  @Public()
  @ApiOperation({ summary: 'Statistiques publiques de la plateforme (agrégats arrondis)' })
  transparence(): Promise<Transparence> {
    return this.trust.transparence();
  }

  @Get('admin/tableau-de-bord')
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: '[Admin] Compteurs de la file de modération' })
  dashboard(): Promise<ModerationDashboard> {
    return this.trust.moderationDashboard();
  }
}
