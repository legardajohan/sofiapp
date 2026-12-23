import type { ReactElement } from 'react';
import { LeadsTab } from '@/leads/leads-tab';

// MOB-14: replaces MOB-10's placeholder. List and board of the same leads.
export default function Leads(): ReactElement {
  return <LeadsTab />;
}
