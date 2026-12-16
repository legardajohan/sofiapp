import { isApiError } from '@sofiapp/api-client';
import type { LeadListItemDTO } from '@sofiapp/shared/leads';
import type { OrganizerItemDTO, OrganizerState } from '@sofiapp/shared/organizer';
import { useRouter } from 'expo-router';
import { ListTodo } from 'lucide-react-native';
import { useMemo, type ReactElement } from 'react';
import { Pressable, View } from 'react-native';
import { SkeletonRows, StateMessage } from '@/components/list-states';
import { Sheet } from '@/components/sheet';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { useOrganizerFilters } from '@/organizer/filters.store';
import { organizerHooks, useCanUseOrganizer } from '@/organizer/hooks';
import { PendingRow } from '@/organizer/pending-row';
import { useThemeColors } from '@/theme/use-theme-colors';

/** The states still waiting for someone, overdue first: what the lead's button counts and lists. */
const OPEN_STATES: readonly OrganizerState[] = ['vencido', 'pendiente', 'pospuesto'];

/**
 * The lead's conversation IS its contact (`origen.conversacionId` → `Cliente`), so the reminders of
 * the lead's notes are the Organizer's pending tasks of that contact.
 */
function contactOf(lead: LeadListItemDTO): string {
  return lead.conversacionId;
}

/**
 * The card's «Pendientes» button: how many reminders of the lead's notes are still open, in red when
 * one is overdue. Hidden for whoever cannot read notes (the same gate as the Organizer).
 */
export function LeadPendingsButton({
  lead,
  onOpen,
}: {
  lead: LeadListItemDTO;
  onOpen(lead: LeadListItemDTO): void;
}): ReactElement | null {
  const colors = useThemeColors();
  const allowed = useCanUseOrganizer();
  const filters = useMemo(() => ({ clienteId: contactOf(lead) }), [lead]);
  const counts = organizerHooks.useCounts(filters, allowed);
  if (!allowed) return null;

  const open = counts.data ? OPEN_STATES.reduce((sum, state) => sum + (counts.data[state] ?? 0), 0) : 0;
  const overdue = counts.data?.vencido ?? 0;
  const label =
    open === 0
      ? `Pendientes de «${lead.nombre}»: ninguno`
      : `Pendientes de «${lead.nombre}»: ${open}${overdue > 0 ? `, ${overdue} vencido${overdue === 1 ? '' : 's'}` : ''}`;

  return (
    <Pressable
      testID={`pendings-${lead.id}`}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint="Muestra los recordatorios de sus notas"
      onPress={() => onOpen(lead)}
      className="h-11 flex-row items-center gap-1.5 rounded-md px-2 active:bg-accent"
    >
      <ListTodo size={18} color={open > 0 ? colors.foreground : colors.mutedForeground} />
      <Text className={cn('text-sm font-medium', open > 0 ? 'text-foreground' : 'text-muted-foreground')}>
        Pendientes
      </Text>
      {open > 0 ? (
        <View
          testID={`pendings-count-${lead.id}`}
          style={{ minWidth: 20, height: 20 }}
          className={cn('items-center justify-center rounded-full px-1.5', overdue > 0 ? 'bg-destructive' : 'bg-primary')}
        >
          <Text
            className={cn(
              'text-xs font-semibold tabular-nums',
              overdue > 0 ? 'text-destructive-foreground' : 'text-primary-foreground',
            )}
          >
            {open > 99 ? '99+' : open}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/** The sheet's content, mounted only with a lead so no request goes out without its contact. */
function LeadPendingsBody({ lead, onClose }: { lead: LeadListItemDTO; onClose(): void }): ReactElement {
  const router = useRouter();
  const filterByClient = useOrganizerFilters((s) => s.filterByClient);
  const filters = useMemo(() => ({ clienteId: contactOf(lead) }), [lead]);
  const overdue = organizerHooks.useList('vencido', filters, 1);
  const pending = organizerHooks.useList('pendiente', filters, 1);
  const postponed = organizerHooks.useList('pospuesto', filters, 1);
  const queries = [overdue, pending, postponed];

  const openLead = (): void => {
    onClose();
    router.push(`/leads/${lead.id}`);
  };

  if (queries.some((q) => isApiError(q.error) && q.error.status === 403)) {
    return <StateMessage title="Los pendientes no están disponibles para tu rol" />;
  }
  if (queries.some((q) => q.isPending)) {
    return <SkeletonRows label="Cargando los pendientes" count={3} />;
  }
  if (queries.some((q) => q.isError)) {
    return (
      <StateMessage
        title="No se pudieron cargar los pendientes"
        description="Revisa tu conexión e inténtalo de nuevo."
        action={{ label: 'Reintentar', onPress: () => queries.forEach((q) => void q.refetch()) }}
      />
    );
  }

  const items: OrganizerItemDTO[] = queries.flatMap((q) => q.data?.data ?? []);
  const total = queries.reduce((sum, q) => sum + (q.data?.total ?? 0), 0);

  if (items.length === 0) {
    return (
      <StateMessage
        title="Sin pendientes"
        description="Agrega una nota con recordatorio en el lead y aparecerá aquí."
        action={{ label: 'Abrir el lead', onPress: openLead }}
      />
    );
  }

  return (
    <View>
      {/* The sheet already scrolls and pads its body; the rows bring their own padding. */}
      <View testID="lead-pendings-list" className="-mx-5">
        {items.map((item) => (
          <PendingRow
            key={item.id}
            item={item}
            onPress={(picked) => {
              onClose();
              router.push(`/organizer/${picked.id}`);
            }}
          />
        ))}
      </View>
      <View className="flex-row flex-wrap gap-2 pt-3">
        <Button variant="outline" onPress={openLead}>
          <Text>Agregar en las notas</Text>
        </Button>
        {total > items.length ? (
          <Button
            variant="ghost"
            onPress={() => {
              filterByClient(contactOf(lead), lead.nombre);
              onClose();
              router.navigate('/organizer');
            }}
          >
            <Text className="text-primary">Ver los {total} en el Organizador</Text>
          </Button>
        ) : null}
      </View>
    </View>
  );
}

/** «Pendientes de <lead>»: the open reminders of the lead's notes; each one opens its detail. */
export function LeadPendingsSheet({
  lead,
  onClose,
}: {
  lead: LeadListItemDTO | null;
  onClose(): void;
}): ReactElement {
  return (
    <Sheet
      open={lead !== null}
      onClose={onClose}
      title={lead ? `Pendientes de ${lead.nombre}` : 'Pendientes'}
      description="Los recordatorios de las notas del lead que siguen abiertos."
    >
      {lead ? <LeadPendingsBody lead={lead} onClose={onClose} /> : null}
    </Sheet>
  );
}
