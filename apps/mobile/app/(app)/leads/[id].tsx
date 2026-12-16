import { useLocalSearchParams } from 'expo-router';
import type { ReactElement } from 'react';
import { LeadDetail } from '@/leads/lead-detail';

// MOB-14 D8: one lead.
export default function Lead(): ReactElement {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <LeadDetail key={id} id={id} />;
}
