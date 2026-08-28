import { Body, Controller, Delete, Get, Param, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  UserRole,
  helpArticleUpsertSchema,
  type HelpArticle,
  type HelpArticleListItem,
  type HelpArticleUpsertInput,
} from '@monbail/domain';
import { Public } from '../common/decorators/public.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe.js';
import { HelpService } from './help.service.js';

@ApiTags('centre d’aide')
@Controller('aide')
export class HelpController {
  constructor(private readonly help: HelpService) {}

  @Get()
  @Public()
  @ApiOperation({ summary: 'Articles du centre d’aide (publiés)' })
  list(): Promise<HelpArticleListItem[]> {
    return this.help.listPublic();
  }

  @Get(':slug')
  @Public()
  @ApiOperation({ summary: 'Un article du centre d’aide' })
  get(@Param('slug') slug: string): Promise<HelpArticle> {
    return this.help.getPublic(slug);
  }
}

@ApiTags('centre d’aide')
@ApiBearerAuth()
@Roles(UserRole.ADMIN)
@Controller('admin/aide')
export class AdminHelpController {
  constructor(private readonly help: HelpService) {}

  @Get()
  @ApiOperation({ summary: '[Admin] Tous les articles, publiés ou non' })
  list(): Promise<HelpArticleListItem[]> {
    return this.help.listAll();
  }

  @Put()
  @ApiOperation({ summary: '[Admin] Créer ou mettre à jour un article (clé = slug)' })
  upsert(
    @Body(new ZodValidationPipe(helpArticleUpsertSchema)) dto: HelpArticleUpsertInput,
  ): Promise<HelpArticle> {
    return this.help.upsert(dto);
  }

  @Delete(':slug')
  @ApiOperation({ summary: '[Admin] Supprimer un article' })
  remove(@Param('slug') slug: string): Promise<{ supprime: true }> {
    return this.help.remove(slug);
  }
}
