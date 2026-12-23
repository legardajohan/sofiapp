import { useLocalSearchParams } from 'expo-router';
import type { ReactElement } from 'react';
import { ThreadScreen } from '@/inbox/thread-screen';

export default function Conversation(): ReactElement {
  const { id } = useLocalSearchParams<{ id: string }>();
  // `key`: opening another conversation from a push starts a clean screen (scroll, viewer, audio).
  return <ThreadScreen key={id} conversationId={id} />;
}
