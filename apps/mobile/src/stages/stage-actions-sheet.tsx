import { ENTRY_STAGE_REASON } from '@sofiapp/core';
import type { ManagedStageDTO } from '@sofiapp/shared/catalog';
import { Archive, ArchiveRestore, Pencil, Trash2 } from 'lucide-react-native';
import type { ReactElement } from 'react';
import { View } from 'react-native';
import { Sheet, SheetRow } from '@/components/sheet';
import { Text } from '@/components/ui/text';
import { OfflineActionHint } from '@/leads/lead-ui';
import { useThemeColors } from '@/theme/use-theme-colors';

export type StageAction = 'edit' | 'archive' | 'reactivate' | 'delete';

/**
 * What can be done on a stage (MOB-15 D4). The entry stage only edits, and says why. Offline, every
 * action is off and the hint says so (D12 of MOB-14).
 */
export function StageActionsSheet({
  stage,
  isEntry,
  online,
  onClose,
  onAction,
}: {
  stage: ManagedStageDTO;
  isEntry: boolean;
  online: boolean;
  onClose(): void;
  onAction(action: StageAction): void;
}): ReactElement {
  const colors = useThemeColors();
  const muted = colors.mutedForeground;
  const run = (action: StageAction) => (): void => {
    if (online) onAction(action);
  };
  return (
    <Sheet open onClose={onClose} title={stage.label} description={stage.activo ? undefined : 'Archivada'}>
      <View className={online ? undefined : 'opacity-50'}>
        <SheetRow icon={<Pencil size={20} color={muted} />} label="Editar" onPress={run('edit')} />
        {isEntry ? null : stage.activo ? (
          <SheetRow
            icon={<Archive size={20} color={muted} />}
            label="Archivar"
            hint="Sale del embudo; sus leads la conservan."
            onPress={run('archive')}
          />
        ) : (
          <SheetRow
            icon={<ArchiveRestore size={20} color={muted} />}
            label="Reactivar"
            hint="Vuelve al final del embudo."
            onPress={run('reactivate')}
          />
        )}
        {isEntry ? null : (
          <SheetRow icon={<Trash2 size={20} color={colors.destructive} />} label="Eliminar" destructive onPress={run('delete')} />
        )}
      </View>
      {isEntry ? <Text className="px-2 pb-2 pt-1 text-sm text-muted-foreground">{ENTRY_STAGE_REASON}</Text> : null}
      {online ? null : <OfflineActionHint className="px-2 pb-2 pt-1" />}
    </Sheet>
  );
}
