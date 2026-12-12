import type { ReactElement } from 'react';
import { ComingSoon } from '@/components/coming-soon';
import { TabScreen } from '@/components/tab-screen';

// MOB-13 replaces this screen.
export default function Organizer(): ReactElement {
  return (
    <TabScreen title="Organizador">
      <ComingSoon what="tu Organizador" />
    </TabScreen>
  );
}
