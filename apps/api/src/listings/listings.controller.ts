import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  createListingSchema,
  listingReportSchema,
  searchListingsSchema,
  updateListingSchema,
  type CreateListingInput,
  type Listing,
  type ListingPage,
  type ListingReportInput,
  type MyListing,
  type SearchListingsInput,
  type UpdateListingInput,
} from '@monbail/domain';
import { ClientInfoParam, type ClientInfo } from '../common/decorators/client-info.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { Public } from '../common/decorators/public.decorator.js';
import { RequireKyc } from '../common/decorators/require-kyc.decorator.js';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe.js';
import type { RequestUser } from '../common/types/request-user.js';
import { CreateListingDto, ListingReportDto, UpdateListingDto } from './dto/listing.dto.js';
import { ListingsService } from './listings.service.js';

@ApiTags('annonces')
@Controller('listings')
export class ListingsController {
  constructor(private readonly listings: ListingsService) {}

  @Get()
  @Public()
  @ApiOperation({ summary: 'Rechercher des annonces publiées (filtres + budget ± 10 %)' })
  search(
    @Query(new ZodValidationPipe(searchListingsSchema)) query: SearchListingsInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<ListingPage> {
    return this.listings.search(query, ctx);
  }

  @Get('mine')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Mes annonces (tous statuts)' })
  mine(@CurrentUser() user: RequestUser): Promise<MyListing[]> {
    return this.listings.listMine(user.id);
  }

  @Get('mine/:id')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Détail d’une de mes annonces' })
  mineOne(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<MyListing> {
    return this.listings.getMine(user.id, id);
  }

  @Post()
  @RequireKyc()
  @ApiBearerAuth()
  @ApiBody({ type: CreateListingDto })
  @ApiOperation({ summary: 'Publier une annonce (passe en modération)' })
  create(
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(createListingSchema)) dto: CreateListingInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<MyListing> {
    return this.listings.create(user.id, dto, ctx);
  }

  @Patch(':id')
  @ApiBearerAuth()
  @ApiBody({ type: UpdateListingDto })
  @ApiOperation({ summary: 'Modifier une annonce (états modifiables uniquement)' })
  update(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateListingSchema)) dto: UpdateListingInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<MyListing> {
    return this.listings.update(user.id, id, dto, ctx);
  }

  @Post(':id/resoumettre')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Re-soumettre une annonce rejetée ou suspendue' })
  resubmit(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<MyListing> {
    return this.listings.resubmit(user.id, id, ctx);
  }

  @Post(':id/retirer')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Retirer une annonce' })
  withdraw(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<MyListing> {
    return this.listings.withdraw(user.id, id, ctx);
  }

  @Post(':id/signalements')
  @ApiBearerAuth()
  @ApiBody({ type: ListingReportDto })
  @ApiOperation({ summary: 'Signaler une annonce (bien en litige, photos volées…)' })
  report(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(listingReportSchema)) dto: ListingReportInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<{ recu: true }> {
    return this.listings.report(user.id, id, dto, ctx);
  }

  @Get(':id')
  @Public()
  @ApiOperation({ summary: 'Détail public d’une annonce' })
  detail(@Param('id', ParseUUIDPipe) id: string): Promise<Listing> {
    return this.listings.getPublic(id);
  }
}
