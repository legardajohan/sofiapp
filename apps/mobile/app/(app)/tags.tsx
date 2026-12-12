import type { ReactElement } from 'react';
import { ComingSoon } from '@/components/coming-soon';
import { Screen } from '@/components/screen';

// MOB-15 replaces this screen.
export default function Tags(): ReactElement {
  return (
    <Screen edges={['bottom']}>
      <ComingSoon what="las etiquetas" />
    </Screen>
  );
}
