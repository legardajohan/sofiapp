import {
  matchesSearch,
  splitTemplates,
  TEMPLATE_CATEGORY_LABEL,
  templateDisplayName,
  templateLanguageLabel,
} from '@sofiapp/core';
import type { ApprovedTemplateDTO, TemplateCategory } from '@sofiapp/shared/inbox';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ImageIcon } from 'lucide-react-native';
import { useState, type ReactElement } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Chips } from '@/components/chips';
import { Sheet } from '@/components/sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Text } from '@/components/ui/text';
import { useThemeColors } from '@/theme/use-theme-colors';
import { actionsHooks } from '../hooks';
import { mobileErrorMessage } from '@/lib/errors';
import { CategoryBadge, NeutralBadge, TemplateBody } from './template-body';

// MOB-07: approved WhatsApp templates, the only way to write with the 24 h window closed. Each
// `{{n}}` of the body gets a field; an image header goes with the template's default image.
// MOB-20 D2: each template is a card with a readable name, its category and a short preview;
// Meta's samples wait folded at the end, and the send form is the full preview before sending.

/** Past this many templates, the list gets a search field and category chips. */
const TOOLS_FROM = 6;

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

function Badges({ template }: { template: ApprovedTemplateDTO }): ReactElement | null {
  const language = templateLanguageLabel(template.language);
  if (!template.category && !language) return null;
  return (
    <View className="flex-row flex-wrap items-center gap-1.5">
      {template.category ? <CategoryBadge category={template.category} /> : null}
      {language ? <NeutralBadge>{language}</NeutralBadge> : null}
    </View>
  );
}

function TemplateCard({ template, onPress }: { template: ApprovedTemplateDTO; onPress: () => void }): ReactElement {
  const colors = useThemeColors();
  const name = templateDisplayName(template.name);
  const category = template.category ? `, ${TEMPLATE_CATEGORY_LABEL[template.category]}` : '';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}${category}`}
      accessibilityHint="Abre la vista previa para completarla y enviarla"
      onPress={onPress}
      testID={`template-${template.id}`}
      className="gap-2 rounded-xl border border-border bg-card px-3.5 py-3 active:bg-accent"
    >
      <View className="flex-row items-center gap-2">
        <Text numberOfLines={1} className="flex-1 text-base font-semibold">
          {name}
        </Text>
        {template.cabecera === 'IMAGE' ? <ImageIcon size={16} color={colors.mutedForeground} accessibilityLabel="Con imagen" /> : null}
        <ChevronRight size={18} color={colors.mutedForeground} />
      </View>
      <Badges template={template} />
      {template.cuerpo ? (
        <TemplateBody body={template.cuerpo} numberOfLines={3} className="text-sm leading-5 text-muted-foreground" />
      ) : (
        <Text className="text-sm text-muted-foreground">Sin texto visible.</Text>
      )}
    </Pressable>
  );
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
  const body = template.cuerpo ?? '';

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

      <Badges template={template} />

      <View className="gap-1.5 self-stretch rounded-2xl rounded-br-sm bg-primary px-3 py-2.5">
        {template.cabecera === 'IMAGE' ? (
          <View className="flex-row items-center gap-1.5">
            <ImageIcon size={14} color={colors.primaryForeground} />
            <Text className="text-xs text-primary-foreground/80">Con la imagen de la plantilla</Text>
          </View>
        ) : null}
        {body ? (
          <TemplateBody body={body} params={params} onPrimary className="text-primary-foreground" />
        ) : (
          <Text className="text-primary-foreground">Esta plantilla no tiene texto visible.</Text>
        )}
      </View>

      {params.map((value, index) => {
        const example = template.ejemplos?.[index]?.trim();
        return (
          <View key={index} className="gap-1.5">
            <Label nativeID={`template-param-${index}`}>{`Variable ${index + 1}`}</Label>
            <Input
              accessibilityLabelledBy={`template-param-${index}`}
              value={value}
              onChangeText={(text) => setParams((prev) => prev.map((p, i) => (i === index ? text : p)))}
              placeholder={example ? `Ej.: ${example}` : 'Escribe el valor'}
              maxLength={1024}
            />
          </View>
        );
      })}

      <Button
        disabled={!complete}
        onPress={() =>
          onSend({
            templateId: template.id,
            templateName: template.name,
            params: params.map((p) => p.trim()),
            preview: fillTemplate(body, params),
          })
        }
      >
        <Text>Enviar plantilla</Text>
      </Button>
    </View>
  );
}

type CategoryFilter = TemplateCategory | 'all';

function TemplateList({
  templates,
  onPick,
}: {
  templates: readonly ApprovedTemplateDTO[];
  onPick: (template: ApprovedTemplateDTO) => void;
}): ReactElement {
  const colors = useThemeColors();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [samplesOpen, setSamplesOpen] = useState(false);

  const tools = templates.length > TOOLS_FROM;
  const present = [...new Set(templates.flatMap((t) => (t.category ? [t.category] : [])))];
  const shown = templates.filter(
    (t) =>
      (category === 'all' || t.category === category) &&
      matchesSearch(query, templateDisplayName(t.name), t.name, t.cuerpo),
  );
  const { own, samples } = splitTemplates(shown);
  // A search that only finds samples opens them: hiding the only results would read as «nothing».
  const samplesVisible = samplesOpen || (query.trim() !== '' && own.length === 0);

  return (
    <View className="gap-3">
      {tools ? (
        <View className="gap-2">
          <Input
            value={query}
            onChangeText={setQuery}
            placeholder="Buscar plantilla"
            accessibilityLabel="Buscar plantilla"
            autoCorrect={false}
            returnKeyType="search"
          />
          {present.length > 1 ? (
            <Chips
              options={[
                { value: 'all' as const, label: 'Todas' },
                ...present.map((c) => ({ value: c, label: TEMPLATE_CATEGORY_LABEL[c] })),
              ]}
              value={category}
              onChange={setCategory}
              label="Categoría"
              testID="template-category"
            />
          ) : null}
        </View>
      ) : null}

      {shown.length === 0 ? (
        <Text className="py-4 text-muted-foreground">Ninguna plantilla coincide con la búsqueda.</Text>
      ) : null}

      <View className="gap-2.5">
        {own.map((t) => (
          <TemplateCard key={t.id} template={t} onPress={() => onPick(t)} />
        ))}
      </View>

      {samples.length > 0 ? (
        <View className="gap-2.5">
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: samplesVisible }}
            accessibilityLabel={`Ejemplos de Meta, ${samples.length}`}
            onPress={() => setSamplesOpen((v) => !v)}
            testID="template-samples"
            className="min-h-11 flex-row items-center gap-2 rounded-xl px-1 active:bg-accent"
          >
            <View className="flex-1">
              <Text className="text-sm font-medium">{`Ejemplos de Meta (${samples.length})`}</Text>
              <Text className="text-xs text-muted-foreground">Plantillas de prueba que Meta crea en cada cuenta</Text>
            </View>
            {samplesVisible ? (
              <ChevronUp size={18} color={colors.mutedForeground} />
            ) : (
              <ChevronDown size={18} color={colors.mutedForeground} />
            )}
          </Pressable>
          {samplesVisible ? samples.map((t) => <TemplateCard key={t.id} template={t} onPress={() => onPick(t)} />) : null}
        </View>
      ) : null}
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
          {mobileErrorMessage(templates.error, 'No se pudieron cargar las plantillas.')}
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
    body = <TemplateList templates={templates.data} onPick={setSelected} />;
  }

  return (
    <Sheet
      open={open}
      onClose={close}
      title={selected ? templateDisplayName(selected.name) : 'Enviar plantilla'}
      description={selected ? undefined : 'Pasaron más de 24 horas desde el último mensaje del contacto: solo puedes escribirle con una plantilla aprobada.'}
    >
      {body}
    </Sheet>
  );
}
