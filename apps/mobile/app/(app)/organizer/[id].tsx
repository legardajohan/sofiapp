import { useLocalSearchParams } from 'expo-router';
import type { ReactElement } from 'react';
import { PendingDetail } from '@/organizer/pending-detail';

// MOB-13 D5: one pending task, also the target of a `pendiente.due` push.
export default function Pending(): ReactElement {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <PendingDetail key={id} id={id} />;
}
