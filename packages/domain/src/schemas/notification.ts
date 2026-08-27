import { z } from 'zod';

/**
 * Notification in-app servie au fil « Mes notifications ».
 * `payload` est un objet libre (clé → valeur affichable) propre à chaque `template`.
 */
export const inAppNotificationSchema = z.object({
  id: z.string().uuid(),
  template: z.string(),
  payload: z.record(z.unknown()),
  lu: z.boolean(),
  creeLe: z.string(),
});
export type InAppNotification = z.infer<typeof inAppNotificationSchema>;

export const notificationFeedSchema = z.object({
  items: z.array(inAppNotificationSchema),
  nonLues: z.number().int(),
});
export type NotificationFeed = z.infer<typeof notificationFeedSchema>;
