import type {
  AdvisorActivityDTO,
  AdvisorReportDTO,
  HandoffRateDTO,
  PeakHoursDTO,
  TopProductsDTO,
} from '@sofiapp/shared/reports';

const rango = { desde: '2026-11-15', hasta: '2026-12-14' };
const generadoAt = '2026-12-14T15:00:00.000Z';

export function advisorReport(overrides: Partial<AdvisorReportDTO> = {}): AdvisorReportDTO {
  return {
    generadoAt,
    rango,
    totales: { asesores: 2, conversacionesAtendidas: 60, asignadasActivas: 9, ventas: 12, tasaCierre: 0.2, segundosActivos: 36000 },
    porAsesor: [
      {
        asesorId: 'a1',
        nombre: 'Ana Ruiz',
        rolEmpresa: 'asesor',
        // In the team of the coordinator `0123456789abcdef01234567`.
        coordinadorId: '0123456789abcdef01234567',
        esPrincipal: false,
        activo: true,
        conversacionesAtendidas: 40,
        asignadasActivas: 5,
        ventas: 10,
        tasaCierre: 0.25,
        segundosActivos: 25200,
      },
      {
        asesorId: 'a2',
        nombre: 'Bruno Díaz',
        rolEmpresa: 'asesor',
        coordinadorId: null,
        esPrincipal: false,
        activo: false,
        conversacionesAtendidas: 20,
        asignadasActivas: 4,
        ventas: 2,
        tasaCierre: 0.1,
        segundosActivos: 10800,
      },
    ],
    sinAsignar: { conversacionesAtendidas: 3, ventas: 1 },
    ...overrides,
  };
}

export function advisorActivity(overrides: Partial<AdvisorActivityDTO> = {}): AdvisorActivityDTO {
  return {
    generadoAt,
    rango,
    timezone: 'America/Bogota',
    granularidad: 'dia',
    asesores: [
      { asesorId: 'a1', nombre: 'Ana Ruiz', rolEmpresa: 'asesor', coordinadorId: null, esPrincipal: false, totalSegundos: 5400 },
      { asesorId: 'a2', nombre: 'Bruno Díaz', rolEmpresa: 'asesor', coordinadorId: null, esPrincipal: false, totalSegundos: 3600 },
    ],
    periodos: [
      { periodo: '2026-12-13', totalSegundos: 7200, porAsesor: [{ asesorId: 'a1', segundos: 3600 }, { asesorId: 'a2', segundos: 3600 }] },
      { periodo: '2026-12-14', totalSegundos: 1800, porAsesor: [{ asesorId: 'a1', segundos: 1800 }] },
    ],
    ...overrides,
  };
}

export function handoffRate(overrides: Partial<HandoffRateDTO> = {}): HandoffRateDTO {
  return {
    generadoAt,
    rango,
    conversacionesIa: 100,
    transferidas: 25,
    resueltasPorIa: 75,
    handoffsRegistrados: 25,
    tasaEscalamiento: 0.25,
    transferidasPorMotivo: [
      { motivo: 'explicit_request', conversaciones: 15 },
      { motivo: 'intent_purchase', conversaciones: 10 },
      { motivo: 'low_confidence', conversaciones: 0 },
    ],
    ...overrides,
  };
}

export function topProducts(overrides: Partial<TopProductsDTO> = {}): TopProductsDTO {
  return {
    generadoAt,
    rango,
    catalogoDisponible: true,
    totalConsultas: 120,
    clasificadas: 100,
    sinClasificar: 20,
    ranking: [
      { clave: 'p1', nombre: 'Curso Pre-ICFES', enCatalogo: true, conversaciones: 60, share: 0.6 },
      { clave: 'p2', nombre: 'Simulacro', enCatalogo: false, conversaciones: 30, share: 0.3 },
    ],
    otros: { conversaciones: 10, share: 0.1 },
    restantes: { productos: 0, conversaciones: 0, share: 0 },
    ...overrides,
  };
}

export function peakHours(overrides: Partial<PeakHoursDTO> = {}): PeakHoursDTO {
  return {
    generadoAt,
    rango,
    timezone: 'America/Bogota',
    totales: { mensajes: 50, entrantes: 30, salientes: 20 },
    porHora: Array.from({ length: 24 }, (_, hora) =>
      hora === 10 ? { hora, total: 30, entrantes: 20, salientes: 10 } : hora === 15 ? { hora, total: 20, entrantes: 10, salientes: 10 } : { hora, total: 0, entrantes: 0, salientes: 0 },
    ),
    porDia: [
      { fecha: '2026-12-13', total: 20, entrantes: 10, salientes: 10 },
      { fecha: '2026-12-14', total: 30, entrantes: 20, salientes: 10 },
    ],
    pico: { hora: 10, entrantes: 20 },
    diaPico: { fecha: '2026-12-14', entrantes: 20 },
    ...overrides,
  };
}
