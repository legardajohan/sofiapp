import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useCheckoutStore } from '../../useCheckoutStore.js';

export const PURCHASE_PARAM = 'plans';
const OPEN_VALUE = 'open';

type Phase = 'idle' | 'opening' | 'opened';

/**
 * `?plans=open` <-> the purchase modal. Opens it at step 1 when the parameter is present and removes
 * the parameter (replace) once the modal is closed. HU-BILL-09 only navigates to that URL.
 */
export function usePurchaseUrl(): void {
  const [params, setParams] = useSearchParams();
  const open = useCheckoutStore((s) => s.open);
  const openPurchase = useCheckoutStore((s) => s.openPurchase);
  const wantsOpen = params.get(PURCHASE_PARAM) === OPEN_VALUE;
  // The parameter is consumed once it has opened the modal, so closing it does not reopen it.
  const phase = useRef<Phase>('idle');

  useEffect(() => {
    if (!wantsOpen) {
      phase.current = 'idle';
      return;
    }
    if (phase.current === 'idle' && !open) {
      phase.current = 'opening';
      openPurchase();
    } else if (phase.current === 'opening' && open) {
      phase.current = 'opened';
    } else if (phase.current === 'opened' && !open) {
      phase.current = 'idle';
      const next = new URLSearchParams(params);
      next.delete(PURCHASE_PARAM);
      setParams(next, { replace: true });
    }
  }, [wantsOpen, open, params, openPurchase, setParams]);
}
