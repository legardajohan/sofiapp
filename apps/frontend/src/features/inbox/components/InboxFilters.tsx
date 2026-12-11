import { COMMERCIAL_STATUS_LABEL } from '@sofiapp/core';
import { cn } from '@/lib/utils';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useTenantUsersConInactivos } from '@/features/users/hooks/useTenantUsers';
import { UserSelectItems } from '@/components/users/UserSelectItems';
import { useTags } from '@/features/tags/hooks/useTags';
import type { EstadoComercial, FiltroBandeja } from '../types.js';

const FILTERS: { key: FiltroBandeja; label: string }[] = [
  { key: 'todos', label: 'Todos' },
  { key: 'mios', label: 'Míos' },
  { key: 'sin_asignar', label: 'Sin asignar' },
  { key: 'sofi', label: 'Sofi activa' },
];

// MOB-06: same labels as the mobile filters.
const ESTADO_LABEL: Readonly<Record<EstadoComercial, string>> = COMMERCIAL_STATUS_LABEL;

const TODOS = '__todos__';
// Coincide con el literal que espera el backend (`?asignadoA=sin_asignar`) — no es un sentinel de UI.
const SIN_ASIGNAR = 'sin_asignar';

interface Props {
  value: FiltroBandeja;
  onChange: (filtro: FiltroBandeja) => void;
  asignadoA?: string;
  onAsignadoAChange: (asignadoA: string | undefined) => void;
  estado?: EstadoComercial;
  onEstadoChange: (estado: EstadoComercial | undefined) => void;
  etiqueta?: string;
  onEtiquetaChange: (etiqueta: string | undefined) => void;
}

export function InboxFilters({
  value,
  onChange,
  asignadoA,
  onAsignadoAChange,
  estado,
  onEstadoChange,
  etiqueta,
  onEtiquetaChange,
}: Props): React.ReactElement {
  // AUTH-06: con inactivos, para encontrar las conversaciones de alguien que ya no está.
  const { data: admins } = useTenantUsersConInactivos();
  const { data: etiquetas } = useTags();

  return (
    <div className="flex flex-col gap-2 border-b border-border p-2">
      <div className="flex flex-wrap gap-1">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => onChange(f.key)}
            className={cn(
              'rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-150 ease-out active:scale-[0.98]',
              value === f.key
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-1.5">
        <Select
          value={asignadoA ?? TODOS}
          onValueChange={(v) => onAsignadoAChange(v === TODOS ? undefined : v)}
        >
          <SelectTrigger
            aria-label="Filtrar por responsable"
            className="h-7 w-auto gap-1 border-none bg-muted/60 px-2 text-xs shadow-none hover:bg-muted"
          >
            <SelectValue placeholder="Responsable" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={TODOS}>Todos los responsables</SelectItem>
            <SelectItem value={SIN_ASIGNAR}>Sin asignar</SelectItem>
            <UserSelectItems usuarios={admins} incluirInactivos />
          </SelectContent>
        </Select>

        <Select
          value={estado ?? TODOS}
          onValueChange={(v) => onEstadoChange(v === TODOS ? undefined : (v as EstadoComercial))}
        >
          <SelectTrigger
            aria-label="Filtrar por estado comercial"
            className="h-7 w-auto gap-1 border-none bg-muted/60 px-2 text-xs shadow-none hover:bg-muted"
          >
            <SelectValue placeholder="Estado" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={TODOS}>Todos los estados</SelectItem>
            {Object.entries(ESTADO_LABEL).map(([key, label]) => (
              <SelectItem key={key} value={key}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* Solo aparece si la empresa tiene etiquetas: un filtro que nunca puede filtrar nada es
            ruido. Las cuatro de semaforización se siembran, así que en la práctica siempre está. */}
        {(etiquetas?.length ?? 0) > 0 && (
          <Select
            value={etiqueta ?? TODOS}
            onValueChange={(v) => onEtiquetaChange(v === TODOS ? undefined : v)}
          >
            <SelectTrigger
              aria-label="Filtrar por etiqueta"
              className="h-7 w-auto gap-1 border-none bg-muted/60 px-2 text-xs shadow-none hover:bg-muted"
            >
              <SelectValue placeholder="Etiqueta" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={TODOS}>Todas las etiquetas</SelectItem>
              {etiquetas?.map((tag) => (
                <SelectItem key={tag.id} value={tag.id}>
                  <span className="flex items-center gap-2">
                    <span
                      aria-hidden
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: tag.color }}
                    />
                    {tag.nombre}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>
    </div>
  );
}
