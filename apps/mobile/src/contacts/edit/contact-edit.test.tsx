import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { contactsApi } from '@/lib/api';
import { TestProviders, testQueryClient } from '@/test-utils';
import { contact, extracted, history, OPTIONS } from '../__fakes__/contact-fixtures';
import { ContactEditScreen } from './contact-edit-screen';

// MOB-12 criterion 4: same validation as the web, only what changed is sent, and the card shows it.

const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn() };
const mockPreventRemove = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useNavigation: () => ({ dispatch: jest.fn() }),
  usePreventRemove: (prevent: boolean, callback: unknown) => mockPreventRemove(prevent, callback),
}));
jest.mock('@/lib/api', () => ({
  contactsApi: { getHistory: jest.fn(), getOptions: jest.fn(), getFields: jest.fn(), update: jest.fn() },
}));

const api = jest.mocked(contactsApi);

function renderEdit(): Promise<unknown> {
  return render(
    <TestProviders client={testQueryClient()}>
      <ContactEditScreen contactId="c1" />
    </TestProviders>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  api.getHistory.mockResolvedValue(history());
  api.getOptions.mockResolvedValue(OPTIONS);
  api.getFields.mockResolvedValue([
    { id: 'f1', key: 'ciudad', label: 'Ciudad', tipoDato: 'texto', sensible: false, orden: 0, activo: true },
  ]);
  api.update.mockImplementation(async (_id, body) => contact({ ...body } as never));
});

it('starts without changes: «Guardar cambios» is off and leaving is free', async () => {
  await renderEdit();
  expect(await screen.findByDisplayValue('Laura Gómez')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeDisabled();
  expect(mockPreventRemove).toHaveBeenLastCalledWith(false, expect.any(Function));
});

it('shows a validation error without calling the API', async () => {
  await renderEdit();
  await fireEvent.changeText(await screen.findByLabelText('Teléfono'), '+57 300');
  expect(screen.getByText('Solo dígitos, con indicativo y sin «+»: 573001112233.')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Correo'), 'laura@');
  expect(screen.getByText('Escribe un correo válido, como ana@empresa.com.')).toBeTruthy();
  await fireEvent.press(screen.getByText('Guardar cambios'));
  expect(api.update).not.toHaveBeenCalled();
});

it('saves only what changed and goes back once saved', async () => {
  await renderEdit();
  await fireEvent.changeText(await screen.findByLabelText('Nombre'), 'Laura María Gómez');
  expect(mockPreventRemove).toHaveBeenLastCalledWith(true, expect.any(Function));
  await fireEvent.press(screen.getByText('Guardar cambios'));

  await waitFor(() => expect(api.update).toHaveBeenCalledWith('c1', { nombre: 'Laura María Gómez' }));
  await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
});

it('picks an option from the catalog', async () => {
  await renderEdit();
  await fireEvent.press(await screen.findByLabelText('Objeción: sin elegir'));
  await fireEvent.press(screen.getByLabelText('Tiempo'));
  await fireEvent.press(screen.getByText('Guardar cambios'));
  await waitFor(() => expect(api.update).toHaveBeenCalledWith('c1', { objecionPrincipal: 'tiempo' }));
});

it('without permission the email and document cannot be edited and are never seeded', async () => {
  api.getHistory.mockResolvedValue(
    history({ contacto: contact({ puedeVerSensibles: false, correo: 'l••••@correo.com' }), datosExtraidos: extracted() }),
  );
  await renderEdit();
  const email = await screen.findByLabelText('Correo');
  expect(email.props.editable).toBe(false);
  expect(email.props.value).toBe('');
  expect(screen.getByLabelText('Documento').props.editable).toBe(false);
});

it('fills gaps from the AI extraction and says so', async () => {
  api.getHistory.mockResolvedValue(history({ contacto: contact({ nombre: null }), datosExtraidos: extracted() }));
  await renderEdit();
  expect(await screen.findByDisplayValue('Laura Gómez Ruiz')).toBeTruthy();
  expect(screen.getByText(/vienen de la extracción por IA/)).toBeTruthy();
});
