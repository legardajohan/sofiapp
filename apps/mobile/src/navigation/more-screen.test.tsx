import { fireEvent, render, screen } from '@testing-library/react-native';
import type { CompanyRole } from '@sofiapp/shared/auth';
import { useSessionStore } from '@/session/session.store';
import { TestProviders, testQueryClient } from '@/test-utils';
import { MoreScreen } from './more-screen';

// MOB-10 criteria 1 and 2: «Más» by company role, and each entry opens its screen.
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, back: jest.fn() }) }));

function signIn(rolEmpresa: CompanyRole): void {
  useSessionStore.setState({
    status: 'signed-in',
    user: {
      sub: 'u1',
      nombre: 'Ana',
      email: 'ana@empresa.co',
      rol: 'admin',
      rolEmpresa,
      tenantId: 't1',
      esPrincipal: false,
      puedeGestionarAdministradores: false,
    },
  });
}

async function renderScreen(): Promise<void> {
  await render(
    <TestProviders client={testQueryClient()}>
      <MoreScreen />
    </TestProviders>,
  );
}

describe('MoreScreen', () => {
  beforeEach(() => jest.clearAllMocks());

  it.each<CompanyRole>(['administrador', 'coordinador'])('shows Usuarios to the %s', async (role) => {
    signIn(role);
    await renderScreen();
    expect(screen.getByText('Usuarios')).toBeOnTheScreen();
    expect(screen.getByText('Ajustes')).toBeOnTheScreen();
  });

  it('hides Usuarios from the asesor', async () => {
    signIn('asesor');
    await renderScreen();
    expect(screen.queryByText('Usuarios')).toBeNull();
    expect(screen.getByText('Embudo')).toBeOnTheScreen();
    expect(screen.getByText('Asistente IA › Reportes')).toBeOnTheScreen();
  });

  // MOB-16 criterion 7: Campañas follows SETTINGS_ROLES (every company role today).
  it.each<CompanyRole>(['administrador', 'coordinador', 'asesor'])('shows Campañas to the %s', async (role) => {
    signIn(role);
    await renderScreen();
    await fireEvent.press(screen.getByText('Campañas'));
    expect(mockPush).toHaveBeenCalledWith('/campaigns');
  });

  // MOB-17 criterion 7: Reportes follows REPORTS_ROLES (every company role today).
  it.each<CompanyRole>(['administrador', 'coordinador', 'asesor'])('shows Reportes to the %s', async (role) => {
    signIn(role);
    await renderScreen();
    await fireEvent.press(screen.getByText('Reportes'));
    expect(mockPush).toHaveBeenCalledWith('/reports');
  });

  it('opens the screen of an entry', async () => {
    signIn('asesor');
    await renderScreen();
    await fireEvent.press(screen.getByTestId('more-settings'));
    expect(mockPush).toHaveBeenCalledWith('/settings');
  });
});
