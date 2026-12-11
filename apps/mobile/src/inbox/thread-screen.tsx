import {
  apiErrorMessage,
  inboxKeys,
  loadedConversations,
  resolveMediaUrl,
  threadMessages,
  type ConversationsData,
} from '@sofiapp/api-client';
import type { ConversationDTO, MessageDTO } from '@sofiapp/shared/inbox';
import { FlashList } from '@shopify/flash-list';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SkeletonRows, StateMessage } from '@/components/list-states';
import { OfflineBanner } from '@/components/offline-banner';
import { Text } from '@/components/ui/text';
import { getApiUrl } from '@/config/env';
import { useThemeColors } from '@/theme/use-theme-colors';
import { inboxHooks } from './hooks';
import { MediaViewer } from './media-viewer';
import { ThreadMediaContext, type ThreadMedia, type ViewerItem } from './media-context';
import { MessageBubble } from './message-bubble';
import { visualType } from './message-kind';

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
  const conversation = findCachedConversation(queryClient, conversationId);
  const [viewer, setViewer] = useState<ViewerItem | null>(null);
  const lastMediaRefresh = useRef(0);

  // Opening the conversation reads it.
  const { mutate: markAsRead } = markRead;
  useEffect(() => {
    markAsRead(conversationId);
  }, [conversationId, markAsRead]);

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
    }),
    [conversationId, queryClient],
  );

  const loadOlder = useCallback(() => {
    if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
  }, [query]);

  const title = conversation ? (conversation.nombre ?? conversation.telefono) : 'Conversación';

  let body: ReactElement;
  if (query.isPending) {
    body = <SkeletonRows label="Cargando mensajes" />;
  } else if (query.isError && messages.length === 0) {
    body = (
      <StateMessage
        title="No se pudieron cargar los mensajes"
        description={apiErrorMessage(query.error, 'Revisa tu conexión e inténtalo de nuevo.')}
        action={{ label: 'Reintentar', onPress: () => void query.refetch() }}
      />
    );
  } else if (messages.length === 0) {
    body = <StateMessage title="Aún no hay mensajes" description="Los mensajes de esta conversación aparecerán aquí." />;
  } else {
    body = (
      <FlashList
        data={messages}
        keyExtractor={(m) => m.id}
        getItemType={itemType}
        renderItem={({ item }) => <MessageBubble message={item} />}
        maintainVisibleContentPosition={{ startRenderingFromBottom: true, autoscrollToBottomThreshold: 0.2 }}
        onStartReached={loadOlder}
        onStartReachedThreshold={0.5}
        contentContainerStyle={{ paddingVertical: 8 }}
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
      <View className="min-h-14 flex-row items-center gap-1 border-b border-border pr-6">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Volver a la bandeja"
          onPress={() => router.back()}
          className="h-11 w-11 items-center justify-center rounded-full active:bg-accent"
        >
          <ChevronLeft size={26} color={colors.foreground} />
        </Pressable>
        <View className="flex-1">
          <Text accessibilityRole="header" numberOfLines={1} className="text-lg font-semibold">
            {title}
          </Text>
          {conversation?.nombre ? (
            <Text numberOfLines={1} className="text-sm text-muted-foreground">
              {conversation.telefono}
            </Text>
          ) : null}
        </View>
      </View>
      <OfflineBanner />
      <ThreadMediaContext.Provider value={media}>
        <View className="flex-1">{body}</View>
      </ThreadMediaContext.Provider>
      <MediaViewer item={viewer} onClose={() => setViewer(null)} />
    </SafeAreaView>
  );
}
