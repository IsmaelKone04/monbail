import { Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { NotificationFeed } from '@monbail/domain';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import type { RequestUser } from '../common/types/request-user.js';
import { NotificationsService } from './notifications.service.js';

@ApiTags('notifications')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @ApiOperation({ summary: 'Mon fil de notifications in-app' })
  feed(@CurrentUser() user: RequestUser): Promise<NotificationFeed> {
    return this.notifications.feed(user.id);
  }

  @Post('tout-lu')
  @ApiOperation({ summary: 'Marquer toutes mes notifications comme lues' })
  markAll(@CurrentUser() user: RequestUser): Promise<{ misAJour: number }> {
    return this.notifications.markAllRead(user.id);
  }

  @Post(':id/lu')
  @ApiOperation({ summary: 'Marquer une notification comme lue' })
  markOne(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<{ ok: true }> {
    return this.notifications.markRead(user.id, id);
  }
}
