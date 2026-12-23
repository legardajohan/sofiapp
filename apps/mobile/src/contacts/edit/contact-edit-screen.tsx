import {
  buildContactPatch,
  contactFormFromCard,
  hasContactFormErrors,
  validateContactForm,
  type ContactFormValues,
} from '@sofiapp/core';
import type { ContactCardDTO, ContactOptionType, ExtractedDataDTO } from '@sofiapp/shared/contacts';
import { useNavigation, usePreventRemove, useRouter } from 'expo-router';
import { Lock, Sparkles } from 'lucide-react-native';
import { useEffect, useState, type ReactElement, type ReactNode } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StateMessage } from '@/components/list-states';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Text } from '@/components/ui/text';
import { useThemeColors } from '@/theme/use-theme-colors';
import { showActionError } from '@/inbox/actions/use-action-feedback';
import { contactsHooks } from '../hooks';
import { AttributesEditor } from './attributes-editor';
import { OptionSelect } from './option-select';

const CATALOGS: { type: ContactOptionType; field: 'nivelInteres' | 'objecionPrincipal' | 'rolContacto'; label: string }[] = [
  { type: 'interes', field: 'nivelInteres', label: 'Interés' },
  { type: 'objecion', field: 'objecionPrincipal', label: 'Objeción' },
  { type: 'rol', field: 'rolContacto', label: 'Rol' },
];

function FormField({
  label,
  error,
  locked,
  children,
}: {
  label: string;
  error?: string;
  locked?: boolean;
  children: ReactNode;
}): ReactElement {
  const colors = useThemeColors();
  return (
    <View className="gap-1.5">
      <View className="flex-row items-center gap-1">
        {locked ? <Lock size={13} color={colors.mutedForeground} /> : null}
        <Text className="text-sm font-medium">{label}</Text>
      </View>
      {children}
      {error ? (
        <Text accessibilityLiveRegion="polite" className="text-sm text-destructive">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

function ToggleRow({
  title,
  description,
  value,
  onChange,
  disabled,
}: {
  title: string;
  description: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled: boolean;
}): ReactElement {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={title}
      accessibilityHint={description}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => onChange(!value)}
      className="min-h-12 flex-row items-center gap-3"
    >
      <View className="flex-1">
        <Text className="text-sm font-medium">{title}</Text>
        <Text className="text-sm text-muted-foreground">{description}</Text>
      </View>
      <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Switch checked={value} onCheckedChange={() => undefined} />
      </View>
    </Pressable>
  );
}

/**
 * The edit form, seeded ONCE from the card and the AI extraction (it only fills gaps): if the card
 * refreshes while the user types, what they wrote does not vanish under the cursor.
 */
function EditForm({ contact, extracted }: { contact: ContactCardDTO; extracted: ExtractedDataDTO | null }): ReactElement {
  const colors = useThemeColors();
  const router = useRouter();
  const navigation = useNavigation();
  const save = contactsHooks.useUpdateContact(contact.id);
  const options = contactsHooks.useContactOptions();
  const fields = contactsHooks.useContactFields();
  const [seed] = useState(() => contactFormFromCard(contact, extracted));
  const [values, setValues] = useState<ContactFormValues>(seed.values);
  const set = (patch: Partial<ContactFormValues>): void => setValues((v) => ({ ...v, ...patch }));
  const canSensitive = contact.puedeVerSensibles;

  const patch = buildContactPatch(values, contact);
  const errors = validateContactForm(values, contact.nombre);
  const invalid = hasContactFormErrors(errors);
  const dirty = Object.keys(patch).length > 0;
  const canSave = dirty && !invalid && !save.isPending;

  // Leaving with unsaved changes asks first; after a save the screen leaves freely.
  const [saved, setSaved] = useState(false);
  usePreventRemove(dirty && !saved, ({ data }) => {
    Alert.alert('¿Descartar los cambios?', 'Lo que editaste no se ha guardado.', [
      { text: 'Seguir editando', style: 'cancel' },
      { text: 'Descartar', style: 'destructive', onPress: () => navigation.dispatch(data.action) },
    ]);
  });

  // Back only after the guard is lifted by the re-render with `saved`.
  useEffect(() => {
    if (saved) router.back();
  }, [saved, router]);

  function submit(): void {
    if (!canSave) return;
    // Only leaves once the backend confirms: on failure everything typed stays.
    save.mutate(patch, {
      onSuccess: () => setSaved(true),
      onError: (error) => showActionError('No se pudieron guardar los datos', error),
    });
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView contentContainerClassName="gap-5 px-4 pb-8 pt-4" keyboardShouldPersistTaps="handled">
        {seed.suggested.length > 0 ? (
          <View className="flex-row items-start gap-2 rounded-md bg-muted p-3">
            <Sparkles size={16} color={colors.primary} />
            <Text className="flex-1 text-sm text-muted-foreground">
              Algunos campos vienen de la extracción por IA y aún no están guardados. Revísalos y guarda para adoptarlos.
            </Text>
          </View>
        ) : null}
        <FormField label="Nombre" error={errors.nombre}>
          <Input
            accessibilityLabel="Nombre"
            value={values.nombre}
            onChangeText={(nombre) => set({ nombre })}
            placeholder="Nombre del contacto"
            maxLength={120}
            editable={!save.isPending}
            invalid={errors.nombre !== undefined}
          />
        </FormField>
        <FormField label="Teléfono" error={errors.telefono}>
          <Input
            accessibilityLabel="Teléfono"
            value={values.telefono}
            onChangeText={(telefono) => set({ telefono })}
            placeholder="573001112233"
            keyboardType="phone-pad"
            editable={!save.isPending}
            invalid={errors.telefono !== undefined}
          />
        </FormField>
        <FormField label="Correo" error={errors.correo} locked={!canSensitive}>
          <Input
            accessibilityLabel="Correo"
            value={values.correo}
            onChangeText={(correo) => set({ correo })}
            placeholder={canSensitive ? 'ana@empresa.com' : 'Sin acceso a este dato'}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            editable={canSensitive && !save.isPending}
            invalid={errors.correo !== undefined}
          />
        </FormField>
        <FormField label="Documento" locked={!canSensitive}>
          <Input
            accessibilityLabel="Documento"
            value={values.documento}
            onChangeText={(documento) => set({ documento })}
            placeholder={canSensitive ? 'Número de documento' : 'Sin acceso a este dato'}
            editable={canSensitive && !save.isPending}
          />
        </FormField>
        {CATALOGS.map(({ type, field, label }) => (
          <OptionSelect
            key={type}
            label={label}
            options={options.data?.[type] ?? []}
            value={values[field]}
            onChange={(value) => set({ [field]: value })}
            disabled={save.isPending}
          />
        ))}
        <AttributesEditor
          attributes={values.atributos}
          onChange={(atributos) => set({ atributos })}
          fields={(fields.data ?? []).filter((f) => f.activo)}
          canEditSensitive={canSensitive}
          errors={errors.atributos}
          disabled={save.isPending}
        />
        <View className="gap-2">
          <Text accessibilityRole="header" className="text-base font-semibold">
            Campañas
          </Text>
          <ToggleRow
            title="No quiere recibir campañas"
            description="Queda fuera de las campañas, pero puedes seguir escribiéndole."
            value={values.marketingOptOut}
            onChange={(marketingOptOut) => set({ marketingOptOut })}
            disabled={save.isPending}
          />
          <ToggleRow
            title="Bloqueado"
            description="Fuera de toda campaña, diga lo que diga el filtro."
            value={values.bloqueado}
            onChange={(bloqueado) => set({ bloqueado })}
            disabled={save.isPending}
          />
        </View>
      </ScrollView>
      <View className="border-t border-border px-4 py-3">
        <Button disabled={!canSave} onPress={submit}>
          <Text>{save.isPending ? 'Guardando…' : 'Guardar cambios'}</Text>
        </Button>
      </View>
    </KeyboardAvoidingView>
  );
}

/** Edit the contact at full screen (MOB-12 D7), with the same validation as the web. */
export function ContactEditScreen({ contactId }: { contactId: string }): ReactElement {
  const colors = useThemeColors();
  const history = contactsHooks.useContactHistory(contactId, { limit: 1 });

  return (
    <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: colors.background }}>
      {history.isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color={colors.mutedForeground} accessibilityLabel="Cargando los datos del contacto" />
        </View>
      ) : history.data ? (
        <EditForm contact={history.data.contacto} extracted={history.data.datosExtraidos} />
      ) : (
        <StateMessage
          title="No se pudieron cargar los datos"
          description="Revisa tu conexión e inténtalo de nuevo."
          action={{ label: 'Reintentar', onPress: () => void history.refetch() }}
        />
      )}
    </SafeAreaView>
  );
}
