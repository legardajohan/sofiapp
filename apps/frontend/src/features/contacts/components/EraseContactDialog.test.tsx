import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { EraseContactDialog } from './EraseContactDialog.js';
import { eraseContact } from '../api.js';

vi.mock('../api.js', () => ({ eraseContact: vi.fn() }));
const mockErase = vi.mocked(eraseContact);
const onErased = vi.fn();

async function openDialog(): Promise<void> {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <EraseContactDialog contactId="c-1" contactName="Ana" onErased={onErased} />
    </QueryClientProvider>,
  );
  await userEvent.click(screen.getByRole('button', { name: 'Eliminar datos del contacto' }));
}

describe('EraseContactDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockErase.mockResolvedValue(undefined);
  });

  it('only erases after typing the exact word', async () => {
    await openDialog();
    const confirm = screen.getByRole('button', { name: 'Eliminar datos' });
    const input = screen.getByLabelText('Escribe ELIMINAR para confirmar');

    await userEvent.type(input, 'eliminar{Enter}');
    expect(confirm).toBeDisabled();
    expect(mockErase).not.toHaveBeenCalled();

    await userEvent.clear(input);
    await userEvent.type(input, 'ELIMINAR');
    await userEvent.click(confirm);
    expect(mockErase).toHaveBeenCalledWith('c-1');
    await waitFor(() => expect(onErased).toHaveBeenCalledTimes(1));
  });

  it('stays open and explains a failure', async () => {
    mockErase.mockRejectedValue(new Error('network'));
    await openDialog();
    await userEvent.type(screen.getByLabelText('Escribe ELIMINAR para confirmar'), 'ELIMINAR{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudieron eliminar los datos.');
    expect(onErased).not.toHaveBeenCalled();
  });
});
