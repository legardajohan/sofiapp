/** Minimal types for the Wompi widget (https://checkout.wompi.co/widget.js). No `any`. */

interface WompiWidgetConfig {
  currency: 'COP';
  amountInCents: number;
  reference: string;
  publicKey: string;
  signature: { integrity: string };
  expirationTime: string;
  redirectUrl: string;
}

interface WompiWidgetResult {
  transaction?: { id?: string; status?: string };
}

interface WompiWidgetCheckout {
  open(callback: (result: WompiWidgetResult) => void): void;
}

interface Window {
  WidgetCheckout?: new (config: WompiWidgetConfig) => WompiWidgetCheckout;
}
