import { userDependenciesFromError } from '@sofiapp/api-client';
import { flowsNotice, retireNeeds } from '@sofiapp/core';
import type { DeleteUserBody, ManagedUserDTO, UserDependenciesDTO } from '@sofiapp/shared/users';
import { useEffect, useState, type ReactElement } from 'react';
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
import { showActionError } from '@/inbox/actions/use-action-feedback';
import { usePeople, usersHooks } from './hooks';
import {
  conversationsBody,
  ConversationsResolution,
  EMPTY_CONVERSATIONS,
  EMPTY_TEAM,
  teamBody,
  TeamResolution,
  type ConversationsChoice,
  type TeamChoice,
} from './resolution';

export type RetireMode = 'deactivate' | 'delete';

const COPY: Readonly<
  Record<RetireMode, { title(name: string): string; description: string; confirm: string; failed: string }>
> = {
  deactivate: {
    title: (name) => `¿Desactivar a ${name}?`,
    description:
      'Pierde el acceso y se cierran sus sesiones en todos sus dispositivos. Puedes reactivarlo cuando quieras.',
    confirm: 'Desactivar',
    failed: 'No se pudo desactivar',
  },
  delete: {
    title: (name) => `¿Eliminar a ${name}?`,
    description:
      'Pierde el acceso, se cierran sus sesiones en todos sus dispositivos y deja la lista de usuarios. No se puede deshacer.',
    confirm: 'Eliminar',
    failed: 'No se pudo eliminar',
  },
};

type Phase = 'confirm' | 'sending' | 'resolve';

/**
 * Deactivate or delete someone (MOB-18 D7): a destructive confirmation first. If the API answers
 * that they still have conversations or a team (409), a sheet asks where those go and tries again.
 * Mounted while a request is open: the mutation outlives the dialog closing.
 */
export function RetireFlow({
  user,
  mode,
  onClose,
}: {
  user: ManagedUserDTO;
  mode: RetireMode;
  onClose(): void;
}): ReactElement {
  const copy = COPY[mode];
  const setState = usersHooks.useSetState();
  const remove = usersHooks.useRemove();
  const pending = setState.isPending || remove.isPending;
  const { people, coordinators } = usePeople(user.id);
  const [dialogOpen, setDialogOpen] = useState(true);
  const [phase, setPhase] = useState<Phase>('confirm');
  const [conflict, setConflict] = useState<UserDependenciesDTO | null>(null);
  const [conversations, setConversations] = useState<ConversationsChoice>(EMPTY_CONVERSATIONS);
  const [team, setTeam] = useState<TeamChoice>(EMPTY_TEAM);

  // Closing the dialog without confirming is a cancel. Confirming changes the phase in the same
  // press, so whichever of the two runs first, this only fires on a real cancel.
  useEffect(() => {
    if (!dialogOpen && phase === 'confirm') onClose();
  }, [dialogOpen, phase, onClose]);

  function send(resolution: DeleteUserBody): void {
    const callbacks = {
      onSuccess: onClose,
      onError: (error: Error) => {
        const dependencies = userDependenciesFromError(error);
        if (dependencies) {
          setConflict(dependencies);
          setPhase('resolve');
        } else {
          showActionError(copy.failed, error);
          onClose();
        }
      },
    };
    if (mode === 'deactivate') {
      setState.mutate({ id: user.id, body: { activo: false, ...resolution } }, callbacks);
    } else {
      remove.mutate({ id: user.id, body: resolution }, callbacks);
    }
  }

  function confirm(): void {
    setPhase('sending');
    send({});
  }

  const needs = conflict ? retireNeeds(conflict) : { conversations: false, team: false };
  const conversationsPart = conversationsBody(conversations);
  const teamPart = teamBody(team);
  const ready = (!needs.conversations || conversationsPart !== null) && (!needs.team || teamPart !== null) && !pending;
  const notice = conflict ? flowsNotice(conflict.flujos) : null;

  function resolve(): void {
    if (!ready) return;
    send({
      ...(needs.conversations && conversationsPart ? { conversaciones: conversationsPart } : {}),
      ...(needs.team && teamPart ? { equipo: teamPart } : {}),
    });
  }

  return (
    <>
      <AlertDialog open={dialogOpen && phase === 'confirm'} onOpenChange={setDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{copy.title(user.nombre)}</AlertDialogTitle>
            <AlertDialogDescription>{copy.description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction testID="retire-confirm" variant="destructive" onPress={confirm}>
              <Text>{copy.confirm}</Text>
            </AlertDialogAction>
            <AlertDialogCancel>
              <Text>Volver</Text>
            </AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Sheet
        open={phase === 'resolve'}
        onClose={onClose}
        title={`Antes de ${mode === 'deactivate' ? 'desactivar' : 'eliminar'} a ${user.nombre}`}
        description="Elige a dónde va lo que tiene a su cargo."
        footer={
          <Button testID="retire-resolve" variant="destructive" disabled={!ready} onPress={resolve}>
            <Text>{pending ? 'Guardando…' : copy.confirm}</Text>
          </Button>
        }
      >
        <View className="gap-5">
          {conflict && needs.conversations ? (
            <ConversationsResolution
              count={conflict.asignadas}
              people={people}
              value={conversations}
              onChange={setConversations}
            />
          ) : null}
          {conflict && needs.team ? (
            <TeamResolution count={conflict.asesores} coordinators={coordinators} value={team} onChange={setTeam} />
          ) : null}
          {notice ? <Text className="text-sm text-muted-foreground">{notice}</Text> : null}
        </View>
      </Sheet>
    </>
  );
}
