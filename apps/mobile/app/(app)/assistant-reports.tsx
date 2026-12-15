import type { ReactElement } from 'react';
import { AssistantReportsScreen } from '@/assistant-reports/assistant-reports-screen';

// MOB-19: replaces MOB-10's placeholder. The «Más» entry still points to `/assistant-reports`.
export default function AssistantReports(): ReactElement {
  return <AssistantReportsScreen />;
}
