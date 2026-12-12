import type { ReactElement } from 'react';
import { ComingSoon } from '@/components/coming-soon';
import { Screen } from '@/components/screen';

// MOB-16 replaces this screen.
export default function Campaigns(): ReactElement {
  return (
    <Screen edges={['bottom']}>
      <ComingSoon what="las campañas" />
    </Screen>
  );
}
