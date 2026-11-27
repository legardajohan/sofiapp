import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { useCheckoutStore, type Aceptaciones } from '../useCheckoutStore.js';
import type { ITerminos } from '../types/index.js';

function Enlace({ href, children }: { href: string; children: React.ReactNode }): React.ReactElement {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="font-medium text-primary underline underline-offset-2 hover:text-primary/80"
    >
      {children}
    </a>
  );
}

function Fila({
  id,
  clave,
  children,
}: {
  id: string;
  clave: keyof Aceptaciones;
  children: React.ReactNode;
}): React.ReactElement {
  const marcado = useCheckoutStore((s) => s.aceptaciones[clave]);
  const aceptar = useCheckoutStore((s) => s.aceptar);
  return (
    <div className="flex items-start gap-3">
      <Checkbox
        id={id}
        checked={marcado}
        onCheckedChange={(v) => aceptar(clave, v === true)}
        className="mt-0.5"
      />
      <Label htmlFor={id} className="text-sm font-normal leading-relaxed text-foreground">
        {children}
      </Label>
    </div>
  );
}

/**
 * Cuatro aceptaciones, todas obligatorias: términos y política de SofiApp (versionados) y las dos
 * de Wompi (con el token vigente). Cada una enlaza al documento que se acepta.
 */
export function LegalAcceptance({ terminos }: { terminos: ITerminos | undefined }): React.ReactElement {
  if (!terminos) return <Skeleton className="h-32 w-full" aria-label="Cargando los términos" />;
  const doc = (tipo: 'terminos' | 'privacidad' | 'tratamiento'): { url: string; version: string } => {
    const d = terminos.sofiapp.find((x) => x.tipo === tipo);
    return { url: d?.url ?? '#', version: d?.version ?? '' };
  };
  const t = doc('terminos');
  const pr = doc('privacidad');
  const tr = doc('tratamiento');
  return (
    <div className="space-y-4">
      <Fila id="acepta-terminos" clave="terminos">
        Acepto los <Enlace href={t.url}>Términos y Condiciones</Enlace> de SofiApp.
      </Fila>
      <Fila id="acepta-politica" clave="politica">
        Acepto la <Enlace href={pr.url}>Política de Privacidad</Enlace> y la{' '}
        <Enlace href={tr.url}>Política de Tratamiento de Datos</Enlace> de SofiApp.
      </Fila>
      <Fila id="acepta-wompi-terminos" clave="wompiTerminos">
        Acepto los <Enlace href={terminos.wompi.aceptacion.urlTerminos}>términos y condiciones de Wompi</Enlace>,
        la pasarela que procesa el pago.
      </Fila>
      <Fila id="acepta-wompi-datos" clave="wompiDatos">
        Autorizo a Wompi a tratar mis datos personales según su{' '}
        <Enlace href={terminos.wompi.datosPersonales.urlPolitica}>política de datos</Enlace>.
      </Fila>
    </div>
  );
}
