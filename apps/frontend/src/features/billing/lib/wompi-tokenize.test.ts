import { afterEach, describe, expect, it, vi } from 'vitest';
import { TOKEN_FIELD, extractCardToken, tokenizeCard } from './wompi-tokenize.js';

function formData(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.append(key, value);
  return data;
}

describe('extractCardToken', () => {
  it.each(['tok_test_abc123', 'tok_prod_1_abc-DEF_9'])('accepts %s', (token) => {
    expect(extractCardToken(formData({ [TOKEN_FIELD]: token, payment_source_type: 'CARD' }))).toBe(token);
  });

  it.each([[{}], [{ [TOKEN_FIELD]: '' }], [{ [TOKEN_FIELD]: 'nope' }], [{ other: 'tok_test_abc' }]])(
    'rejects %j',
    (fields) => {
      expect(extractCardToken(formData(fields))).toBeNull();
    },
  );
});

/** Fake widget: when the script is "loaded" it paints its button into the parent form, like the real one. */
function fakeWidget(onOpen: (form: HTMLFormElement) => void): { script: () => HTMLScriptElement | null } {
  const original = document.body.appendChild.bind(document.body);
  vi.spyOn(document.body, 'appendChild').mockImplementation(<T extends Node>(node: T): T => {
    const result = original(node);
    const script = (node as unknown as HTMLElement).querySelector?.('script');
    if (script) {
      const form = script.parentElement as HTMLFormElement;
      queueMicrotask(() => {
        const button = document.createElement('button');
        button.type = 'submit';
        button.addEventListener('click', (event) => {
          event.preventDefault();
          onOpen(form);
        });
        form.appendChild(button);
        script.dispatchEvent(new Event('load'));
      });
    }
    return result;
  });
  return { script: () => document.querySelector('script[data-widget-operation="tokenize"]') };
}

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('tokenizeCard', () => {
  const appendFields = (form: HTMLFormElement, token: string): void => {
    for (const [name, value] of [[TOKEN_FIELD, token], ['payment_source_type', 'CARD']] as const) {
      const input = document.createElement('input');
      input.type = 'hidden';
      input.name = name;
      input.value = value;
      form.appendChild(input);
    }
  };

  it('mounts the tokenize script with the public key and resolves the token without navigating', async () => {
    const consoleSpies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m));
    let submitEvent: Event | null = null;
    const widget = fakeWidget((form) => {
      form.addEventListener('submit', (e) => (submitEvent = e));
      appendFields(form, 'tok_test_secret123');
      form.submit();
    });
    const promise = tokenizeCard('pub_test_x');
    const script = widget.script();
    expect(script?.src).toBe('https://checkout.wompi.co/widget.js');
    expect(script?.dataset.render).toBe('button');
    expect(script?.dataset.publicKey).toBe('pub_test_x');
    await expect(promise).resolves.toEqual({ status: 'token', token: 'tok_test_secret123' });
    expect(submitEvent).toBeNull();
    expect(document.querySelector('form')).toBeNull();
    for (const spy of consoleSpies) expect(spy).not.toHaveBeenCalled();
  });

  it('also reads the token from a real submit event, which is default-prevented', async () => {
    fakeWidget((form) => {
      appendFields(form, 'tok_prod_1_abc');
      const event = new Event('submit', { cancelable: true });
      form.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
    });
    await expect(tokenizeCard('pub_prod_x')).resolves.toEqual({ status: 'token', token: 'tok_prod_1_abc' });
    expect(document.querySelector('form')).toBeNull();
  });

  it('resolves closed when the widget modal is hidden again without a token', async () => {
    const modal = document.createElement('div');
    modal.className = 'waybox-modal';
    document.body.appendChild(modal);
    fakeWidget(() => {
      modal.hidden = true;
    });
    await expect(tokenizeCard('pub_test_x')).resolves.toEqual({ status: 'closed' });
    expect(document.querySelector('form')).toBeNull();
  });

  it('rejects an invalid token with a fixed message that does not include the value', async () => {
    fakeWidget((form) => {
      appendFields(form, 'not-a-token-SECRET');
      form.submit();
    });
    const error = await tokenizeCard('pub_test_x').catch((e: unknown) => e as Error);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toBe('Invalid card token');
    expect((error as Error).message).not.toContain('SECRET');
    expect(document.querySelector('form')).toBeNull();
  });

  it('rejects when the script fails to load and unmounts', async () => {
    vi.spyOn(document.body, 'appendChild').mockImplementation(<T extends Node>(node: T): T => {
      Element.prototype.appendChild.call(document.body, node);
      queueMicrotask(() => (node as unknown as HTMLElement).querySelector('script')?.dispatchEvent(new Event('error')));
      return node;
    });
    await expect(tokenizeCard('pub_test_x')).rejects.toThrow('Wompi widget failed to load');
    expect(document.querySelector('form')).toBeNull();
  });
});
