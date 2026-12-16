import type { ManagedStageDTO } from '@sofiapp/shared/catalog';
import { useState, type ReactElement } from 'react';
import { View } from 'react-native';
import { Sheet } from '@/components/sheet';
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
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { ChoiceRows } from './choice-rows';

function leadsPhrase(n: number): string {
  return n === 1 ? 'el lead' : `los ${n} leads`;
}

/**
 * Deleting a stage (MOB-15 D1, D4).
 *
 * - **Empty:** a red confirmation, because a column of the funnel does not come back.
 * - **With leads:** a sheet asks where they go («Mover N leads a…», the other active stages) and
 *   «Mover y eliminar» moves them, with their stage history, before deleting. «Archivar etapa» stays
 *   as the other way out.
 *
 * `inUse` is what the list says, or what the server's 409 said if a lead landed in between: then
 * the empty confirmation turns into the destination choice without closing.
 */
export function DeleteStageSheet({
  stage,
  inUse,
  targets,
  pending,
  archiving,
  onClose,
  onConfirm,
  onArchive,
}: {
  stage: ManagedStageDTO;
  inUse: number;
  targets: readonly ManagedStageDTO[];
  pending: boolean;
  archiving: boolean;
  onClose(): void;
  onConfirm(moveTo?: string): void;
  onArchive(): void;
}): ReactElement {
  const [destination, setDestination] = useState<string | null>(null);

  if (inUse === 0) {
    return (
      <AlertDialog open onOpenChange={(open) => (open ? undefined : onClose())}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{`¿Eliminar «${stage.label}»?`}</AlertDialogTitle>
            <AlertDialogDescription>
              No tiene leads, así que sale del embudo sin dejar rastro. No se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction testID="stage-delete-confirm" variant="destructive" disabled={pending} onPress={() => onConfirm()}>
              <Text>{pending ? 'Eliminando…' : 'Eliminar etapa'}</Text>
            </AlertDialogAction>
            <AlertDialogCancel>
              <Text>Cancelar</Text>
            </AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    );
  }

  const noTargets = targets.length === 0;
  return (
    <Sheet
      open
      onClose={onClose}
      title={`Eliminar «${stage.label}»`}
      description={
        noTargets
          ? `Tiene ${inUse === 1 ? '1 lead' : `${inUse} leads`} y no hay otra etapa activa a donde moverlos. Reactiva o crea una, o archiva esta.`
          : `Tiene ${inUse === 1 ? '1 lead' : `${inUse} leads`}. Elige a qué etapa pasan; su historial guardará el cambio.`
      }
      footer={
        <View className="gap-2">
          {noTargets ? null : (
            <Button
              testID="stage-move-and-delete"
              variant="destructive"
              disabled={destination === null || pending}
              onPress={() => {
                if (destination) onConfirm(destination);
              }}
            >
              <Text>{pending ? 'Moviendo…' : 'Mover y eliminar'}</Text>
            </Button>
          )}
          <Button testID="stage-archive-instead" variant="outline" disabled={archiving} onPress={onArchive}>
            <Text>{archiving ? 'Archivando…' : 'Archivar etapa'}</Text>
          </Button>
        </View>
      }
    >
      {noTargets ? null : (
        <View className="gap-1 pb-2">
          <Text nativeID="move-to-label" className="pb-1 text-sm font-medium text-muted-foreground">
            {`Mover ${leadsPhrase(inUse)} a…`}
          </Text>
          <ChoiceRows
            label={`Mover ${leadsPhrase(inUse)} a…`}
            choices={targets.map((t) => ({ key: t.id, label: t.label, color: t.color }))}
            value={destination}
            onChange={setDestination}
            disabled={pending}
            testIDPrefix="move-to"
          />
        </View>
      )}
      <Text className="pb-3 pt-2 text-sm text-muted-foreground">
        Si solo ya no la usan, archívala: sale del embudo y los leads conservan su etapa.
      </Text>
    </Sheet>
  );
}
