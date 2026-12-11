import type { ConversationDTO } from '@sofiapp/shared/inbox';
import { ChartNoAxesColumn, Tag, UserRoundPlus } from 'lucide-react-native';
import { useState, type ReactElement } from 'react';
import { Sheet, SheetRow } from '@/components/sheet';
import { useThemeColors } from '@/theme/use-theme-colors';
import { AssignSheet } from './assign-sheet';
import { StageSheet } from './stage-sheet';
import { TagsSheet } from './tags-sheet';

// MOB-07: the conversation's actions, from the thread header.

type Panel = 'menu' | 'assign' | 'tags' | 'stage' | null;

export function useConversationActions(): { panel: Panel; open: () => void; show: (p: Panel) => void } {
  const [panel, setPanel] = useState<Panel>(null);
  return { panel, open: () => setPanel('menu'), show: setPanel };
}

export function ConversationActionsSheet({
  conversation,
  panel,
  show,
}: {
  conversation: ConversationDTO;
  panel: Panel;
  show: (p: Panel) => void;
}): ReactElement {
  const colors = useThemeColors();
  const close = (): void => show(null);
  const tagNames = conversation.tags.map((t) => t.nombre).join(', ');

  return (
    <>
      <Sheet open={panel === 'menu'} onClose={close} title={conversation.nombre ?? conversation.telefono}>
        <SheetRow
          icon={<UserRoundPlus size={22} color={colors.foreground} />}
          label="Asignar o traspasar"
          hint={conversation.asignadoANombre ? `La atiende ${conversation.asignadoANombre}` : 'Sin asignar'}
          onPress={() => show('assign')}
        />
        <SheetRow
          icon={<Tag size={22} color={colors.foreground} />}
          label="Etiquetas"
          hint={tagNames || 'Sin etiquetas'}
          onPress={() => show('tags')}
        />
        <SheetRow
          icon={<ChartNoAxesColumn size={22} color={colors.foreground} />}
          label={conversation.leadId ? 'Cambiar etapa' : 'Crear lead'}
          hint={conversation.leadId ? 'Mueve el lead en el embudo' : 'Este contacto todavía no es un lead'}
          onPress={() => show('stage')}
        />
      </Sheet>
      <AssignSheet conversation={conversation} open={panel === 'assign'} onClose={close} />
      {/* Mounted only while open: their draft state starts from the conversation each time. */}
      {panel === 'tags' ? <TagsSheet conversation={conversation} open onClose={close} /> : null}
      {panel === 'stage' ? <StageSheet conversation={conversation} open onClose={close} /> : null}
    </>
  );
}
