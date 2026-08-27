import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { NotificationChannel, Prisma } from '@prisma/client';
import type { NotificationFeed } from '@monbail/domain';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Crée une notification. Best-effort : un échec ne fait jamais échouer
   * l'action métier qui la déclenche.
   */
  async push(
    userId: string,
    template: string,
    payload: Prisma.InputJsonValue = {},
    channel: NotificationChannel = 'IN_APP',
  ): Promise<void> {
    try {
      await this.prisma.notification.create({ data: { userId, channel, template, payload } });
    } catch (e) {
      this.logger.warn(`Notification ${template} non créée : ${(e as Error).message}`);
    }
  }

  async feed(userId: string, limit = 50): Promise<NotificationFeed> {
    const [items, nonLues] = await this.prisma.$transaction([
      this.prisma.notification.findMany({
        where: { userId, channel: 'IN_APP' },
        orderBy: { createdAt: 'desc' },
        take: limit,
      }),
      this.prisma.notification.count({ where: { userId, channel: 'IN_APP', readAt: null } }),
    ]);
    return {
      items: items.map((n) => ({
        id: n.id,
        template: n.template,
        payload: (n.payload ?? {}) as Record<string, unknown>,
        lu: n.readAt != null,
        creeLe: n.createdAt.toISOString(),
      })),
      nonLues,
    };
  }

  async markRead(userId: string, id: string): Promise<{ ok: true }> {
    const notif = await this.prisma.notification.findUnique({ where: { id }, select: { userId: true } });
    if (!notif || notif.userId !== userId) throw new NotFoundException('Notification introuvable');
    await this.prisma.notification.update({
      where: { id },
      data: { readAt: new Date(), status: 'LUE' },
    });
    return { ok: true };
  }

  async markAllRead(userId: string): Promise<{ misAJour: number }> {
    const res = await this.prisma.notification.updateMany({
      where: { userId, channel: 'IN_APP', readAt: null },
      data: { readAt: new Date(), status: 'LUE' },
    });
    return { misAJour: res.count };
  }
}
