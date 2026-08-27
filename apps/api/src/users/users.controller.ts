import { Body, Controller, Get, Param, ParseUUIDPipe, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  updateProfileSchema,
  type Account,
  type PublicUser,
  type UpdateProfileInput,
} from '@monbail/domain';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe.js';
import type { RequestUser } from '../common/types/request-user.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';
import { UsersService } from './users.service.js';

@ApiTags('users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get('me')
  @ApiOperation({ summary: 'Mon compte (identité, réputation, état KYC)' })
  me(@CurrentUser() user: RequestUser): Promise<Account> {
    return this.users.getAccount(user.id);
  }

  @Patch('me')
  @ApiOperation({ summary: 'Mettre à jour mon nom / mon e-mail' })
  @ApiBody({ type: UpdateProfileDto })
  updateMe(
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(updateProfileSchema)) dto: UpdateProfileInput,
  ): Promise<Account> {
    return this.users.updateProfile(user.id, dto);
  }

  @Get(':id')
  @ApiOperation({ summary: "Profil public d'un utilisateur (sans coordonnées)" })
  publicProfile(@Param('id', ParseUUIDPipe) id: string): Promise<PublicUser> {
    return this.users.getPublicProfile(id);
  }
}
