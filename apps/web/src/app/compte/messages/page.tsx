'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { WS_EVENTS } from '@monbail/domain';
import { Alert, Badge, Card } from '@/components/ui';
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

  // Tout nouveau message hors du fil courant rafraîchit la liste + les compteurs.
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
    <main className="mx-auto max-w-2xl space-y-5 px-5 py-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Messages</h1>
        <span className="text-xs text-slate-400">{connected ? 'en ligne' : 'hors ligne'}</span>
      </div>
      <p className="text-sm text-slate-500">
        Échangez en toute sécurité. Les numéros de téléphone et adresses e-mail sont masqués
        automatiquement — réglez tout <strong>via le séquestre</strong>, jamais en espèces.
      </p>

      {error && <Alert tone="error">Impossible de charger vos conversations.</Alert>}

      {!isLoading && (data?.length ?? 0) === 0 && (
        <Card>
          <p className="text-sm text-slate-600">
            Aucune conversation. Depuis une annonce, cliquez sur «&nbsp;Contacter le bailleur&nbsp;».
          </p>
          <Link href="/annonces" className="mt-3 inline-block text-sm text-brand hover:underline">
            Parcourir les annonces →
          </Link>
        </Card>
      )}

      <div className="space-y-2">
        {data?.map((c) => {
          const autre = autreParticipant(c.participants, user?.id);
          return (
            <Link key={c.id} href={`/compte/messages/${c.id}`}>
              <Card className="transition hover:border-brand">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">
                      {autre.fullName}{' '}
                      <span className="text-xs font-normal text-slate-400">
                        · {c.listingTitre}
                      </span>
                    </p>
                    <p className="truncate text-sm text-slate-500">
                      {c.dernierMessage
                        ? `${c.dernierMessage.senderId === user?.id ? 'Vous : ' : ''}${c.dernierMessage.body}`
                        : 'Nouvelle conversation'}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span className="text-xs text-slate-400">{formatChatTime(c.updatedAt)}</span>
                    {c.nonLus > 0 && <Badge tone="brand">{c.nonLus}</Badge>}
                  </div>
                </div>
              </Card>
            </Link>
          );
        })}
      </div>
    </main>
  );
}

export default function MessagesPage() {
  return (
    <RequireAuth>
      <MessagesContent />
    </RequireAuth>
  );
}
