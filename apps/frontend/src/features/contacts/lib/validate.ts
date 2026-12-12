/**
 * Validación del formulario de la ficha. MOB-12: las reglas viven en `@sofiapp/core`
 * (`contact-form.ts`), las mismas que usa el móvil. Es un espejo de `cliente.validation.ts`, no un
 * sustituto: el servidor sigue siendo la autoridad.
 */
export {
  validateContactForm as validarFicha,
  hasContactFormErrors as hayErrores,
  isBlankAttribute as estaVacio,
} from '@sofiapp/core';
export type {
  ContactFormErrors as ErroresFormulario,
  ContactAttributeErrors as ErroresAtributos,
} from '@sofiapp/core';
