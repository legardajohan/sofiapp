import type { ReactElement } from 'react';
import { ComingSoon } from '@/components/coming-soon';
import { Screen } from '@/components/screen';

// MOB-18 replaces this screen.
export default function Users(): ReactElement {
  return (
    <Screen edges={['bottom']}>
      <ComingSoon what="los usuarios y las solicitudes de eliminación de cuenta" />
    </Screen>
  );
}
