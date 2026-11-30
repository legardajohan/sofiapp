import type { IPlan } from '../features/plan/plan.types.js';

/** A catalog plan as created by the seed and `migrate:plan-catalog` (inactive, no prices). */
export type NewCatalogPlan = IPlan & { tier: number; featured: boolean };

/**
 * New catalog (ADR 0024): Starter, Pro, Enterprise. Limits and profiles below are PLACEHOLDERS
 * (copied from the legacy Básico, Estándar and Pro). The real limits and prices are loaded by the
 * superadmin in the UI, who then activates the plan (open question 2 of plan 04).
 * No `precios`: the plans stay inactive and not payable until priced.
 */
export const NEW_PLAN_CATALOG: ReadonlyArray<NewCatalogPlan> = [
  {
    nombre: 'Starter',
    tier: 1,
    featured: false,
    descripcion: 'Lo esencial para captar y atender tus primeros clientes.',
    limites: { usuarios: 3, administradores: 3, mensajesMes: 1000, leads: 500, campanasMes: 2 },
    perfilesPermitidos: ['vendedor', 'asesor_comercial'],
    precio: 0,
    activo: false,
  },
  {
    nombre: 'Pro',
    tier: 2,
    featured: true,
    descripcion: 'Para equipos en crecimiento que necesitan más volumen y coordinación.',
    limites: { usuarios: 10, administradores: 10, mensajesMes: 5000, leads: 5000, campanasMes: 10 },
    perfilesPermitidos: ['vendedor', 'asesor_comercial', 'coordinador'],
    precio: 0,
    activo: false,
  },
  {
    nombre: 'Enterprise',
    tier: 3,
    featured: false,
    descripcion: 'Máxima capacidad: operación comercial completa con todos los perfiles.',
    limites: { usuarios: 50, administradores: 20, mensajesMes: 50000, leads: 50000, campanasMes: 100 },
    perfilesPermitidos: ['vendedor', 'asesor_comercial', 'coordinador', 'director', 'gerente'],
    precio: 0,
    activo: false,
  },
];
