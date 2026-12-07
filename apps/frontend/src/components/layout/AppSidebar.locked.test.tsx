import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SidebarProvider } from '@/components/ui/sidebar';
import { useAuthStore } from '@/stores/authStore';
import { AppSidebar } from './AppSidebar.js';

vi.mock('@/components/layout/SidebarUserBar', () => ({ SidebarUserBar: () => <div>user-bar</div> }));
vi.mock('@/components/layout/SidebarLogo', () => ({ SidebarLogo: () => <div>logo</div> }));

beforeEach(() => {
  window.matchMedia =
    window.matchMedia ??
    ((q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, onchange: null, dispatchEvent: () => false }) as never);
  useAuthStore.setState({
    status: 'authenticated',
    user: { sub: 'u', nombre: 'Ana', rol: 'admin', rolEmpresa: 'administrador', esPrincipal: true },
  } as never);
});

function mount(locked: boolean, defaultOpen = true): void {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <SidebarProvider defaultOpen={defaultOpen}>
          <AppSidebar locked={locked} />
        </SidebarProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('AppSidebar locked', () => {
  it('disables every item but billing, without links or sub items', () => {
    mount(true);
    const bandeja = screen.getByText('Bandeja omnicanal').closest('[aria-disabled]');
    expect(bandeja).toHaveAttribute('aria-disabled', 'true');
    expect(screen.queryByRole('link', { name: 'Bandeja omnicanal' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Míos' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Facturación' })).toHaveAttribute('href', '/settings/billing');
  });

  it('shows the tooltip on keyboard focus', async () => {
    mount(true);
    const wrapper = screen.getByText('Bandeja omnicanal').closest('span[tabindex="0"]') as HTMLElement;
    act(() => wrapper.focus());
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Activa tu plan para usar esta sección');
  });

  it('shows the tooltip on keyboard focus with the sidebar collapsed', async () => {
    mount(true, false);
    const wrapper = screen.getByText('Bandeja omnicanal').closest('span[tabindex="0"]') as HTMLElement;
    expect(wrapper.querySelector('[aria-disabled="true"]')).not.toBeNull();
    act(() => wrapper.focus());
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Activa tu plan para usar esta sección');
  });

  it('behaves as always when not locked', () => {
    mount(false);
    expect(screen.getByRole('link', { name: 'Bandeja omnicanal' })).toBeInTheDocument();
    expect(screen.queryByText('Activa tu plan para usar esta sección')).not.toBeInTheDocument();
  });
});
