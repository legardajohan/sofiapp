import { create } from 'zustand';
import type { PeriodoCobro } from './types/index.js';

/**
 * Estado de UI del checkout, solo en memoria. Los datos fiscales NO viven aquí ni en
 * `localStorage`: son del formulario y del servidor.
 */
export interface Aceptaciones {
  /** Términos y Condiciones de SofiApp. */
  terminos: boolean;
  /** Política de Privacidad y de Tratamiento de Datos de SofiApp (Ley 1581). */
  politica: boolean;
  /** Términos y Condiciones de Wompi. */
  wompiTerminos: boolean;
  /** Autorización de datos personales de Wompi. */
  wompiDatos: boolean;
}

const SIN_ACEPTAR: Aceptaciones = { terminos: false, politica: false, wompiTerminos: false, wompiDatos: false };

interface CheckoutState {
  planId: string | null;
  periodo: PeriodoCobro | null;
  aceptaciones: Aceptaciones;
  elegirPlan: (planId: string) => void;
  elegirPeriodo: (periodo: PeriodoCobro) => void;
  aceptar: (clave: keyof Aceptaciones, valor: boolean) => void;
  /** Los términos cambiaron (409): hay que volver a aceptarlos. */
  reiniciarAceptaciones: () => void;
  reiniciar: () => void;
}

export const useCheckoutStore = create<CheckoutState>((set) => ({
  planId: null,
  periodo: null,
  aceptaciones: SIN_ACEPTAR,
  elegirPlan: (planId) => set({ planId }),
  elegirPeriodo: (periodo) => set({ periodo }),
  aceptar: (clave, valor) => set((s) => ({ aceptaciones: { ...s.aceptaciones, [clave]: valor } })),
  reiniciarAceptaciones: () => set({ aceptaciones: SIN_ACEPTAR }),
  reiniciar: () => set({ planId: null, periodo: null, aceptaciones: SIN_ACEPTAR }),
}));

export const todasAceptadas = (a: Aceptaciones): boolean => a.terminos && a.politica && a.wompiTerminos && a.wompiDatos;
