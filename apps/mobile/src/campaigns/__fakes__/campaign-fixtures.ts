import type { CampaignDetailDTO, CampaignDTO, CampaignMetricsDTO } from '@sofiapp/shared/campaigns';

export function campaign(overrides: Partial<CampaignDTO> = {}): CampaignDTO {
  return {
    id: 'c1',
    nombre: 'Promo diciembre',
    estado: 'en_curso',
    filtros: {},
    templateId: 't1',
    parametros: [],
    parametrosDinamicos: [],
    imagen: null,
    totales: { destinatarios: 200, enviados: 90, entregados: 80, fallidos: 5, omitidos: 5 },
    presupuesto: { tier: 'TIER_1K', calidad: 'GREEN', limiteDiario: 1000, intervaloMs: 500 },
    programadaPara: null,
    iniciadaAt: '2026-12-10T14:00:00.000Z',
    finalizadaAt: null,
    retenidaHasta: null,
    motivo: null,
    audiencia: { tipo: 'mensajes_recientes', rango: '7d', desde: null, hasta: null, zonaHoraria: null },
    etiqueta: { id: 'g1', nombre: 'Campaña promo', color: '#7c3aed' },
    createdAt: '2026-12-09T14:00:00.000Z',
    ...overrides,
  };
}

export function campaignDetail(overrides: Partial<CampaignDetailDTO> = {}): CampaignDetailDTO {
  return {
    ...campaign(),
    plantilla: { id: 't1', name: 'promo_dic', language: 'es', cuerpo: 'Hola' },
    desglose: { pendiente: 110, enviado: 10, entregado: 70, fallido: 5, omitido: 5 },
    ...overrides,
  };
}

export function metrics(overrides: Partial<CampaignMetricsDTO> = {}): CampaignMetricsDTO {
  return {
    campaignId: 'c1',
    destinatarios: 200,
    enviados: 90,
    entregados: 80,
    leidos: 40,
    respondidos: 12,
    convertidos: 3,
    fallidos: 5,
    tasas: { entrega: 0.888, apertura: 0.5, respuesta: 0.15, conversion: 0.25 },
    ventanas: { respuestaHoras: 72, conversionDias: 14 },
    serie: [
      { dia: '2026-12-10', enviados: 60, respondidos: 8, convertidos: 1 },
      { dia: '2026-12-11', enviados: 30, respondidos: 4, convertidos: 2 },
    ],
    calculadoAt: '2026-12-11T15:00:00.000Z',
    ...overrides,
  };
}
