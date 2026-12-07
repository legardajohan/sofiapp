import { useMemo } from 'react';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { membersOf, groupOptions, type UserRoleFilter } from '@sofiapp/core';
import type { UserDTO } from '@/features/users/types';

const TODOS = '__todos__';


interface Props {
  idPrefix: string;
  value: UserRoleFilter;
  onChange: (v: UserRoleFilter) => void;
  usuarios: readonly UserDTO[] | undefined;
  etiquetaRol?: string;
  etiquetaTodos?: string;
  /** Más compacto, para la cabecera de una tarjeta. */
  compacto?: boolean;
}

/**
 * AUTH-06 (ajuste) — Dos filtros encadenados: primero el rol o grupo (con «Todos»), y solo entonces la
 * persona, entre los miembros de ese rol o grupo. Cambiar el rol limpia la persona, para que nunca
 * quede elegido alguien que ya no pertenece al rol. Lo usan los reportes y «Ver asignación».
 */
export function RolUsuarioFilter({
  idPrefix,
  value,
  onChange,
  usuarios,
  etiquetaRol = 'Quiénes',
  etiquetaTodos = 'Todos',
  compacto = false,
}: Props): React.ReactElement {
  const lista = useMemo(() => usuarios ?? [], [usuarios]);
  const { roles, teams: equipos } = useMemo(() => groupOptions(lista), [lista]);
  const miembros = useMemo(() => (value.group ? membersOf(lista, value.group) : []), [lista, value.group]);
  const alto = compacto ? 'h-8 text-xs' : 'h-9';

  return (
    <div className={cn('flex flex-wrap items-end gap-2', compacto && 'gap-1.5')}>
      <div className="space-y-1.5">
        {!compacto && (
          <Label htmlFor={`${idPrefix}-rol`} className="text-xs text-muted-foreground">
            {etiquetaRol}
          </Label>
        )}
        <Select
          value={value.group ?? TODOS}
          onValueChange={(v) => onChange({ group: v === TODOS ? undefined : v, person: undefined })}
        >
          <SelectTrigger
            id={`${idPrefix}-rol`}
            aria-label={compacto ? etiquetaRol : undefined}
            className={cn(alto, compacto ? 'w-44' : 'w-56')}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={TODOS}>{etiquetaTodos}</SelectItem>
            <SelectSeparator />
            <SelectGroup>
              <SelectLabel className="text-xs font-medium text-muted-foreground">Por rol</SelectLabel>
              {roles.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectGroup>
            {equipos.length > 0 && (
              <>
                <SelectSeparator />
                <SelectGroup>
                  <SelectLabel className="text-xs font-medium text-muted-foreground">Por coordinador</SelectLabel>
                  {equipos.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </>
            )}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-1.5">
        {!compacto && (
          <Label htmlFor={`${idPrefix}-persona`} className="text-xs text-muted-foreground">
            Persona
          </Label>
        )}
        <Select
          value={value.person ?? TODOS}
          onValueChange={(v) => onChange({ ...value, person: v === TODOS ? undefined : v })}
          disabled={!value.group}
        >
          <SelectTrigger
            id={`${idPrefix}-persona`}
            aria-label={compacto ? 'Persona' : undefined}
            className={cn(alto, compacto ? 'w-44' : 'w-52')}
            title={!value.group ? 'Elige primero un rol o un grupo' : undefined}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={TODOS}>{value.group ? 'Todas las personas del grupo' : 'Elige primero un rol'}</SelectItem>
            {miembros.length > 0 && <SelectSeparator />}
            {miembros.map((u) => (
              <SelectItem key={u.id} value={u.id}>
                {u.nombre}
                {u.esPrincipal && <span className="text-muted-foreground"> · principal</span>}
                {!u.activo && <span className="text-muted-foreground"> · inactivo</span>}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
