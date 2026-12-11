import { apiErrorMessage } from '@sofiapp/api-client';
import type { ApprovedTemplateDTO } from '@sofiapp/shared/inbox';
import { ChevronLeft, FileText, ImageIcon } from 'lucide-react-native';
import { useState, type ReactElement } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Sheet, SheetRow } from '@/components/sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Text } from '@/components/ui/text';
import { useThemeColors } from '@/theme/use-theme-colors';
import { actionsHooks } from '../hooks';

// MOB-07: approved WhatsApp templates, the only way to write with the 24 h window closed. Each
// `{{n}}` of the body gets a field; an image header goes with the template's default image.

const PLACEHOLDER = /\{\{(\d+)\}\}/g;

/** The body with the values typed so far; an empty value keeps its `{{n}}` visible. */
export function fillTemplate(body: string, params: readonly string[]): string {
  return body.replace(PLACEHOLDER, (whole, n: string) => {
    const value = params[Number(n) - 1]?.trim();
    return value ? value : whole;
  });
}

export interface TemplateChoice {
  templateId: string;
  templateName: string;
  params: string[];
  preview: string;
}

function TemplateForm({
  template,
  onBack,
  onSend,
}: {
  template: ApprovedTemplateDTO;
  onBack: () => void;
  onSend: (choice: TemplateChoice) => void;
}): ReactElement {
  const colors = useThemeColors();
  const [params, setParams] = useState<string[]>(() => Array.from({ length: template.parametrosBody }, () => ''));
  const complete = params.every((p) => p.trim() !== '');
  const preview = fillTemplate(template.cuerpo ?? '', params);

  return (
    <View className="gap-4">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Volver a la lista de plantillas"
        onPress={onBack}
        className="min-h-11 flex-row items-center gap-1 self-start pr-3"
      >
        <ChevronLeft size={20} color={colors.primary} />
        <Text className="text-base font-medium text-primary">Plantillas</Text>
      </Pressable>

      <View className="gap-1.5 rounded-2xl rounded-br-sm bg-primary px-3 py-2.5">
        {template.cabecera === 'IMAGE' ? (
          <View className="flex-row items-center gap-1.5">
            <ImageIcon size={14} color={colors.primaryForeground} />
            <Text className="text-xs text-primary-foreground/80">Con la imagen de la plantilla</Text>
          </View>
        ) : null}
        <Text className="text-primary-foreground">{preview || 'Esta plantilla no tiene texto visible.'}</Text>
      </View>

      {params.map((value, index) => (
        <View key={index} className="gap-1.5">
          <Label nativeID={`template-param-${index}`}>{`Variable {{${index + 1}}}`}</Label>
          <Input
            accessibilityLabelledBy={`template-param-${index}`}
            value={value}
            onChangeText={(text) => setParams((prev) => prev.map((p, i) => (i === index ? text : p)))}
            placeholder="Escribe el valor"
            maxLength={1024}
          />
        </View>
      ))}

      <Button
        disabled={!complete}
        onPress={() => onSend({ templateId: template.id, templateName: template.name, params: params.map((p) => p.trim()), preview })}
      >
        <Text>Enviar plantilla</Text>
      </Button>
    </View>
  );
}

export function TemplatePicker({
  open,
  onClose,
  onSend,
}: {
  open: boolean;
  onClose: () => void;
  onSend: (choice: TemplateChoice) => void;
}): ReactElement {
  const colors = useThemeColors();
  const templates = actionsHooks.useApprovedTemplates(open);
  const [selected, setSelected] = useState<ApprovedTemplateDTO | null>(null);

  function close(): void {
    setSelected(null);
    onClose();
  }

  let body: ReactElement;
  if (selected) {
    body = (
      <TemplateForm
        key={selected.id}
        template={selected}
        onBack={() => setSelected(null)}
        onSend={(choice) => {
          close();
          onSend(choice);
        }}
      />
    );
  } else if (templates.isPending) {
    body = <ActivityIndicator className="py-8" color={colors.mutedForeground} accessibilityLabel="Cargando plantillas" />;
  } else if (templates.isError) {
    body = (
      <View className="gap-3 py-4">
        <Text className="text-muted-foreground">
          {apiErrorMessage(templates.error, 'No se pudieron cargar las plantillas.')}
        </Text>
        <Button variant="outline" onPress={() => void templates.refetch()}>
          <Text>Reintentar</Text>
        </Button>
      </View>
    );
  } else if (templates.data.length === 0) {
    body = (
      <Text className="py-4 text-muted-foreground">
        Tu empresa todavía no tiene plantillas aprobadas por WhatsApp que se puedan enviar desde aquí.
      </Text>
    );
  } else {
    body = (
      <View>
        {templates.data.map((t) => (
          <SheetRow
            key={t.id}
            icon={<FileText size={20} color={colors.mutedForeground} />}
            label={t.name}
            hint={t.cuerpo ?? undefined}
            onPress={() => setSelected(t)}
          />
        ))}
      </View>
    );
  }

  return (
    <Sheet
      open={open}
      onClose={close}
      title={selected ? selected.name : 'Enviar plantilla'}
      description={selected ? undefined : 'Pasaron más de 24 horas desde el último mensaje del contacto: solo puedes escribirle con una plantilla aprobada.'}
    >
      {body}
    </Sheet>
  );
}
