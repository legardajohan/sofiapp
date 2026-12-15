import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { useToast } from '@/components/toast';
import { conversationActionsApi, inboxApi } from '@/lib/api';
import { useSessionStore } from '@/session/session.store';
import { TestProviders, testQueryClient } from '@/test-utils';
import { conversation, message } from '../__fakes__/inbox-fixtures';
import { AssignSheet } from './assign-sheet';
import { ReportSheet } from './report-sheet';
import { StageSheet } from './stage-sheet';

// MOB-07 criteria 4 and 5: assign by role group, create the lead before its stage, report Sofi.

jest.mock('@/lib/api', () => ({
  inboxApi: { listTenantUsers: jest.fn(), listTags: jest.fn() },
  conversationActionsApi: {
    assign: jest.fn(),
    listStages: jest.fn(),
    getLead: jest.fn(),
    createLead: jest.fn(),
    updateLeadStage: jest.fn(),
    reportMessage: jest.fn(),
  },
}));

const inbox = jest.mocked(inboxApi);
const api = jest.mocked(conversationActionsApi);

function renderWith(node: React.ReactElement): Promise<unknown> {
  return render(<TestProviders client={testQueryClient()}>{node}</TestProviders>);
}

describe('conversation actions', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useSessionStore.setState({
      user: { sub: 'me', nombre: 'Yo', email: 'yo@e.co', rol: 'admin', rolEmpresa: 'asesor', tenantId: 't1', esPrincipal: false },
    } as never);
  });

  it('groups people by role with the principal first, and assigns', async () => {
    inbox.listTenantUsers.mockResolvedValue([
      { id: 'u2', nombre: 'Beto', rolEmpresa: 'asesor', activo: true, esPrincipal: false, coordinadorId: null },
      { id: 'u3', nombre: 'Zoe', rolEmpresa: 'administrador', activo: true, esPrincipal: true, coordinadorId: null },
      { id: 'me', nombre: 'Yo', rolEmpresa: 'asesor', activo: true, esPrincipal: false, coordinadorId: null },
    ]);
    api.assign.mockResolvedValue(conversation({ asignadoA: 'u2' }));
    const onClose = jest.fn();
    await renderWith(<AssignSheet conversation={conversation({ asignadoA: 'u1' })} open onClose={onClose} />);

    expect(await screen.findByText('Administradores')).toBeTruthy();
    expect(screen.getByText('Asesores')).toBeTruthy();
    expect(screen.getByText('Usuario principal')).toBeTruthy();
    expect(screen.getByLabelText('Yo (tú)')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Beto'));
    await waitFor(() => expect(api.assign).toHaveBeenCalledWith('c1', 'u2'));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it('takes the conversation for oneself', async () => {
    inbox.listTenantUsers.mockResolvedValue([]);
    api.assign.mockResolvedValue(conversation({ asignadoA: 'me' }));
    await renderWith(<AssignSheet conversation={conversation({ asignadoA: null, asignadoANombre: null })} open onClose={jest.fn()} />);

    await fireEvent.press(screen.getByLabelText('Asignármela'));
    await waitFor(() => expect(api.assign).toHaveBeenCalledWith('c1', 'me'));
  });

  it('without a lead offers «Crear lead», then the stage of the new lead', async () => {
    api.createLead.mockResolvedValue({ id: 'l1', nombre: 'Laura Gómez', telefono: '573001112233', estado: 'nuevo' });
    api.getLead.mockResolvedValue({ id: 'l1', nombre: 'Laura Gómez', telefono: '573001112233', estado: 'nuevo' });
    api.listStages.mockResolvedValue([
      { id: 's1', key: 'nuevo', label: 'Nuevo', color: '#64748b', orden: 0, activo: true },
      { id: 's2', key: 'interesado', label: 'Interesado', color: '#2563eb', orden: 1, activo: true },
    ]);
    api.updateLeadStage.mockResolvedValue({ id: 'l1', nombre: 'Laura Gómez', telefono: '573001112233', estado: 'interesado' });
    await renderWith(<StageSheet conversation={conversation({ leadId: null })} open onClose={jest.fn()} />);

    // The sheet title and the button both say «Crear lead»; the button comes last.
    await fireEvent.press(screen.getAllByText('Crear lead').at(-1)!);
    await waitFor(() =>
      expect(api.createLead).toHaveBeenCalledWith({ clienteId: 'c1', nombre: 'Laura Gómez', telefono: '573001112233' }),
    );
    // MOB-14 D17: «Lead creado» confirms it in the inbox, closable with the cross.
    expect(useToast.getState().toast).toMatchObject({ title: 'Lead creado', description: 'Laura Gómez entró al embudo.' });

    await fireEvent.press(await screen.findByLabelText('Interesado'));
    await waitFor(() => expect(api.updateLeadStage).toHaveBeenCalledWith('l1', 'interesado'));
  });

  it('reports one of Sofi’s answers with its reason and comment', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    api.reportMessage.mockResolvedValue({} as never);
    const sofi = message({ id: 'm7', direccion: 'outbound', sender: 'bot', texto: 'El curso es gratis' });
    await renderWith(<ReportSheet message={sofi} onClose={jest.fn()} />);

    await fireEvent.press(screen.getByLabelText('Incorrecto, Da información falsa o que no corresponde.'));
    await fireEvent.changeText(screen.getByPlaceholderText('¿Qué debió responder?'), 'Cuesta 200.000');
    await fireEvent.press(screen.getByText('Enviar reporte'));

    await waitFor(() =>
      expect(api.reportMessage).toHaveBeenCalledWith('m7', { reason: 'incorrect', comment: 'Cuesta 200.000' }),
    );
    await waitFor(() => expect(alert).toHaveBeenCalledWith('Reporte enviado', expect.any(String)));
    alert.mockRestore();
  });
});
