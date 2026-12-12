import type { ReactElement } from 'react';
import { ComingSoon } from '@/components/coming-soon';
import { Screen } from '@/components/screen';

// MOB-19 replaces this screen.
export default function AssistantReports(): ReactElement {
  return (
    <Screen edges={['bottom']}>
      <ComingSoon what="las respuestas de Sofi que tu equipo reportó" />
    </Screen>
  );
}
