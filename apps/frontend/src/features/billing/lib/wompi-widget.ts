import type { IDatosCheckout } from '../types/index.js';

const WIDGET_SRC = 'https://checkout.wompi.co/widget.js';
let carga: Promise<void> | null = null;

/** Inyecta el script del Widget una sola vez. La CSP de `vercel.json` ya permite este origen. */
export function cargarWidget(): Promise<void> {
  if (window.WidgetCheckout) return Promise.resolve();
  carga ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = WIDGET_SRC;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      carga = null; // permite reintentar
      script.remove();
      reject(new Error('No se pudo cargar la pasarela de pagos'));
    };
    document.head.appendChild(script);
  });
  return carga;
}

/**
 * Abre el Widget con los datos firmados por el backend. El callback NO decide nada: solo avisa
 * que el usuario terminó para navegar a la pantalla de retorno, que consulta el estado real.
 */
export async function abrirCheckout(datos: IDatosCheckout, alTerminar: (reference: string) => void): Promise<void> {
  await cargarWidget();
  const Widget = window.WidgetCheckout;
  if (!Widget) throw new Error('La pasarela de pagos no está disponible');
  const checkout = new Widget({
    currency: datos.currency,
    amountInCents: datos.amountInCents,
    reference: datos.reference,
    publicKey: datos.publicKey,
    signature: { integrity: datos.signatureIntegrity },
    expirationTime: datos.expirationTime,
    redirectUrl: datos.redirectUrl,
  });
  checkout.open(() => alTerminar(datos.reference));
}
