import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PlanCards } from './PlanCards.js';
import type { IPlan } from '../types/index.js';

const noop = (): void => {};

function makePlan(overrides: Partial<IPlan>): IPlan {
  return {
    _id: 'id',
    nombre: 'Plan',
    limites: { usuarios: 5, administradores: 1, mensajesMes: 1000, leads: 500, campanasMes: 3 },
    precio: 30,
    precios: { mensual: '100000', trimestral: null, semestral: null, anual: '960000' },
    pagable: true,
    tier: 1,
    featured: false,
    savingsPct: { mensual: null, trimestral: null, semestral: null, anual: 20 },
    activo: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('PlanCards', () => {
  it('glows by the featured flag, not by the periods on offer', () => {
    const { container } = render(
      <PlanCards
        plans={[
          makePlan({ _id: 'a', nombre: 'Basico' }), // has an annual price but is not featured
          makePlan({ _id: 'b', nombre: 'Pro', featured: true }),
        ]}
        onEdit={noop}
        onDelete={noop}
      />,
    );
    expect(container.querySelectorAll('[data-featured="true"]')).toHaveLength(1);
    expect(screen.getAllByText('Recomendado')).toHaveLength(1);
  });

  it('shows status, level and the edit and delete actions', () => {
    render(
      <PlanCards
        plans={[makePlan({ _id: 'a', nombre: 'Basico', tier: null, pagable: false })]}
        onEdit={noop}
        onDelete={noop}
      />,
    );
    expect(screen.getByText('activo')).toBeInTheDocument();
    expect(screen.getByText('No pagable')).toBeInTheDocument();
    expect(screen.getByText('Sin nivel')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Editar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Eliminar' })).toBeInTheDocument();
  });
});
