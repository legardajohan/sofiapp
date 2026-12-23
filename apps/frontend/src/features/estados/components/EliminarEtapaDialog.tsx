import { useId, useState } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button, buttonVariants } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { cn } from '@/lib/utils';
import type { BloqueoBorrado, EstadoDTO } from '../types.js';

interface Props {
  /** The stage to delete. `null` closes the dialog. */
  etapa: EstadoDTO | null;
  /** The server's `409`, if it was already tried and refused. */
  bloqueo: BloqueoBorrado | null;
  /** Where its leads can go: the other active stages, in order (MOB-15 D1). */
  destinos: EstadoDTO[];
  borrando: boolean;
  archivando: boolean;
  onOpenChange: (abierto: boolean) => void;
  /** Without `moveTo` the stage is empty; with it, its leads go there first (MOB-15 D1). */
  onConfirmar: (moveTo?: string) => void;
  onArchivar: () => void;
  onVerLeads: () => void;
}

function plural(n: number): string {
  return n === 1 ? '1 lead' : `${n} leads`;
}

const PRESS = 'transition-transform duration-150 ease-out motion-safe:active:scale-[0.97]';

/**
 * Confirms deleting a stage, in its three outcomes.
 *
 * - **Empty:** always confirmed — deleting a column of the funnel is not reversible.
 * - **With leads** (MOB-15 D1): the dialog asks where they go and offers «Mover y eliminar»; their
 *   stage history keeps the move. Archiving stays as the other way out, for "we no longer use it".
 * - **Entry stage:** it only explains why it cannot go.
 *
 * The count is known before the click (`?uso=true`); `bloqueo` also covers a lead that landed
 * between loading and clicking.
 */
export function EliminarEtapaDialog(props: Props): React.ReactElement {
  // A fresh choice for every stage: the dialog remounts when the stage changes.
  return <DialogBody key={props.etapa?.id ?? 'none'} {...props} />;
}

function DialogBody({
  etapa,
  bloqueo,
  destinos,
  borrando,
  archivando,
  onOpenChange,
  onConfirmar,
  onArchivar,
  onVerLeads,
}: Props): React.ReactElement {
  const groupId = useId();
  const [destino, setDestino] = useState<string>('');
  // What the server says wins over the list, which may be stale.
  const enUso = bloqueo?.motivo === 'en_uso' ? bloqueo.enUso : (etapa?.leads ?? 0);
  const esEntrada = bloqueo?.motivo === 'entrada';
  const conLeads = !esEntrada && enUso > 0;
  const sinDestinos = conLeads && destinos.length === 0;

  return (
    <AlertDialog open={etapa !== null} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {esEntrada ? `No se puede eliminar «${etapa?.label}»` : `¿Eliminar «${etapa?.label}»?`}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {esEntrada ? (
              <>
                Es la etapa donde entran los leads que se convierten desde una conversación. Sin ella
                no habría dónde ponerlos, así que no se puede eliminar ni archivar. Sí puedes
                renombrarla y cambiarle el color.
              </>
            ) : conLeads ? (
              sinDestinos ? (
                <>
                  Hay {plural(enUso)} en esta etapa y no hay otra etapa activa a donde moverlos.
                  Reactiva o crea una, o archiva esta.
                </>
              ) : (
                <>
                  Hay {plural(enUso)} en esta etapa. Elige a qué etapa pasan antes de eliminarla; su
                  historial guardará el cambio. Si solo ya no la usan, archívala: sale del embudo y
                  los leads conservan su etapa.
                </>
              )
            ) : (
              <>
                No hay ningún lead en esta etapa, así que desaparece del tablero sin dejar rastro.
                Los enlaces guardados que filtren por ella dejarán de encontrar resultados.
              </>
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>

        {conLeads && !sinDestinos ? (
          <div className="space-y-2">
            <p id={groupId} className="text-sm font-medium text-foreground">
              Mover {enUso === 1 ? 'el lead' : `los ${enUso} leads`} a…
            </p>
            <RadioGroup
              aria-labelledby={groupId}
              value={destino}
              onValueChange={setDestino}
              className="max-h-56 gap-1 overflow-y-auto"
            >
              {destinos.map((d) => (
                <Label
                  key={d.id}
                  htmlFor={`${groupId}-${d.id}`}
                  className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 font-normal hover:bg-muted has-[[data-state=checked]]:bg-muted"
                >
                  <RadioGroupItem id={`${groupId}-${d.id}`} value={d.id} />
                  <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: d.color }} />
                  <span className="truncate">{d.label}</span>
                </Label>
              ))}
            </RadioGroup>
            <Button variant="link" className="h-auto px-0 text-sm" onClick={onVerLeads}>
              Ver {enUso === 1 ? 'el lead' : `los ${enUso} leads`}
            </Button>
          </div>
        ) : null}

        <AlertDialogFooter>
          {esEntrada ? (
            <AlertDialogCancel>Cerrar</AlertDialogCancel>
          ) : conLeads ? (
            <>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <Button variant="secondary" disabled={archivando} onClick={onArchivar} className={PRESS}>
                {archivando ? 'Archivando…' : 'Archivar etapa'}
              </Button>
              {!sinDestinos ? (
                <AlertDialogAction
                  disabled={borrando || destino === ''}
                  onClick={(e) => {
                    // The mutation decides when to close: a refusal keeps the dialog open.
                    e.preventDefault();
                    onConfirmar(destino);
                  }}
                  className={cn(buttonVariants({ variant: 'destructive' }), PRESS)}
                >
                  {borrando ? 'Moviendo…' : 'Mover y eliminar'}
                </AlertDialogAction>
              ) : null}
            </>
          ) : (
            <>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction
                disabled={borrando}
                onClick={(e) => {
                  // The mutation decides when to close: if the server refuses (a lead landed in the
                  // meantime), the dialog stays open and turns into the destination choice.
                  e.preventDefault();
                  onConfirmar();
                }}
                className={cn(buttonVariants({ variant: 'destructive' }), PRESS)}
              >
                {borrando ? 'Eliminando…' : 'Eliminar etapa'}
              </AlertDialogAction>
            </>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
