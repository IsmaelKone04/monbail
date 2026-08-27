import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  UserRole,
  listingModerationSchema,
  type ListingModerationInput,
  type ListingModerationRow,
  type ListingModerationView,
} from '@monbail/domain';
import { ClientInfoParam, type ClientInfo } from '../common/decorators/client-info.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe.js';
import type { RequestUser } from '../common/types/request-user.js';
import { ListingModerationDto } from './dto/listing.dto.js';
import { ListingsService } from './listings.service.js';

@ApiTags('annonces')
@ApiBearerAuth()
@Roles(UserRole.ADMIN)
@Controller('admin/listings')
export class AdminListingsController {
  constructor(private readonly listings: ListingsService) {}

  @Get('pending')
  @ApiOperation({ summary: '[Admin] Annonces en attente de modération' })
  pending(): Promise<ListingModerationRow[]> {
    return this.listings.listPending();
  }

  @Get(':id')
  @ApiOperation({ summary: '[Admin] Détail de modération (photos originales, rattachements, KYC)' })
  detail(@Param('id', ParseUUIDPipe) id: string): Promise<ListingModerationView> {
    return this.listings.adminGet(id);
  }

  @Post(':id/moderation')
  @ApiBody({ type: ListingModerationDto })
  @ApiOperation({ summary: '[Admin] Publier, rejeter ou suspendre une annonce' })
  moderate(
    @CurrentUser() admin: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(listingModerationSchema)) dto: ListingModerationInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<ListingModerationView> {
    return this.listings.moderate(admin.id, id, dto, ctx);
  }
}
