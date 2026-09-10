import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { WS_EVENTS, type ChatMessage, type ConversationDetail } from '@monbail/domain';
import { Alert, ErrorNote, Loader } from '@/components/ui';
import { useChatEvent } from '@/lib/chat-socket';
import { useConversation } from '@/hooks/queries';
import { formatChatTime } from '@/lib/labels';
import { ApiError, useSession } from '@/lib/session';
import { colors, fonts, font, radius, spacing } from '@/theme';

export default function ConversationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const convId = id ?? '';
  const { authFetch, user } = useSession();
  const queryClient = useQueryClient();
  const { data, isLoading, isError, error } = useConversation(convId);

  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendErreur, setSendErreur] = useState<string | null>(null);

  const messages = useMemo<ChatMessage[]>(
    () => (data ? [...data.messages].sort((a, b) => b.createdAt.localeCompare(a.createdAt)) : []),
    [data],
  );

  const markRead = useCallback(() => {
    if (!convId) return;
    void authFetch(`/chat/conversations/${convId}/lu`, { method: 'POST' })
      .then(() => queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] }))
      .catch(() => undefined);
  }, [authFetch, convId, queryClient]);

  useEffect(() => {
    if (data) markRead();
  }, [data, markRead]);

  useChatEvent<ChatMessage>(WS_EVENTS.MESSAGE_NEW, (message) => {
    if (message.conversationId !== convId) return;
    queryClient.setQueryData<ConversationDetail>(['chat', 'conversation', convId], (prev) => {
      if (!prev) return prev;
      if (prev.messages.some((m) => m.id === message.id)) return prev;
      return { ...prev, messages: [...prev.messages, message] };
    });
    markRead();
  });

  async function envoyer() {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    setSendErreur(null);
    try {
      const message = await authFetch<ChatMessage>(`/chat/conversations/${convId}/messages`, {
        method: 'POST',
        body: JSON.stringify({ body, attachments: [] }),
      });
      setDraft('');
      queryClient.setQueryData<ConversationDetail>(['chat', 'conversation', convId], (prev) => {
        if (!prev) return prev;
        if (prev.messages.some((m) => m.id === message.id)) return prev;
        return { ...prev, messages: [...prev.messages, message] };
      });
    } catch (e) {
      setSendErreur(e instanceof ApiError ? e.message : 'Envoi impossible.');
    } finally {
      setSending(false);
    }
  }

  if (isLoading) {
    return (
      <SafeAreaView style={styles.screen} edges={['bottom']}>
        <Loader label="Chargement de la conversation…" />
      </SafeAreaView>
    );
  }
  if (isError || !data) {
    return (
      <SafeAreaView style={styles.screen} edges={['bottom']}>
        <View style={styles.pad}>
          <ErrorNote message={(error as Error | undefined)?.message ?? 'Conversation introuvable.'} />
        </View>
      </SafeAreaView>
    );
  }

  const canSend = draft.trim().length > 0 && !sending;

  return (
    <SafeAreaView style={styles.screen} edges={['bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={90}
      >
        <FlatList
          data={messages}
          inverted
          keyExtractor={(m) => m.id}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          ListFooterComponent={
            <View style={styles.intro}>
              <Text style={styles.introTitle}>{data.listingTitre}</Text>
              <Alert tone="warning">
                Restez sur monbail : les numéros de téléphone et e-mails sont masqués
                automatiquement. Ne réglez jamais un loyer hors séquestre.
              </Alert>
            </View>
          }
          renderItem={({ item }) => {
            const mine = item.senderId === user?.id;
            return (
              <View style={[styles.bubbleRow, mine ? styles.bubbleRowMine : styles.bubbleRowTheirs]}>
                <View style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleTheirs]}>
                  <Text style={[styles.bubbleText, mine && styles.bubbleTextMine]}>{item.body}</Text>
                  {item.avertissementArnaque ? (
                    <Text style={[styles.warn, mine && styles.warnMine]}>
                      ⚠︎ Coordonnées retirées de ce message.
                    </Text>
                  ) : null}
                  <Text style={[styles.time, mine && styles.timeMine]}>
                    {formatChatTime(item.createdAt)}
                    {mine && item.readAt ? ' · lu' : ''}
                  </Text>
                </View>
              </View>
            );
          }}
        />

        {sendErreur ? (
          <View style={styles.pad}>
            <ErrorNote message={sendErreur} />
          </View>
        ) : null}

        <View style={styles.composer}>
          <TextInput
            style={styles.composerInput}
            placeholder="Votre message…"
            placeholderTextColor={colors.faint}
            selectionColor={colors.brand}
            value={draft}
            onChangeText={setDraft}
            multiline
          />
          <Pressable
            accessibilityRole="button"
            onPress={envoyer}
            disabled={!canSend}
            style={[styles.send, !canSend && styles.sendDisabled]}
          >
            <Text style={styles.sendText}>Envoyer</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  flex: { flex: 1 },
  pad: { padding: spacing.lg },
  list: { padding: spacing.lg, gap: spacing.sm },
  intro: { gap: spacing.sm, marginTop: spacing.md },
  introTitle: {
    fontFamily: fonts.semibold,
    fontSize: font.h3,
    letterSpacing: -0.2,
    color: colors.ink,
    textAlign: 'center',
  },
  bubbleRow: { flexDirection: 'row' },
  bubbleRowMine: { justifyContent: 'flex-end' },
  bubbleRowTheirs: { justifyContent: 'flex-start' },
  bubble: { maxWidth: '82%', borderRadius: radius.lg, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, gap: 3 },
  bubbleMine: { backgroundColor: colors.brand, borderBottomRightRadius: radius.xs },
  bubbleTheirs: {
    backgroundColor: colors.sunken,
    borderBottomLeftRadius: radius.xs,
  },
  bubbleText: { fontFamily: fonts.regular, fontSize: font.body, color: colors.ink, lineHeight: 21 },
  bubbleTextMine: { color: colors.onDark },
  warn: { fontFamily: fonts.regular, fontSize: font.tiny, color: colors.warning, marginTop: 2 },
  warnMine: { color: 'rgba(255,255,255,0.85)' },
  time: { fontFamily: fonts.regular, fontSize: font.tiny, color: colors.faint, marginTop: 2 },
  timeMine: { color: 'rgba(255,255,255,0.8)' },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
    backgroundColor: colors.surface,
  },
  composerInput: {
    flex: 1,
    maxHeight: 120,
    minHeight: 44,
    borderRadius: radius.md,
    backgroundColor: colors.sunken,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
    fontFamily: fonts.regular,
    fontSize: font.body,
    color: colors.ink,
  },
  send: {
    minHeight: 44,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendDisabled: { opacity: 0.4 },
  sendText: { color: colors.onDark, fontFamily: fonts.semibold, fontSize: font.small },
});
