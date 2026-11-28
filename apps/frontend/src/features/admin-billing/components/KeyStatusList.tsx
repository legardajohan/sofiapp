import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { IEstadoIntegracion, IEstadoLlave, NombreLlave } from '../types/index.js';

const ETIQUETAS: Record<NombreLlave, string> = {
  WOMPI_PUBLIC_KEY: 'Llave pública',
  WOMPI_PRIVATE_KEY: 'Llave privada',
  WOMPI_EVENTS_SECRET: 'Secreto de eventos',
  WOMPI_INTEGRITY_SECRET: 'Secreto de integridad',
};

interface Props {
  llaves: IEstadoLlave[];
  proveedor: IEstadoIntegracion['proveedor'];
}

function EstadoBadge({ llave, proveedor }: { llave: IEstadoLlave; proveedor: Props['proveedor'] }): React.ReactElement {
  // En modo simulado las llaves no se usan: faltar no es un error.
  if (!llave.presente) {
    return proveedor === 'stub' ? (
      <Badge variant="outline">Sin configurar</Badge>
    ) : (
      <Badge variant="destructive">Falta</Badge>
    );
  }
  if (!llave.formatoValido) return <Badge variant="destructive">No corresponde al entorno</Badge>;
  return <Badge variant="success">Configurada</Badge>;
}

/** Estado de cada llave. Solo la máscara: la respuesta del backend nunca trae una llave completa. */
export function KeyStatusList({ llaves, proveedor }: Props): React.ReactElement {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Llaves</CardTitle>
        <CardDescription>
          Viven en las variables de entorno del servidor. Aquí solo se verifica que estén puestas y que
          correspondan al entorno.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="divide-y divide-border">
          {llaves.map((llave) => (
            <li key={llave.nombre} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 first:pt-0 last:pb-0">
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">{ETIQUETAS[llave.nombre]}</p>
                <p className="font-mono text-xs text-muted-foreground">{llave.nombre}</p>
              </div>
              <div className="flex items-center gap-3">
                {llave.mascara && (
                  <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
                    {llave.mascara}
                  </code>
                )}
                <EstadoBadge llave={llave} proveedor={proveedor} />
              </div>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
