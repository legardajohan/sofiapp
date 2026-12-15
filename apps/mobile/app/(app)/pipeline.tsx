import type { ReactElement } from 'react';
import { PipelineScreen } from '@/pipeline/pipeline-screen';

// MOB-14: replaces MOB-10's placeholder. The «Más» entry opens the same board as the Leads tab.
export default function Pipeline(): ReactElement {
  return <PipelineScreen />;
}
