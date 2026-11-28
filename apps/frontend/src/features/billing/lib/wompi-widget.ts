import type { ICheckoutData } from '../types/index.js';

const WIDGET_SRC = 'https://checkout.wompi.co/widget.js';
let loading: Promise<void> | null = null;

/** Injects the widget script exactly once. The `vercel.json` CSP already allows this origin. */
export function loadWidget(): Promise<void> {
  if (window.WidgetCheckout) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = WIDGET_SRC;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      loading = null; // allows a retry
      script.remove();
      reject(new Error('Could not load the payment gateway'));
    };
    document.head.appendChild(script);
  });
  return loading;
}

/**
 * Opens the widget with the data signed by the backend. The callback decides NOTHING: it only
 * signals that the user finished so we can go to the return page, which queries the real status.
 */
export async function openCheckout(data: ICheckoutData, onFinished: (reference: string) => void): Promise<void> {
  await loadWidget();
  const Widget = window.WidgetCheckout;
  if (!Widget) throw new Error('The payment gateway is not available');
  const checkout = new Widget({
    currency: data.currency,
    amountInCents: data.amountInCents,
    reference: data.reference,
    publicKey: data.publicKey,
    signature: { integrity: data.signatureIntegrity },
    expirationTime: data.expirationTime,
    redirectUrl: data.redirectUrl,
  });
  checkout.open(() => onFinished(data.reference));
}
