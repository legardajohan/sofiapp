import type { ReactElement } from 'react';
import { HandoffScreen } from '@/reports/handoff/handoff-screen';

// MOB-17: same slug as the web (`/reports/handoff-rate`).
export default function ReportHandoff(): ReactElement {
  return <HandoffScreen />;
}
