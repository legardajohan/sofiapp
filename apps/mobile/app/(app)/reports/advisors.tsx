import type { ReactElement } from 'react';
import { AdvisorsScreen } from '@/reports/advisors/advisors-screen';

// MOB-17: same slug as the web (`/reports/advisors`).
export default function ReportAdvisors(): ReactElement {
  return <AdvisorsScreen />;
}
