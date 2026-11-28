import { CircleCheck, Loader2, PlugZap, TriangleAlert } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { useProbarConexion } from '../hooks/useEstadoIntegracion.js';
import type { IEstadoIntegracion } from '../types/index.js';

interface Props {
  estado: IEstadoIntegracion;
}

const PROVEEDOR: Record<IEstadoIntegracion['proveedor'], string> = {
  wompi: 'Wompi',
  stub: 'Simulado',
};
const ENTORNO: Record<IEstadoIntegracion['entorno'], string> = {
  sandbox: 'Sandbox (pruebas)',
  production: 'Producción',
};

function Fila({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }): React.ReactElement {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 first:pt-0 last:pb-0">
      <dt className="text-sm text-muted-foreground">{etiqueta}</dt>
      <dd className="min-w-0 text-sm text-foreground">{children}</dd>
    </div>
  );
}

/** Proveedor, entorno y la prueba de conectividad, con su resultado en línea. */
export function IntegrationStatusCard({ estado }: Props): React.ReactElement {
  const sonda = useProbarConexion();

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Conexión</CardTitle>
        <CardDescription>Con qué pasarela cobra la plataforma y en qué entorno.</CardDescription>
      </CardHeader>
      <CardContent>
        <dl className="divide-y divide-border">
          <Fila etiqueta="Pasarela">
            <Badge variant={estado.proveedor === 'wompi' ? 'default' : 'secondary'}>
              {PROVEEDOR[estado.proveedor]}
            </Badge>
          </Fila>
          <Fila etiqueta="Entorno">
            <Badge variant={estado.entorno === 'production' ? 'default' : 'outline'}>
              {ENTORNO[estado.entorno]}
            </Badge>
          </Fila>
          <Fila etiqueta="URL de retorno">
            {estado.redirectUrl ? (
              <span className="break-all font-mono text-xs">{estado.redirectUrl}</span>
            ) : (
              <span className="text-muted-foreground">Sin configurar</span>
            )}
          </Fila>
        </dl>
      </CardContent>
      <CardFooter className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="outline"
          disabled={sonda.isPending}
          onClick={() => sonda.mutate()}
          className="transition-transform duration-150 ease-out active:scale-[0.97]"
        >
          {sonda.isPending ? <Loader2 className="animate-spin motion-reduce:animate-none" /> : <PlugZap />}
          {sonda.isPending ? 'Probando…' : 'Probar conexión'}
        </Button>

        <div aria-live="polite" className="min-h-5 text-sm">
          {sonda.isError && (
            <p className="flex items-center gap-1.5 text-destructive duration-150 animate-in fade-in-0 motion-reduce:animate-none">
              <TriangleAlert className="size-4" />
              No pudimos hacer la prueba. Inténtalo de nuevo.
            </p>
          )}
          {sonda.data?.ok === true && (
            <p className="flex items-center gap-1.5 text-success duration-150 animate-in fade-in-0 motion-reduce:animate-none">
              <CircleCheck className="size-4" />
              {sonda.data.mensaje} · {sonda.data.latenciaMs} ms
            </p>
          )}
          {sonda.data?.ok === false && (
            <p className="flex items-center gap-1.5 text-destructive duration-150 animate-in fade-in-0 motion-reduce:animate-none">
              <TriangleAlert className="size-4" />
              {sonda.data.mensaje}
            </p>
          )}
        </div>
      </CardFooter>
    </Card>
  );
}
