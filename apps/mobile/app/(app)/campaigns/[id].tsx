import { useLocalSearchParams } from 'expo-router';
import type { ReactElement } from 'react';
import { CampaignDetail } from '@/campaigns/campaign-detail';

// MOB-16 D5: one campaign.
export default function Campaign(): ReactElement {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <CampaignDetail key={id} id={id} />;
}
