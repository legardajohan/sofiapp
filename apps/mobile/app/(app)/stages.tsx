import type { ReactElement } from 'react';
import { StagesScreen } from '@/stages/stages-screen';

// MOB-15: replaces MOB-10's placeholder. The «Más» entry still points to `/stages`.
export default function Stages(): ReactElement {
  return <StagesScreen />;
}
