import { beforeAll, describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '@/components/theme/ThemeProvider';
import { LoginPage } from './LoginPage.js';

function renderLogin(): void {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <MemoryRouter>
          <LoginPage />
        </MemoryRouter>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

describe('LoginPage — mostrar/ocultar contraseña', () => {
  // jsdom no trae `matchMedia`, que el ThemeProvider necesita al montarse.
  beforeAll(() => {
    window.matchMedia = ((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    })) as typeof window.matchMedia;
  });

  it('la contraseña nace oculta y el botón la muestra y la vuelve a ocultar', async () => {
    renderLogin();
    const campo = screen.getByLabelText('Contraseña');
    expect(campo).toHaveAttribute('type', 'password');

    await userEvent.click(screen.getByRole('button', { name: 'Mostrar contraseña' }));
    expect(campo).toHaveAttribute('type', 'text');
    const ocultar = screen.getByRole('button', { name: 'Ocultar contraseña' });
    expect(ocultar).toHaveAttribute('aria-pressed', 'true');

    await userEvent.click(ocultar);
    expect(campo).toHaveAttribute('type', 'password');
  });

  it('el botón no envía el formulario y conserva lo escrito', async () => {
    renderLogin();
    const campo = screen.getByLabelText('Contraseña');
    await userEvent.type(campo, 'secreto123');

    await userEvent.click(screen.getByRole('button', { name: 'Mostrar contraseña' }));
    expect(campo).toHaveValue('secreto123');
    expect(screen.getByRole('button', { name: 'Ingresar' })).toBeEnabled();
  });
});
