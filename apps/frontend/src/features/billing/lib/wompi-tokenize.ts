const WIDGET_SRC = 'https://checkout.wompi.co/widget.js';
/**
 * Name of the hidden field Wompi's widget appends to the form with the single-use card token.
 * Read from the public widget bundle (`submitForm`: `payment_source_token` + `payment_source_type`);
 * Wompi's docs do not name it. Re-check it in sandbox (HU-BILL-12 task 0).
 */
export const TOKEN_FIELD = 'payment_source_token';
/** Same shape the backend validates (`^tok_(test|prod)_`). */
const CARD_TOKEN = /^tok_(test|prod)_[A-Za-z0-9_-]{1,120}$/;
/** Safety net: the widget gives no signal on every way of closing, so we stop waiting eventually. */
const MAX_WAIT_MS = 10 * 60_000;

export type TokenizeResult = { status: 'token'; token: string } | { status: 'closed' };

/** Pure: reads only the token field from the submitted form data; missing or invalid -> null. */
export function extractCardToken(data: FormData): string | null {
  const value = data.get(TOKEN_FIELD);
  return typeof value === 'string' && CARD_TOKEN.test(value) ? value : null;
}

/**
 * Opens Wompi's widget in tokenization mode (ADR 0026 §2) through the documented
 * `<form method="POST"><script data-widget-operation="tokenize"></form>` embed. Card data stays in
 * Wompi's iframe: this module only reads the single-use token field. It never logs nor stores it.
 *
 * The widget "submits" the form with `HTMLFormElement.submit()` (which fires no `submit` event), so
 * the instance method is replaced and the `submit` event is also intercepted: it never navigates.
 */
export function tokenizeCard(publicKey: string): Promise<TokenizeResult> {
  return new Promise<TokenizeResult>((resolve, reject) => {
    const container = document.createElement('div');
    container.setAttribute('aria-hidden', 'true');
    container.style.cssText = 'position:fixed;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;';

    const form = document.createElement('form');
    form.method = 'POST';
    form.setAttribute('action', '/billing/payment-method/tokenize');
    form.noValidate = true;

    let settled = false;
    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        const target = mutation.target;
        // The widget re-hides its modal (`hidden`) about a second after it closes.
        if (target instanceof HTMLElement && target.classList.contains('waybox-modal') && target.hidden) {
          finish({ status: 'closed' });
        }
      }
    });
    const timer = window.setTimeout(() => finish({ status: 'closed' }), MAX_WAIT_MS);

    function cleanup(): void {
      observer.disconnect();
      window.clearTimeout(timer);
      container.remove();
    }
    function finish(result: TokenizeResult | Error): void {
      if (settled) return;
      settled = true;
      cleanup();
      if (result instanceof Error) reject(result);
      else resolve(result);
    }
    function onSubmitted(event?: Event): void {
      event?.preventDefault();
      const token = extractCardToken(new FormData(form));
      finish(token ? { status: 'token', token } : new Error('Invalid card token'));
    }

    form.addEventListener('submit', onSubmitted);
    form.submit = (): void => onSubmitted();

    const script = document.createElement('script');
    script.src = WIDGET_SRC;
    script.async = true;
    script.dataset.render = 'button';
    script.dataset.widgetOperation = 'tokenize';
    script.dataset.publicKey = publicKey;
    script.addEventListener('load', () => {
      // The widget script renders its own button into the form: pressing it opens the modal.
      const button = form.querySelector('button');
      if (button) button.click();
      else finish(new Error('Wompi widget did not render'));
    });
    script.addEventListener('error', () => finish(new Error('Wompi widget failed to load')));

    form.appendChild(script);
    container.appendChild(form);
    document.body.appendChild(container);
    observer.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['hidden'] });
  });
}
