import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert, type AlertButton } from 'react-native';
import { contactsApi } from '@/lib/api';
import { TestProviders, testQueryClient } from '@/test-utils';
import { note } from '../__fakes__/contact-fixtures';
import { NotesCard } from './notes-card';

// MOB-12 criterion 7: create, edit and delete notes; a note marked as pending with day, time and
// how early to be reminded.

jest.mock('@/lib/api', () => ({
  contactsApi: { listNotes: jest.fn(), createNote: jest.fn(), updateNote: jest.fn(), deleteNote: jest.fn() },
}));

const api = jest.mocked(contactsApi);

function renderNotes(): Promise<unknown> {
  return render(
    <TestProviders client={testQueryClient()}>
      <NotesCard contactId="c1" allowed />
    </TestProviders>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  api.listNotes.mockResolvedValue({ data: [note()], page: 1, limit: 20, total: 1 });
  api.createNote.mockResolvedValue(note({ id: 'n2' }));
  api.updateNote.mockResolvedValue(note());
  api.deleteNote.mockResolvedValue(undefined);
});

it('creates a plain note and starts clean again', async () => {
  await renderNotes();
  await fireEvent.changeText(await screen.findByLabelText('Texto de la nota'), '  Enviar horarios  ');
  await fireEvent.press(screen.getByText('Guardar nota'));

  await waitFor(() => expect(api.createNote).toHaveBeenCalledWith('c1', { texto: 'Enviar horarios', pendiente: false }));
  await waitFor(() => expect(screen.getByLabelText('Texto de la nota').props.value).toBe(''));
});

it('creates a pending note with day, time and reminder', async () => {
  await renderNotes();
  await fireEvent.changeText(await screen.findByLabelText('Texto de la nota'), 'Llamar para cerrar');
  await fireEvent.press(screen.getByLabelText('Marcar como pendiente'));

  await fireEvent.press(screen.getByLabelText(/^Fecha del pendiente/));
  await fireEvent(screen.getByTestId('pending-day-picker'), 'valueChange', {}, new Date(2026, 11, 20));
  await fireEvent.press(screen.getByLabelText('Hora del pendiente: todo el día'));
  await fireEvent(screen.getByTestId('pending-time-picker'), 'valueChange', {}, new Date(2026, 11, 20, 9, 30));
  expect(screen.queryByTestId('pending-time-picker')).toBeNull();
  await fireEvent.press(screen.getByText('10 min antes'));
  await fireEvent.press(screen.getByText('Guardar nota'));

  await waitFor(() =>
    expect(api.createNote).toHaveBeenCalledWith('c1', {
      texto: 'Llamar para cerrar',
      pendiente: true,
      programadoDia: '2026-12-20',
      programadoHora: '09:30',
      avisoAntesMin: 10,
    }),
  );
});

it('a failed save keeps what was typed', async () => {
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  api.createNote.mockRejectedValue(new Error('offline'));
  await renderNotes();
  await fireEvent.changeText(await screen.findByLabelText('Texto de la nota'), 'No perder esto');
  await fireEvent.press(screen.getByText('Guardar nota'));

  await waitFor(() => expect(Alert.alert).toHaveBeenCalled());
  expect(screen.getByLabelText('Texto de la nota').props.value).toBe('No perder esto');
});

it('edits the text of a note, sending only what changed', async () => {
  await renderNotes();
  await fireEvent.press(await screen.findByLabelText('Acciones de la nota'));
  await fireEvent.press(screen.getByText('Editar'));
  const fields = screen.getAllByLabelText('Texto de la nota');
  await fireEvent.changeText(fields[fields.length - 1]!, 'Llamar el martes');
  await fireEvent.press(screen.getByText('Guardar'));

  await waitFor(() => expect(api.updateNote).toHaveBeenCalledWith('c1', 'n1', { texto: 'Llamar el martes' }));
});

it('marks a note as pending from its menu', async () => {
  await renderNotes();
  await fireEvent.press(await screen.findByLabelText('Acciones de la nota'));
  // The new-note form has a switch with the same words; the menu row is the last one.
  const rows = screen.getAllByText('Marcar como pendiente');
  await fireEvent.press(rows[rows.length - 1]!);
  await waitFor(() => expect(api.updateNote).toHaveBeenCalledWith('c1', 'n1', { pendiente: true }));
});

it('deletes a note after confirming', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  await renderNotes();
  await fireEvent.press(await screen.findByLabelText('Acciones de la nota'));
  await fireEvent.press(screen.getByText('Eliminar'));

  expect(alert).toHaveBeenCalledWith('¿Eliminar esta nota?', expect.any(String), expect.any(Array));
  const buttons = alert.mock.calls[0]?.[2] as AlertButton[];
  buttons.find((b) => b.text === 'Eliminar')?.onPress?.();
  await waitFor(() => expect(api.deleteNote).toHaveBeenCalledWith('c1', 'n1'));
});

it('shows the schedule of a pending note in words', async () => {
  api.listNotes.mockResolvedValue({
    data: [note({ pendiente: true, programadoDia: '2020-01-01', programadoHora: '09:00', estadoPendiente: 'abierto' })],
    page: 1,
    limit: 20,
    total: 1,
  });
  await renderNotes();
  expect(await screen.findByText(/^Vencido · /)).toBeTruthy();
});
