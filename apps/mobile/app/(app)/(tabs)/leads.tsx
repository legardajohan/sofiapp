import type { ReactElement } from 'react';
import { ComingSoon } from '@/components/coming-soon';
import { TabScreen } from '@/components/tab-screen';

// MOB-14 replaces this screen.
export default function Leads(): ReactElement {
  return (
    <TabScreen title="Leads">
      <ComingSoon what="tus leads" />
    </TabScreen>
  );
}
