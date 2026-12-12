import { PortalHost } from '@rn-primitives/portal';
import { createApiError } from '@sofiapp/api-client';
import { SENSITIVE_DATA_REASON } from '@sofiapp/core';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { contactsApi, conversationActionsApi } from '@/lib/api';
import { TestProviders, testQueryClient } from '@/test-utils';
import { conversation } from '@/inbox/__fakes__/inbox-fixtures';
import { contact, extracted, history, note, OPTIONS } from './__fakes__/contact-fixtures';
import { ContactScreen } from './contact-screen';

// MOB-12 criteria 1–3, 5, 6 and 8: the card, the three states of a sensitive value, permissions,
// the extraction with partial confirmation, the summary and the lead.

const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
jest.mock('@/lib/api', () => ({
  contactsApi: {
    getHistory: jest.fn(),
    getOptions: jest.fn(),
    getFields: jest.fn(),
    extract: jest.fn(),
    confirmExtraction: jest.fn(),
    generateSummary: jest.fn(),
    listNotes: jest.fn(),
    createNote: jest.fn(),
    updateNote: jest.fn(),
    deleteNote: jest.fn(),
  },
  conversationActionsApi: {
    getOverview: jest.fn(),
    getLead: jest.fn(),
    listStages: jest.fn(),
  },
}));

const api = jest.mocked(contactsApi);
const actions = jest.mocked(conversationActionsApi);

function renderCard(): Promise<unknown> {
  return render(
    <TestProviders client={testQueryClient()}>
      <ContactScreen contactId="c1" />
      <PortalHost />
    </TestProviders>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  api.getHistory.mockResolvedValue(history());
  api.getOptions.mockResolvedValue(OPTIONS);
  api.listNotes.mockResolvedValue({ data: [], page: 1, limit: 20, total: 0 });
  actions.getOverview.mockResolvedValue({
    conversation: conversation(),
    resumen: null,
    semaforoIA: null,
    permisos: { verResumen: true, generarResumen: true, verSensibles: true },
  });
});

describe('contact card (criterion 1)', () => {
  it('shows the data, catalogs, tags, custom fields and history; asks only for the total of messages', async () => {
    await renderCard();
    expect(await screen.findByText('Laura Gómez')).toBeTruthy();
    expect(screen.getByText('Alto')).toBeTruthy();
    expect(screen.getByText('Caliente')).toBeTruthy();
    expect(screen.getByText('Ciudad')).toBeTruthy();
    expect(screen.getByText('Cali')).toBeTruthy();
    expect(screen.getByText('42')).toBeTruthy();
    expect(api.getHistory).toHaveBeenCalledWith('c1', { limit: 1 });
  });

  it('«Editar datos» opens the edit form', async () => {
    await renderCard();
    await fireEvent.press(await screen.findByText('Editar datos'));
    expect(mockRouter.push).toHaveBeenCalledWith('/contacts/c1/edit');
  });
});

describe('sensitive value (criterion 2)', () => {
  it('shows a value in clear, and «Sin registrar» when there is none', async () => {
    await renderCard();
    expect(await screen.findByText('laura@correo.com')).toBeTruthy();
    // The document is null: empty, not hidden.
    expect(screen.getAllByText('Sin registrar').length).toBeGreaterThan(0);
    expect(screen.queryByLabelText(new RegExp(SENSITIVE_DATA_REASON))).toBeNull();
  });

  it('shows a value hidden by permission with the lock and the reason, exactly as the backend sent it', async () => {
    api.getHistory.mockResolvedValue(
      history({ contacto: contact({ puedeVerSensibles: false, correo: 'l••••@correo.com', documento: '••••4050' }) }),
    );
    await renderCard();
    expect(await screen.findByLabelText(`l••••@correo.com. ${SENSITIVE_DATA_REASON}`)).toBeTruthy();
    expect(screen.getByLabelText(`••••4050. ${SENSITIVE_DATA_REASON}`)).toBeTruthy();
    expect(screen.queryByText('laura@correo.com')).toBeNull();
  });
});

describe('without sensitive-data permission (criterion 3)', () => {
  it('locks the summary and hides the notes without asking for them', async () => {
    api.getHistory.mockResolvedValue(history({ contacto: contact({ puedeVerSensibles: false, correo: null }) }));
    await renderCard();
    expect(await screen.findByText(SENSITIVE_DATA_REASON)).toBeTruthy();
    expect(screen.queryByText('Generar resumen')).toBeNull();
    expect(screen.queryByText('Notas')).toBeNull();
    expect(api.listNotes).not.toHaveBeenCalled();
  });

  it('hides the notes when the API answers 403', async () => {
    api.listNotes.mockRejectedValue(createApiError(403, { message: 'Sin permiso' }));
    await renderCard();
    await screen.findByText('Laura Gómez');
    await waitFor(() => expect(api.listNotes).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByText('Notas')).toBeNull());
  });
});

describe('AI extraction (criterion 5)', () => {
  it('confirming one field sends only that field', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    api.getHistory.mockResolvedValue(history({ datosExtraidos: extracted() }));
    api.confirmExtraction.mockResolvedValue({
      contacto: contact({ nombre: 'Laura Gómez Ruiz' }),
      datosExtraidos: extracted({ confirmados: ['nombreCompleto'] }),
      aplicados: ['nombreCompleto'],
      omitidos: [],
    });
    await renderCard();

    // The WhatsApp phone is never offered.
    expect(screen.queryByLabelText('Confirmar el teléfono')).toBeNull();
    await fireEvent.press(await screen.findByLabelText('Confirmar el nombre completo'));

    await waitFor(() => expect(api.confirmExtraction).toHaveBeenCalledWith('c1', ['nombreCompleto']));
    await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith('Datos confirmados', 'El nombre entró en la ficha.'));
  });

  it('«Confirmar todo» sends every pending field and «Extraer datos» runs the AI', async () => {
    api.getHistory.mockResolvedValue(history({ datosExtraidos: extracted({ confirmados: ['interes'] }) }));
    api.confirmExtraction.mockResolvedValue({ contacto: contact(), datosExtraidos: extracted(), aplicados: [], omitidos: [] });
    api.extract.mockResolvedValue(extracted());
    await renderCard();

    await fireEvent.press(await screen.findByText('Confirmar todo'));
    await waitFor(() => expect(api.confirmExtraction).toHaveBeenCalledWith('c1', ['nombreCompleto', 'correo']));
    await fireEvent.press(screen.getByText('Extraer de nuevo'));
    await waitFor(() => expect(api.extract).toHaveBeenCalledWith('c1'));
  });
});

describe('AI summary (criterion 6)', () => {
  it('generates a summary', async () => {
    api.generateSummary.mockResolvedValue({ texto: 'Quiere inglés', generadoAt: '2026-12-11T10:00:00.000Z', desactualizado: false });
    await renderCard();
    await fireEvent.press(await screen.findByText('Generar resumen'));
    await waitFor(() => expect(api.generateSummary).toHaveBeenCalledWith('c1'));
  });

  it('marks a stale summary and offers to update it', async () => {
    api.getHistory.mockResolvedValue(
      history({ resumen: { texto: 'Pidió los horarios.', generadoAt: '2026-12-01T10:00:00.000Z', desactualizado: true } }),
    );
    await renderCard();
    expect(await screen.findByText('Pidió los horarios.')).toBeTruthy();
    expect(screen.getByText('Desactualizado')).toBeTruthy();
    expect(screen.getByText('Actualizar resumen')).toBeTruthy();
  });
});

describe('lead (criterion 8)', () => {
  it('offers to convert a contact without a lead', async () => {
    await renderCard();
    expect(await screen.findByText('Convertir en lead')).toBeTruthy();
  });

  it('shows the lead and its stage', async () => {
    api.getHistory.mockResolvedValue(history({ contacto: contact({ leadId: 'l1' }) }));
    actions.getLead.mockResolvedValue({ id: 'l1', nombre: 'Laura G.', telefono: '573001112233', estado: 'en_gestion' });
    actions.listStages.mockResolvedValue([
      { id: 's1', key: 'en_gestion', label: 'En gestión', color: '#3b82f6', orden: 1, activo: true } as never,
    ]);
    await renderCard();
    expect(await screen.findByText('Laura G.')).toBeTruthy();
    expect(await screen.findByText('En gestión')).toBeTruthy();
    expect(screen.getByText('Cambiar etapa')).toBeTruthy();
  });
});

describe('notes list', () => {
  it('shows the notes with their author', async () => {
    api.listNotes.mockResolvedValue({ data: [note()], page: 1, limit: 20, total: 1 });
    await renderCard();
    expect(await screen.findByText('Llamar el lunes')).toBeTruthy();
  });
});
