import type { ReactElement } from 'react';
import { CampaignsScreen } from '@/campaigns/campaigns-screen';

// MOB-16: replaces MOB-10's placeholder. The «Más» entry still points to `/campaigns`.
export default function Campaigns(): ReactElement {
  return <CampaignsScreen />;
}
