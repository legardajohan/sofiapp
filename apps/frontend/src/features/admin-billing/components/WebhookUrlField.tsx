import { useEffect, useRef, useState } from 'react';
import { Check, Copy, TriangleAlert } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface Props {
  urlEventos: string | null;
}

const MS_COPIADO = 1800;

/** URL que se registra a mano en el panel de Wompi. Con botón de copiar. */
export function WebhookUrlField({ urlEventos }: Props): React.ReactElement {
  const [copiado, setCopiado] = useState(false);
  const [falloCopia, setFalloCopia] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const copiar = async (): Promise<void> => {
    if (!urlEventos) return;
    try {
      await navigator.clipboard.writeText(urlEventos);
      setFalloCopia(false);
      setCopiado(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopiado(false), MS_COPIADO);
    } catch {
      // Sin permiso de portapapeles (http, iframe…): el campo queda seleccionable a mano.
      setFalloCopia(true);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">URL de eventos</CardTitle>
        <CardDescription>
          Regístrala en el panel de Wompi, en la sección de eventos, para que avise cada vez que cambia un pago.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {urlEventos ? (
          <>
            <Label htmlFor="url-eventos" className="sr-only">
              URL de eventos de Wompi
            </Label>
            <div className="flex gap-2">
              <Input
                id="url-eventos"
                readOnly
                value={urlEventos}
                onFocus={(e) => e.currentTarget.select()}
                className="font-mono text-xs"
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => void copiar()}
                className="shrink-0 transition-transform duration-150 ease-out active:scale-[0.97]"
              >
                {copiado ? <Check className="text-success" /> : <Copy />}
                <span aria-live="polite">{copiado ? 'Copiada' : 'Copiar'}</span>
              </Button>
            </div>
            {falloCopia && (
              <p className="text-xs text-muted-foreground">
                No pudimos copiarla automáticamente. Selecciona el texto y cópialo a mano.
              </p>
            )}
          </>
        ) : (
          <Alert>
            <TriangleAlert className="size-4" />
            <AlertTitle>La URL de eventos no está configurada</AlertTitle>
            <AlertDescription>
              Define <code className="font-mono text-xs">API_PUBLIC_URL</code> en el servidor con la dirección
              pública de este backend y vuelve a cargar esta página.
            </AlertDescription>
          </Alert>
        )}
      </CardContent>
    </Card>
  );
}
