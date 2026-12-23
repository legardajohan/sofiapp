import type { CompanyRole } from '@sofiapp/shared/auth';
import { MORE_ENTRIES, moreEntriesFor } from './mobile-nav-config';

// MOB-10 criteria 1, 2 and 10: «Más» by company role, with the web's constants; never billing.
const user = (rolEmpresa: CompanyRole) => ({ rol: 'admin' as const, rolEmpresa });
const labels = (rolEmpresa: CompanyRole): string[] => moreEntriesFor(user(rolEmpresa)).map((e) => e.label);

describe('moreEntriesFor', () => {
  it('lists every entry in order for the administrator', () => {
    expect(labels('administrador')).toEqual([
      'Embudo',
      'Etapas',
      'Etiquetas',
      'Campañas',
      'Reportes',
      'Usuarios',
      'Asistente IA › Reportes',
      'Ajustes',
    ]);
  });

  it('shows Usuarios to the coordinator', () => {
    expect(labels('coordinador')).toContain('Usuarios');
  });

  it('hides Usuarios from the asesor, who keeps the rest', () => {
    expect(labels('asesor')).not.toContain('Usuarios');
    expect(labels('asesor')).toContain('Ajustes');
    expect(labels('asesor')).toHaveLength(MORE_ENTRIES.length - 1);
  });

  it('shows nothing without a company user', () => {
    expect(moreEntriesFor(null)).toEqual([]);
    expect(moreEntriesFor({ rol: 'superadmin' })).toEqual([]);
  });

  it('never has an entry about billing, plans or payments', () => {
    const text = JSON.stringify(MORE_ENTRIES.map((e) => [e.label, e.href]));
    expect(text).not.toMatch(/factur|billing|plan|pago|precio/i);
  });
});
