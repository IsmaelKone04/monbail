import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { geoResolveSchema, type GeoResolveInput, type GeoResolveResult } from '@monbail/domain';
import { ClientInfoParam, type ClientInfo } from '../common/decorators/client-info.decorator.js';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe.js';
import { GeoResolveDto } from './dto/geo.dto.js';
import { GeoService } from './geo.service.js';

@ApiTags('géolocalisation')
@Controller('geo')
export class GeoController {
  constructor(private readonly geo: GeoService) {}

  @Post('resoudre')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Convertir un lien Google Maps (ou des coordonnées collées) en position GPS',
  })
  @ApiBody({ type: GeoResolveDto })
  resoudre(
    @Body(new ZodValidationPipe(geoResolveSchema)) dto: GeoResolveInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<GeoResolveResult> {
    return this.geo.resoudre(dto, ctx);
  }
}
