import type { ReactElement } from 'react';
import { ComingSoon } from '@/components/coming-soon';
import { Screen } from '@/components/screen';

// MOB-14 replaces this screen.
export default function Pipeline(): ReactElement {
  return (
    <Screen edges={['bottom']}>
      <ComingSoon what="el embudo" />
    </Screen>
  );
}
