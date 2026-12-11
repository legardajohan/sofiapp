import type { ReactElement } from 'react';
import { ComingSoon } from '@/components/coming-soon';
import { Screen } from '@/components/screen';

// MOB-17 replaces this screen.
export default function Reports(): ReactElement {
  return (
    <Screen edges={['bottom']}>
      <ComingSoon what="los reportes" />
    </Screen>
  );
}
