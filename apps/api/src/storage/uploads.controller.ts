import { Body, Controller, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { uploadSignSchema, type UploadSignInput, type UploadTicket } from '@monbail/domain';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe.js';
import type { RequestUser } from '../common/types/request-user.js';
import { UploadSignDto } from './dto/upload-sign.dto.js';
import { StorageService } from './storage.service.js';

@ApiTags('uploads')
@ApiBearerAuth()
@Controller('uploads')
export class UploadsController {
  constructor(private readonly storage: StorageService) {}

  @Post('sign')
  @ApiOperation({
    summary: 'Obtenir une URL signée pour téléverser une pièce vers le stockage objet',
  })
  @ApiBody({ type: UploadSignDto })
  sign(
    @Body(new ZodValidationPipe(uploadSignSchema)) dto: UploadSignInput,
    @CurrentUser() user: RequestUser,
  ): Promise<UploadTicket> {
    return this.storage.createUploadTicket(dto, user.id);
  }
}
