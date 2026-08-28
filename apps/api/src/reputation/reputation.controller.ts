import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole, ScoreEventReason, type ScoreDetailView } from '@monbail/domain';
import { z } from 'zod';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe.js';
import type { RequestUser } from '../common/types/request-user.js';
import { ScoreService } from './score.service.js';

const ajustementSchema = z.object({
  delta: z.number().int().min(-50).max(50),
  note: z.string().trim().min(5).max(500),
});

@ApiTags('monbail Score')
@ApiBearerAuth()
@Controller()
export class ReputationController {
  constructor(private readonly score: ScoreService) {}

  @Get('compte/score')
  @ApiOperation({ summary: 'Mon monbail Score et son détail' })
  mine(@CurrentUser() user: RequestUser): Promise<ScoreDetailView> {
    return this.score.detail(user.id);
  }

  @Get('admin/score/:userId')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: '[Admin] Score détaillé d’un compte' })
  forUser(@Param('userId', ParseUUIDPipe) userId: string): Promise<ScoreDetailView> {
    return this.score.detail(userId);
  }

  @Post('admin/score/:userId/ajustement')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: '[Admin] Ajustement manuel du score (tracé)' })
  async adjust(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body(new ZodValidationPipe(ajustementSchema)) dto: z.infer<typeof ajustementSchema>,
  ): Promise<ScoreDetailView> {
    await this.score.record(
      userId,
      ScoreEventReason.AJUSTEMENT_ADMIN,
      `ajustement:${Date.now()}`,
      dto.delta,
      dto.note,
    );
    return this.score.detail(userId);
  }
}
