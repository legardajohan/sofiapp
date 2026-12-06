import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { PaymentHistoryTable } from './PaymentHistoryTable.js';
import { PAYMENTS_WITH_RENEWAL } from '../billing.test-fixtures.js';

describe('PaymentHistoryTable — origin badge (HU-BILL-12 CA 16)', () => {
  it('marks only automatic renewals', () => {
    render(<PaymentHistoryTable data={PAYMENTS_WITH_RENEWAL} loading={false} page={1} onPage={() => undefined} />);
    const rows = screen.getAllByRole('row').slice(1);
    expect(within(rows[0]!).getByText('Cobro automático')).toBeInTheDocument();
    expect(within(rows[1]!).queryByText('Cobro automático')).not.toBeInTheDocument();
  });
});
