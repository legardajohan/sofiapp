import {
  inboxKeys,
  isApiError,
  loadedConversations,
  resolveMediaUrl,
  threadMessages,
  type ConversationsData,
} from '@sofiapp/api-client';
import type { ConversationDTO, MessageDTO } from '@sofiapp/shared/inbox';
import { FlashList } from '@shopify/flash-list';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ChevronLeft, EllipsisVertical } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SkeletonRows, StateMessage } from '@/components/list-states';
import { OfflineBanner } from '@/components/offline-banner';
import { Text } from '@/components/ui/text';
import { getApiUrl } from '@/config/env';
import { useThemeColors } from '@/theme/use-theme-colors';
import { actionsHooks, inboxHooks, sendWindowHooks } from './hooks';
import { MediaViewer } from './media-viewer';
import { ThreadMediaContext, type ThreadMedia, type ViewerItem } from './media-context';
import { MessageBubble } from './message-bubble';
import { ConversationActionsSheet, useConversationActions } from './actions/conversation-actions-sheet';
import { ReportSheet } from './actions/report-sheet';
import { Composer, type ComposerBlock } from './composer/composer';
import { HandoffNotice } from './thread/handoff-notice';
import { IntentStrip } from './thread/intent-strip';
import { SendWindowNotice } from './thread/send-window-notice';
import { SofiToggle } from './thread/sofi-toggle';
import { PendingBubble } from './composer/pending-bubble';
import { usePendingSends } from './composer/send-queue.store';
import { visualType } from './message-kind';
import { mobileErrorMessage } from '@/lib/errors';
import { showActionError } from './actions/use-action-feedback';
import { syncBadge } from '@/notifications/badge';
import { useForeground } from '@/notifications/foreground.store';

/** At most one thread refetch per minute for failed media: a burst of expired photos is one fix. */
const MEDIA_REFRESH_INTERVAL_MS = 60_000;

/** The conversation as the inbox already has it, for the header (no extra request). */
export function findCachedConversation(queryClient: QueryClient, id: string): ConversationDTO | null {
  for (const [, data] of queryClient.getQueriesData<ConversationsData>({ queryKey: inboxKeys.conversationsRoot })) {
    const found = loadedConversations(data).find((c) => c.id === id);
    if (found) return found;
  }
  return null;
}

function itemType(m: MessageDTO): string {
  return m.media ? `${visualType(m)}-${m.media.estado}` : m.previewEnlace ? 'enlace' : 'texto';
}

/** One conversation (MOB-06 criteria 2, 3, 6): starts at the newest message, older ones on scroll up. */
export function ThreadScreen({ conversationId }: { conversationId: string }): ReactElement {
  const colors = useThemeColors();
  const router = useRouter();
  const queryClient = useQueryClient();
  const query = inboxHooks.useMessages(conversationId);
  const markRead = inboxHooks.useMarkConversationRead();
  const messages = useMemo(() => threadMessages(query.data), [query.data]);
  // MOB-11 D6: the header comes from the overview, so it also works when the thread opens from a
  // push or the conversation is not in the loaded inbox pages; the cached row covers the first frame.
  const overview = actionsHooks.useOverview(conversationId);
  const conversation = overview.data?.conversation ?? findCachedConversation(queryClient, conversationId);
  const sendWindow = sendWindowHooks.useSendWindowClosed('asesor');
  const retryMedia = actionsHooks.useRetryMedia();
  const { mutate: retry } = retryMedia;
  const retryingId = retryMedia.isPending ? (retryMedia.variables ?? null) : null;
  const [viewer, setViewer] = useState<ViewerItem | null>(null);
  const [reporting, setReporting] = useState<MessageDTO | null>(null);
  const actions = useConversationActions();
  const pending = usePendingSends(conversationId);
  const unsent = pending.filter((p) => p.status !== 'failed').length;
  const lastMediaRefresh = useRef(0);

  // Opening the conversation reads it.
  const { mutate: markAsRead } = markRead;
  useEffect(() => {
    // MOB-08 D6: reading it may lower the icon badge.
    markAsRead(conversationId, { onSettled: () => void syncBadge() });
  }, [conversationId, markAsRead]);

  // MOB-08 D5: a push about this conversation shows no banner while it is on screen.
  useEffect(() => {
    useForeground.getState().setActiveConversation(conversationId);
    return () => useForeground.getState().setActiveConversation(null);
  }, [conversationId]);

  const media = useMemo<ThreadMedia>(
    () => ({
      resolve: (url) => resolveMediaUrl(getApiUrl(), url),
      onLoadError: () => {
        const now = Date.now();
        if (now - lastMediaRefresh.current < MEDIA_REFRESH_INTERVAL_MS) return;
        lastMediaRefresh.current = now;
        // Signed URLs last 1 h and cannot be re-signed alone: the page comes back with fresh ones.
        void queryClient.invalidateQueries({ queryKey: inboxKeys.thread(conversationId) });
      },
      openViewer: setViewer,
      retry: (messageId) =>
        retry(messageId, { onError: (error) => showActionError('No se pudo reintentar la descarga', error) }),
      retryingId,
    }),
    [conversationId, queryClient, retry, retryingId],
  );

  const blocked: ComposerBlock = sendWindow.closed
    ? 'sendWindow'
    : conversation && !conversation.ventana24hAbierta
      ? 'window24h'
      : null;

  const loadOlder = useCallback(() => {
    if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
  }, [query]);

  const title = conversation ? (conversation.nombre ?? conversation.telefono) : 'Conversación';

  let body: ReactElement;
  if (query.isPending) {
    body = <SkeletonRows label="Cargando mensajes" />;
  } else if (query.isError && isApiError(query.error) && query.error.status === 404) {
    // MOB-08 D4: a push may point to a conversation that was deleted, or that the user can no longer see.
    body = (
      <StateMessage
        title="Esta conversación ya no está disponible"
        description="Puede que la hayan eliminado o que ya no tengas acceso a ella."
        action={{ label: 'Ir a la bandeja', onPress: () => router.replace('/') }}
      />
    );
  } else if (query.isError && messages.length === 0) {
    body = (
      <StateMessage
        title="No se pudieron cargar los mensajes"
        description={mobileErrorMessage(query.error, 'Revisa tu conexión e inténtalo de nuevo.')}
        action={{ label: 'Reintentar', onPress: () => void query.refetch() }}
      />
    );
  } else if (messages.length === 0 && pending.length === 0) {
    body = <StateMessage title="Aún no hay mensajes" description="Los mensajes de esta conversación aparecerán aquí." />;
  } else {
    body = (
      <FlashList
        data={messages}
        keyExtractor={(m) => m.id}
        getItemType={itemType}
        renderItem={({ item }) => <MessageBubble message={item} onReport={setReporting} />}
        maintainVisibleContentPosition={{ startRenderingFromBottom: true, autoscrollToBottomThreshold: 0.2 }}
        onStartReached={loadOlder}
        onStartReachedThreshold={0.5}
        contentContainerStyle={{ paddingVertical: 8 }}
        ListFooterComponent={
          pending.length > 0 ? (
            <View>
              {pending.map((item) => (
                <PendingBubble key={item.localId} item={item} />
              ))}
            </View>
          ) : null
        }
        ListHeaderComponent={
          query.isFetchingNextPage ? (
            <ActivityIndicator className="py-4" color={colors.mutedForeground} accessibilityLabel="Cargando mensajes anteriores" />
          ) : null
        }
      />
    );
  }

  return (
    <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: colors.background }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <View className="min-h-14 flex-row items-center gap-1 border-b border-border pr-1">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Volver a la bandeja"
          onPress={() => router.back()}
          className="h-11 w-11 items-center justify-center rounded-full active:bg-accent"
        >
          <ChevronLeft size={26} color={colors.foreground} />
        </Pressable>
        {/* MOB-12: the contact's name opens their card. */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Ver ficha del contacto ${title}`}
          onPress={() => router.push(`/contacts/${conversationId}`)}
          className="min-h-11 flex-1 justify-center rounded-lg active:bg-accent"
        >
          <Text accessibilityRole="header" numberOfLines={1} className="text-lg font-semibold">
            {title}
          </Text>
          {conversation?.nombre ? (
            <Text numberOfLines={1} className="text-sm text-muted-foreground">
              {conversation.telefono}
            </Text>
          ) : null}
        </Pressable>
        {conversation ? <SofiToggle conversation={conversation} /> : null}
        {conversation ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Acciones de la conversación"
            onPress={actions.open}
            className="h-11 w-11 items-center justify-center rounded-full active:bg-accent"
          >
            <EllipsisVertical size={22} color={colors.foreground} />
          </Pressable>
        ) : null}
      </View>
      <OfflineBanner />
      <IntentStrip conversationId={conversationId} trafficLight={overview.data?.semaforoIA ?? null} />
      {unsent > 0 ? (
        <View className="border-b border-border bg-warning-subtle px-4 py-2" accessibilityLiveRegion="polite">
          <Text className="text-sm text-foreground">
            {unsent === 1
              ? 'Tienes 1 envío pendiente. Si cierras la app antes de que salga, se perderá.'
              : `Tienes ${unsent} envíos pendientes. Si cierras la app antes de que salgan, se perderán.`}
          </Text>
        </View>
      ) : null}
      <ThreadMediaContext.Provider value={media}>
        <View className="flex-1">{body}</View>
      </ThreadMediaContext.Provider>
      {conversation?.handoff ? <HandoffNotice handoff={conversation.handoff} /> : null}
      {sendWindow.closed ? <SendWindowNotice opening={sendWindow.opening} timeZone={sendWindow.timeZone} /> : null}
      <Composer conversationId={conversationId} blocked={blocked} />
      <MediaViewer item={viewer} onClose={() => setViewer(null)} />
      <ReportSheet message={reporting} onClose={() => setReporting(null)} />
      {conversation ? <ConversationActionsSheet conversation={conversation} panel={actions.panel} show={actions.show} /> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
