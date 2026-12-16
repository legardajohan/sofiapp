import { useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useTenantUsersConInactivos } from '../../users/hooks/useTenantUsers.js';
import { UserSelectItems } from '@/components/users/UserSelectItems';
import { canConfigure } from '@sofiapp/core';
import { useAuthStore } from '@/stores/authStore';
import { useEstados } from '../../estados/hooks/useEstados.js';
import { NuevoEstadoDialog } from './NuevoEstadoDialog.js';
import { SemaforosDialog } from './SemaforosDialog.js';
import { useSemaforos } from '../../semaforos/hooks/useSemaforos.js';
import { useTags } from '../../tags/hooks/useTags.js';
import { RANGOS, fechasARango, rangoAFechas, type RangoKey } from '../lib/format.js';
import type { LeadsFiltros } from '../types.js';

/**
 * Centinela para "sin filtro". Radix Select no admite `value=""` en un item, así que el "todos"
 * necesita un valor propio que nunca colisione con un id ni con un slug.
 */
const TODOS = '__todos__';

interface Props {
  filtros: LeadsFiltros;
  onChange: (cambio: Partial<LeadsFiltros>) => void;
  onClear: () => void;
  /** La tabla busca por texto (MOB-14); el embudo no, así que ahí el campo no se ofrece. */
  conBusqueda?: boolean;
}

/** Espera tras la última tecla antes de buscar: una consulta por palabra, no por letra. */
const ESPERA_BUSQUEDA_MS = 300;

/**
 * Búsqueda por nombre o teléfono (MOB-14). El texto vive en local mientras se escribe y se aplica
 * al dejar de teclear; si la URL cambia por fuera («Limpiar filtros»), el campo la sigue.
 */
function CampoBusqueda({
  valor,
  onBuscar,
}: {
  valor: string | undefined;
  onBuscar: (q: string | undefined) => void;
}): React.ReactElement {
  const [texto, setTexto] = useState(valor ?? '');
  // Un cambio de fuera («Limpiar filtros») gana a lo tecleado; se ajusta al renderizar, no en un
  // efecto, para no pintar un render con el texto viejo.
  const [sincronizado, setSincronizado] = useState(valor);
  if (valor !== sincronizado) {
    setSincronizado(valor);
    setTexto(valor ?? '');
  }

  useEffect(() => {
    const limpio = texto.trim();
    if (limpio === (valor ?? '')) return;
    const id = setTimeout(() => onBuscar(limpio === '' ? undefined : limpio), ESPERA_BUSQUEDA_MS);
    return () => clearTimeout(id);
  }, [texto, valor, onBuscar]);

  return (
    <div className="relative">
      <Search
        aria-hidden
        className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        id="filtro-busqueda"
        type="search"
        value={texto}
        maxLength={80}
        onChange={(e) => setTexto(e.target.value)}
        placeholder="Nombre o teléfono"
        className="h-9 w-56 pl-8"
      />
    </div>
  );
}

/** Campo con su etiqueta encima. Ancho fijo para que la barra no baile al cambiar de opción. */
function Campo({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={htmlFor} className="text-xs font-medium text-muted-foreground">
        {label}
      </Label>
      {children}
    </div>
  );
}

export function LeadsFilters({ filtros, onChange, onClear, conBusqueda = true }: Props): React.ReactElement {
  const usuarios = useTenantUsersConInactivos();
  const gestionaCatalogos = canConfigure(useAuthStore((s) => s.user));
  const estados = useEstados();
  const semaforos = useSemaforos();
  const etiquetas = useTags();

  /**
   * "Personalizado" no se deduce de las fechas: sin fechas puestas, `fechasARango` devolvería
   * `'todo'` y los dos campos no llegarían a aparecer nunca — elegirlo no hacía nada visible.
   * Por eso se recuerda la elección aparte, y se suelta en cuanto se elige un preset.
   */
  const [personalizado, setPersonalizado] = useState(false);
  const rangoDeFechas = fechasARango({ desde: filtros.desde, hasta: filtros.hasta });
  const rango: RangoKey = personalizado ? 'personalizado' : rangoDeFechas;
  const hayFiltros = Boolean(
    filtros.q ??
      filtros.estado ??
      filtros.asesor ??
      filtros.semaforo ??
      filtros.etiqueta ??
      filtros.desde ??
      filtros.hasta,
  );

  function cambiarRango(key: RangoKey): void {
    setPersonalizado(key === 'personalizado');

    // "Personalizado" no calcula nada: abre los dos campos para que el usuario los teclee. No se
    // emite ningún cambio, porque todavía no hay filtro nuevo que aplicar; emitirlo resetearía la
    // paginación por un clic que aún no ha filtrado nada.
    if (key === 'personalizado') return;

    onChange(rangoAFechas(key));
  }

  return (
    <div className="flex flex-wrap items-end gap-3">
      {conBusqueda && (
        <Campo label="Buscar" htmlFor="filtro-busqueda">
          <CampoBusqueda valor={filtros.q} onBuscar={(q) => onChange({ q })} />
        </Campo>
      )}
      <Campo label="Estado" htmlFor="filtro-estado">
        <Select
          value={filtros.estado ?? TODOS}
          onValueChange={(v) => onChange({ estado: v === TODOS ? undefined : v })}
        >
          <SelectTrigger id="filtro-estado" className="h-9 w-44">
            <SelectValue placeholder="Estado" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={TODOS}>Todos los estados</SelectItem>
            {/* Del catálogo del tenant, no de una constante: cada empresa tiene su pipeline. Los
                archivados no se ofrecen para filtrar, aunque sigan resolviendo su etiqueta. */}
            {(estados.data ?? [])
              .filter((e) => e.activo)
              .map((estado) => (
                <SelectItem key={estado.key} value={estado.key}>
                  {estado.label}
                </SelectItem>
              ))}
          </SelectContent>
        </Select>
      </Campo>

      <Campo label="Semáforo" htmlFor="filtro-semaforo">
        <Select
          value={filtros.semaforo ?? TODOS}
          onValueChange={(v) => onChange({ semaforo: v === TODOS ? undefined : v })}
        >
          <SelectTrigger id="filtro-semaforo" className="h-9 w-48">
            <SelectValue placeholder="Semáforo" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={TODOS}>Cualquier semáforo</SelectItem>
            {/* Del catálogo del tenant, no de una constante: cada empresa define los suyos.
                Los archivados no se ofrecen, aunque sigan resolviendo su etiqueta. */}
            {(semaforos.data ?? [])
              .filter((s) => s.activo)
              .map((semaforo) => (
                <SelectItem key={semaforo.key} value={semaforo.key}>
                  <span className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: semaforo.color }}
                    />
                    {semaforo.label}
                  </span>
                </SelectItem>
              ))}
          </SelectContent>
        </Select>
      </Campo>

      <Campo label="Responsable" htmlFor="filtro-asesor">
        <Select
          value={filtros.asesor ?? TODOS}
          onValueChange={(v) => onChange({ asesor: v === TODOS ? undefined : v })}
        >
          <SelectTrigger id="filtro-asesor" className="h-9 w-48">
            <SelectValue placeholder="Responsable" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={TODOS}>Cualquier responsable</SelectItem>
            <UserSelectItems usuarios={usuarios.data} incluirInactivos />
          </SelectContent>
        </Select>
      </Campo>

      {/* HU-MARK-07: por aquí se sigue a los destinatarios de una campaña, con la etiqueta que les
          puso el envío. Las de semaforización no se ofrecen: para eso está el filtro de al lado. */}
      <Campo label="Etiqueta" htmlFor="filtro-etiqueta">
        <Select
          value={filtros.etiqueta ?? TODOS}
          onValueChange={(v) => onChange({ etiqueta: v === TODOS ? undefined : v })}
        >
          <SelectTrigger id="filtro-etiqueta" className="h-9 w-56">
            <SelectValue placeholder="Etiqueta" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={TODOS}>Cualquier etiqueta</SelectItem>
            {(etiquetas.data ?? [])
              .filter((t) => t.semaforo === null)
              .map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: t.color }}
                    />
                    <span className="truncate">{t.nombre}</span>
                  </span>
                </SelectItem>
              ))}
          </SelectContent>
        </Select>
      </Campo>

      <Campo label="Fecha de creación" htmlFor="filtro-rango">
        <Select value={rango} onValueChange={(v) => cambiarRango(v as RangoKey)}>
          <SelectTrigger id="filtro-rango" className="h-9 w-48">
            <SelectValue placeholder="Cualquier fecha" />
          </SelectTrigger>
          <SelectContent>
            {RANGOS.map((r) => (
              <SelectItem key={r.key} value={r.key}>
                {r.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Campo>

      {rango === 'personalizado' && (
        <>
          <Campo label="Desde" htmlFor="filtro-desde">
            <Input
              id="filtro-desde"
              type="date"
              className="h-9 w-40"
              value={filtros.desde ?? ''}
              max={filtros.hasta}
              onChange={(e) => onChange({ desde: e.target.value || undefined })}
            />
          </Campo>
          <Campo label="Hasta" htmlFor="filtro-hasta">
            <Input
              id="filtro-hasta"
              type="date"
              className="h-9 w-40"
              value={filtros.hasta ?? ''}
              min={filtros.desde}
              onChange={(e) => onChange({ hasta: e.target.value || undefined })}
            />
          </Campo>
        </>
      )}

      {/* Etapas y semáforos son configuración de la empresa (AUTH-04): solo el Administrador. */}
      {gestionaCatalogos && (
        <>
          <NuevoEstadoDialog />
          <SemaforosDialog />
        </>
      )}

      {hayFiltros && (
        <Button
          variant="ghost"
          size="sm"
          className="h-9 text-muted-foreground"
          onClick={() => {
            setPersonalizado(false);
            onClear();
          }}
        >
          <X className="mr-1.5 h-4 w-4" />
          Limpiar filtros
        </Button>
      )}
    </div>
  );
}
