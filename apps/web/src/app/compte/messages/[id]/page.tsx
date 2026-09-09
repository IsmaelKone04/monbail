'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { WS_EVENTS, type ChatMessage } from '@monbail/domain';
import { Alert, Button, Card } from '@/components/ui';
import { RequireAuth } from '@/components/require-auth';
import { useChatEvent, useChatSocket } from '@/lib/chat-socket';
import { formatChatTime } from '@/lib/labels';
import { useConversation } from '@/lib/queries';
import { useSession } from '@/lib/session';
import { uploadFile } from '@/lib/upload';

function mergeMessage(list: ChatMessage[], msg: ChatMessage): ChatMessage[] {
  if (list.some((m) => m.id === msg.id)) {
    return list.map((m) => (m.id === msg.id ? msg : m));
  }
  return [...list, msg].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

function ThreadContent({ conversationId }: { conversationId: string }) {
  const { user, authFetch } = useSession();
  const { socket, connected } = useChatSocket();
  const queryClient = useQueryClient();
  const { data, isLoading, error } = useConversation(conversationId);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [attachments, setAttachments] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [autreEcrit, setAutreEcrit] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const typingTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const autre = useMemo(
    () => data?.participants.find((p) => p.id !== user?.id),
    [data, user?.id],
  );

  useEffect(() => {
    if (data?.messages) setMessages(data.messages);
  }, [data?.messages]);

  const marquerLu = useCallback(() => {
    authFetch(`/chat/conversations/${conversationId}/lu`, { method: 'POST' })
      .then(() => queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] }))
      .catch(() => undefined);
    socket?.emit(WS_EVENTS.MESSAGE_READ, { conversationId });
  }, [authFetch, conversationId, queryClient, socket]);

  useEffect(() => {
    if (!socket || !connected) return;
    socket.emit('conversation:join', { conversationId });
    marquerLu();
    return () => {
      socket.emit('conversation:leave', { conversationId });
    };
  }, [socket, connected, conversationId, marquerLu]);

  useChatEvent<ChatMessage>(WS_EVENTS.MESSAGE_NEW, (msg) => {
    if (msg.conversationId !== conversationId) return;
    setMessages((list) => mergeMessage(list, msg));
    if (msg.senderId !== user?.id) marquerLu();
  });

  useChatEvent<{ conversationId: string; readerId: string; at: string }>(
    WS_EVENTS.MESSAGE_READ,
    (evt) => {
      if (evt.conversationId !== conversationId || evt.readerId === user?.id) return;
      setMessages((list) =>
        list.map((m) => (m.senderId === user?.id && !m.readAt ? { ...m, readAt: evt.at } : m)),
      );
    },
  );

  useChatEvent<{ conversationId: string; userId: string; actif: boolean }>(
    WS_EVENTS.TYPING,
    (evt) => {
      if (evt.conversationId !== conversationId || evt.userId === user?.id) return;
      setAutreEcrit(evt.actif);
    },
  );

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, autreEcrit]);

  function onDraftChange(value: string): void {
    setDraft(value);
    socket?.emit(WS_EVENTS.TYPING, { conversationId, actif: true });
    if (typingTimeout.current) clearTimeout(typingTimeout.current);
    typingTimeout.current = setTimeout(() => {
      socket?.emit(WS_EVENTS.TYPING, { conversationId, actif: false });
    }, 2000);
  }

  async function onPickFile(file: File | undefined): Promise<void> {
    if (!file) return;
    setUploading(true);
    setSendError(null);
    try {
      const key = await uploadFile(authFetch, file, 'CHAT_ATTACHMENT');
      setAttachments((a) => [...a, key]);
    } catch (e) {
      setSendError(e instanceof Error ? e.message : 'Téléversement impossible');
    } finally {
      setUploading(false);
    }
  }

  async function envoyer(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    const body = draft.trim();
    if (!body || busy) return;
    setBusy(true);
    setSendError(null);
    try {
      const msg = await authFetch<ChatMessage>(
        `/chat/conversations/${conversationId}/messages`,
        { method: 'POST', body: JSON.stringify({ body, attachments }) },
      );
      setMessages((list) => mergeMessage(list, msg));
      setDraft('');
      setAttachments([]);
      socket?.emit(WS_EVENTS.TYPING, { conversationId, actif: false });
      void queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] });
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Envoi impossible');
    } finally {
      setBusy(false);
    }
  }

  if (error) {
    return (
      <main className="mx-auto max-w-2xl px-5 py-10 sm:px-6">
        <Alert tone="error">Conversation introuvable ou inaccessible.</Alert>
        <Link href="/compte/messages" className="mt-3 inline-block text-sm text-brand">
          ← Retour aux messages
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto flex h-[calc(100vh-8rem)] max-w-2xl flex-col px-5 py-6 sm:px-6">
      <div className="flex items-center justify-between border-b border-ink/[0.07] pb-3">
        <div>
          <Link href="/compte/messages" className="text-xs text-brand hover:underline">
            ← Messages
          </Link>
          <h1 className="text-lg font-medium tracking-tight text-ink">{autre?.fullName ?? '…'}</h1>
          {data && (
            <Link
              href={`/annonces/${data.listingId}`}
              className="text-xs text-muted hover:underline"
            >
              {data.listingTitre}
            </Link>
          )}
        </div>
        <span className="text-xs text-faint">{connected ? 'en ligne' : 'reconnexion…'}</span>
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto py-4">
        {isLoading && <p className="text-center text-sm text-faint">Chargement…</p>}
        {data?.aPlusAncien && (
          <p className="text-center text-xs text-faint">
            Les messages les plus anciens ne sont pas affichés.
          </p>
        )}
        {messages.map((m) => {
          const mine = m.senderId === user?.id;
          return (
            <div key={m.id} className={mine ? 'flex justify-end' : 'flex justify-start'}>
              <div
                className={
                  mine
                    ? 'max-w-[80%] rounded-2xl rounded-br-sm bg-brand px-3.5 py-2 text-sm text-white'
                    : 'max-w-[80%] rounded-2xl rounded-bl-sm bg-sunken px-3.5 py-2 text-sm text-ink'
                }
              >
                <p className="whitespace-pre-wrap break-words">{m.body}</p>
                {m.attachments.map((url) => (
                  <a
                    key={url}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={
                      mine ? 'mt-1 block text-xs underline' : 'mt-1 block text-xs text-brand underline'
                    }
                  >
                    Pièce jointe
                  </a>
                ))}
                <span
                  className={
                    mine
                      ? 'mt-1 block text-right text-[10px] text-white/70'
                      : 'mt-1 block text-right text-[10px] text-faint'
                  }
                >
                  {formatChatTime(m.createdAt)}
                  {mine && (m.readAt ? ' · Lu' : ' · Envoyé')}
                </span>
              </div>
            </div>
          );
        })}
        {autreEcrit && (
          <p className="text-xs italic text-faint">
            {autre?.fullName ?? 'Votre interlocuteur'} écrit…
          </p>
        )}
        <div ref={bottomRef} />
      </div>

      <Card className="p-3">
        <p className="mb-2 text-[11px] text-premium">
          Ne communiquez jamais votre numéro : ils sont masqués et tout paiement doit passer par le
          séquestre.
        </p>
        {sendError && <p className="mb-2 text-xs font-medium text-critical">{sendError}</p>}
        {attachments.length > 0 && (
          <p className="mb-2 text-xs text-muted">
            {attachments.length} pièce(s) jointe(s) prête(s)
          </p>
        )}
        <form onSubmit={envoyer} className="flex items-end gap-2">
          <textarea
            value={draft}
            onChange={(e) => onDraftChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void envoyer(e);
              }
            }}
            rows={1}
            maxLength={2000}
            placeholder="Votre message…"
            className="max-h-32 flex-1 resize-none rounded-sm bg-sunken px-3.5 py-2 text-sm text-ink outline-none ring-1 ring-inset ring-transparent transition-[box-shadow,background-color] duration-fast ease-out placeholder:text-faint focus:bg-surface focus:ring-brand/45"
          />
          <label className="cursor-pointer rounded-sm bg-sunken px-3 py-2 text-xs text-muted transition-colors duration-fast ease-out hover:text-ink">
            {uploading ? '…' : '📎'}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              className="hidden"
              onChange={(e) => void onPickFile(e.target.files?.[0])}
            />
          </label>
          <Button type="submit" variant="brand" loading={busy} disabled={!draft.trim()}>
            Envoyer
          </Button>
        </form>
      </Card>
    </main>
  );
}

export default function ThreadPage() {
  const params = useParams<{ id: string }>();
  return (
    <RequireAuth>
      <ThreadContent conversationId={params.id} />
    </RequireAuth>
  );
}
