import { useSearchParams } from 'react-router-dom';
import { parsearGrupoQuery } from '@sofiapp/shared';
import type { UserRoleFilter } from '@sofiapp/core';

const OBJECT_ID = /^[0-9a-f]{24}$/i;

/**
 * AUTH-06 (ajuste) — Un par de filtros «rol o grupo + persona» en la URL, para que una vista filtrada
 * se pueda compartir por enlace. Cada sección del reporte usa sus propias claves y son independientes:
 * `grupo`/`persona` (indicadores y barras), `actividadGrupo`/`asesor` (tiempo activo) y
 * `tablaGrupo`/`tablaPersona` (detalle). La persona solo vale si hay un grupo elegido.
 */
export function useFiltroRolUsuarioParam(
  claveGrupo: string,
  clavePersona: string,
): { value: UserRoleFilter; setValue: (v: UserRoleFilter) => void } {
  const [params, setParams] = useSearchParams();
  const crudo = params.get(claveGrupo) ?? '';
  const grupo = crudo && parsearGrupoQuery(crudo) ? crudo : undefined;
  const personaCruda = params.get(clavePersona) ?? '';
  const persona = grupo && OBJECT_ID.test(personaCruda) ? personaCruda : undefined;

  return {
    value: { group: grupo, person: persona },
    setValue: (v) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (v.group) next.set(claveGrupo, v.group);
          else next.delete(claveGrupo);
          if (v.group && v.person) next.set(clavePersona, v.person);
          else next.delete(clavePersona);
          return next;
        },
        { replace: true },
      ),
  };
}
