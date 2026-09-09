'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { WS_EVENTS } from '@monbail/domain';
import { Alert, Badge, Card, EmptyState, PageHeader } from '@/components/ui';
import { RequireAuth } from '@/components/require-auth';
import { useChatEvent, useChatSocket } from '@/lib/chat-socket';
import { useConversations } from '@/lib/queries';
import { useSession } from '@/lib/session';
import { formatChatTime } from '@/lib/labels';

function autreParticipant(
  participants: { id: string; fullName: string; role: string }[],
  moi: string | undefined,
): { fullName: string; role: string } {
  return participants.find((p) => p.id !== moi) ?? participants[0] ?? { fullName: '—', role: '' };
}

function MessagesContent() {
  const { user } = useSession();
  const { connected } = useChatSocket();
  const { data, isLoading, error } = useConversations();
  const queryClient = useQueryClient();

  useChatEvent(WS_EVENTS.MESSAGE_NEW, () => {
    void queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] });
  });
  useChatEvent(WS_EVENTS.MESSAGE_READ, () => {
    void queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] });
  });

  useEffect(() => {
    void queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] });
  }, [connected, queryClient]);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Votre compte"
        title="Messages"
        description="Échangez en toute sécurité. Les numéros de téléphone et adresses e-mail sont masqués automatiquement — réglez tout via le séquestre, jamais en espèces."
        actions={
          <span className="text-xs text-faint">{connected ? 'en ligne' : 'hors ligne'}</span>
        }
      />

      {error && <Alert tone="error">Impossible de charger vos conversations.</Alert>}

      {!isLoading && (data?.length ?? 0) === 0 && (
        <EmptyState
          title="Aucune conversation"
          action={
            <Link href="/annonces" className="text-sm font-medium text-brand hover:underline">
              Parcourir les annonces →
            </Link>
          }
        >
          Depuis une annonce, cliquez sur « Contacter le bailleur » pour démarrer un échange.
        </EmptyState>
      )}

      <div className="space-y-2">
        {data?.map((c) => {
          const autre = autreParticipant(c.participants, user?.id);
          return (
            <Link key={c.id} href={`/compte/messages/${c.id}`} className="block">
              <Card interactive>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-ink">
                      {autre.fullName}{' '}
                      <span className="text-xs font-normal text-faint">· {c.listingTitre}</span>
                    </p>
                    <p className="truncate text-sm text-muted">
                      {c.dernierMessage
                        ? `${c.dernierMessage.senderId === user?.id ? 'Vous : ' : ''}${c.dernierMessage.body}`
                        : 'Nouvelle conversation'}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span className="text-xs text-faint">{formatChatTime(c.updatedAt)}</span>
                    {c.nonLus > 0 && <Badge tone="brand">{c.nonLus}</Badge>}
                  </div>
                </div>
              </Card>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

export default function MessagesPage() {
  return (
    <RequireAuth>
      <MessagesContent />
    </RequireAuth>
  );
}
