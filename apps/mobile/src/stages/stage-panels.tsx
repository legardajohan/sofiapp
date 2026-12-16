import { deleteBlockFromError } from '@sofiapp/api-client';
import { canDeleteStage, reassignTargets } from '@sofiapp/core';
import type { ManagedStageDTO } from '@sofiapp/shared/catalog';
import { useCallback, useState, type ReactElement } from 'react';
import { catalogHooks } from '@/catalog/hooks';
import { showToast } from '@/components/toast';
import { showActionError } from '@/inbox/actions/use-action-feedback';
import { useIsOnline } from '@/lib/online-manager';
import { DeleteStageSheet } from './delete-stage-sheet';
import { StageActionsSheet, type StageAction } from './stage-actions-sheet';
import { StageFormSheet, stagePatch, type StageFormValues } from './stage-form-sheet';

/** Which sheet is open. One at a time, like the rest of the app. */
type Panel =
  | { kind: 'actions'; stage: ManagedStageDTO }
  | { kind: 'form'; stage: ManagedStageDTO | null }
  | { kind: 'delete'; stage: ManagedStageDTO; inUse: number };

export interface StagePanels {
  /** Editar, Archivar o Reactivar, Eliminar for one stage. */
  openActions(stage: ManagedStageDTO): void;
  /** «Nueva etapa». */
  openCreate(): void;
  /** The open sheet, to render at the end of the screen. */
  sheets: ReactElement | null;
}

/**
 * Create, edit, archive and delete a stage in sheets (MOB-15 D4), shared by Más › Etapas and the
 * board so both follow the same flow: deleting a stage with leads asks where they go (`moveTo`), and
 * a lead that landed between loading and confirming turns the confirmation into that question.
 * Every mutation refreshes the catalog and the board (`invalidateCatalog`).
 *
 * @param stages Every stage of the tenant, with its lead count (`useStagesWithUsage`).
 */
export function useStagePanels(stages: readonly ManagedStageDTO[]): StagePanels {
  const online = useIsOnline();
  const create = catalogHooks.useCreateStage();
  const update = catalogHooks.useUpdateStage();
  const remove = catalogHooks.useDeleteStage();
  const [panel, setPanel] = useState<Panel | null>(null);
  const close = useCallback(() => setPanel(null), []);
  const openActions = useCallback((stage: ManagedStageDTO) => setPanel({ kind: 'actions', stage }), []);
  const openCreate = useCallback(() => setPanel({ kind: 'form', stage: null }), []);

  function setActive(stage: ManagedStageDTO, activo: boolean): void {
    update.mutate(
      { id: stage.id, body: { activo } },
      {
        onSuccess: () => {
          setPanel(null);
          showToast(activo ? 'Etapa reactivada' : 'Etapa archivada', `«${stage.label}»`);
        },
        onError: (error) => showActionError(activo ? 'No se pudo reactivar la etapa' : 'No se pudo archivar la etapa', error),
      },
    );
  }

  function runAction(stage: ManagedStageDTO, action: StageAction): void {
    switch (action) {
      case 'edit':
        setPanel({ kind: 'form', stage });
        return;
      case 'archive':
        setActive(stage, false);
        return;
      case 'reactivate':
        setActive(stage, true);
        return;
      case 'delete':
        setPanel({ kind: 'delete', stage, inUse: stage.leads ?? 0 });
        return;
    }
  }

  function submitForm(stage: ManagedStageDTO | null, values: StageFormValues): void {
    if (!stage) {
      create.mutate(
        { label: values.label, color: values.color },
        {
          onSuccess: (created) => {
            setPanel(null);
            showToast('Etapa creada', `«${created.label}» quedó al final del embudo.`);
          },
          onError: (error) => showActionError('No se pudo crear la etapa', error),
        },
      );
      return;
    }
    update.mutate(
      { id: stage.id, body: stagePatch(stage, values) },
      {
        onSuccess: () => {
          setPanel(null);
          showToast('Etapa guardada');
        },
        onError: (error) => showActionError('No se pudo guardar la etapa', error),
      },
    );
  }

  function confirmDelete(stage: ManagedStageDTO, moveTo?: string): void {
    remove.mutate(
      { id: stage.id, moveTo },
      {
        onSuccess: () => {
          setPanel(null);
          showToast(moveTo ? 'Leads movidos y etapa eliminada' : 'Etapa eliminada', `«${stage.label}»`);
        },
        onError: (error) => {
          // A lead landed between loading and confirming: ask where it goes, without closing.
          const block = deleteBlockFromError(error);
          if (block?.reason === 'en_uso') {
            setPanel({ kind: 'delete', stage, inUse: Math.max(block.inUse, 1) });
            return;
          }
          showActionError('No se pudo eliminar la etapa', error);
        },
      },
    );
  }

  let sheets: ReactElement | null = null;
  if (panel?.kind === 'actions') {
    sheets = (
      <StageActionsSheet
        stage={panel.stage}
        isEntry={!canDeleteStage(panel.stage)}
        online={online}
        onClose={close}
        onAction={(action) => runAction(panel.stage, action)}
      />
    );
  } else if (panel?.kind === 'form') {
    sheets = (
      <StageFormSheet
        key={panel.stage?.id ?? 'new'}
        open
        stage={panel.stage}
        isEntry={panel.stage !== null && !canDeleteStage(panel.stage)}
        pending={create.isPending || update.isPending}
        disabled={!online}
        onClose={close}
        onSubmit={(values) => submitForm(panel.stage, values)}
      />
    );
  } else if (panel?.kind === 'delete') {
    sheets = (
      <DeleteStageSheet
        key={`${panel.stage.id}-${panel.inUse}`}
        stage={panel.stage}
        inUse={panel.inUse}
        targets={reassignTargets(stages, panel.stage)}
        pending={remove.isPending}
        archiving={update.isPending}
        onClose={close}
        onConfirm={(moveTo) => confirmDelete(panel.stage, moveTo)}
        onArchive={() => setActive(panel.stage, false)}
      />
    );
  }

  return { openActions, openCreate, sheets };
}
