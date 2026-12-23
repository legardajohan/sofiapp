import type { ReactElement } from 'react';
import { PeakHoursScreen } from '@/reports/peak-hours/peak-hours-screen';

// MOB-17: same slug as the web (`/reports/peak-hours`).
export default function ReportPeakHours(): ReactElement {
  return <PeakHoursScreen />;
}
