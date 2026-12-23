import type { ReactElement } from 'react';
import { ReportsIndex } from '@/reports/reports-index';

// MOB-17: replaces MOB-10's placeholder; the «Más» entry still points to `/reports`.
export default function Reports(): ReactElement {
  return <ReportsIndex />;
}
