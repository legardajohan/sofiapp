import type { ReactElement } from 'react';
import { StateMessage } from '@/components/list-states';

/**
 * MOB-10 D2: the module still lives only on the computer. Each story of the second wave replaces its
 * screen; MOB-09 checks none is left before publishing. `what` completes «Muy pronto podrás ver aquí…».
 */
export function ComingSoon({ what }: { what: string }): ReactElement {
  return (
    <StateMessage
      title="Muy pronto en la app"
      description={`Muy pronto podrás ver aquí ${what}. Mientras tanto, encuéntralo en SofiApp desde el computador.`}
    />
  );
}
