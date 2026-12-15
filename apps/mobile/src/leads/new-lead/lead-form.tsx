import { leadFormToPayload, validateLeadForm, type LeadFormValues } from '@sofiapp/core';
import type { ConversationDTO } from '@sofiapp/shared/inbox';
import type { LeadDTO } from '@sofiapp/shared/leads';
import { useState, type ReactElement } from 'react';
import { ScrollView, View } from 'react-native';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Text } from '@/components/ui/text';
import { leadsHooks, useCanMutate } from '../hooks';
import { OfflineActionHint } from '../lead-ui';

function FormField({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error: string | undefined;
  children: ReactElement;
}): ReactElement {
  return (
    <View className="gap-1.5">
      <Label nativeID={id}>{label}</Label>
      {children}
      {error ? (
        <Text accessibilityRole="alert" className="text-sm text-destructive">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * Step 2 of «Nuevo lead» (MOB-14 D9): the contact's data, prefilled and checked with the API's own
 * rules before sending. Errors show once the user tried to save, not while typing.
 */
export function LeadForm({
  conversation,
  onCreated,
  onFailed,
  onBack,
}: {
  conversation: ConversationDTO;
  onCreated(lead: LeadDTO): void;
  onFailed(error: unknown): void;
  onBack(): void;
}): ReactElement {
  const canMutate = useCanMutate();
  const create = leadsHooks.useCreateLead();
  const [values, setValues] = useState<LeadFormValues>({
    nombre: conversation.nombre ?? '',
    telefono: conversation.telefono,
    correo: '',
  });
  const [tried, setTried] = useState(false);
  const errors = tried ? validateLeadForm(values) : {};

  function set(field: keyof LeadFormValues, value: string): void {
    setValues((prev) => ({ ...prev, [field]: value }));
  }

  function save(): void {
    setTried(true);
    if (Object.keys(validateLeadForm(values)).length > 0) return;
    create.mutate(leadFormToPayload(values, conversation.id), { onSuccess: onCreated, onError: onFailed });
  }

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="gap-5 p-6">
      <Text className="text-sm text-muted-foreground">
        Revisa los datos del contacto. El lead entra a la primera etapa del embudo.
      </Text>
      <FormField id="new-lead-name" label="Nombre" error={errors.nombre}>
        <Input
          testID="lead-form-name"
          accessibilityLabelledBy="new-lead-name"
          value={values.nombre}
          onChangeText={(v) => set('nombre', v)}
          maxLength={120}
          autoCapitalize="words"
          invalid={Boolean(errors.nombre)}
        />
      </FormField>
      <FormField id="new-lead-phone" label="Teléfono" error={errors.telefono}>
        <Input
          testID="lead-form-phone"
          accessibilityLabelledBy="new-lead-phone"
          value={values.telefono}
          onChangeText={(v) => set('telefono', v)}
          keyboardType="phone-pad"
          invalid={Boolean(errors.telefono)}
        />
      </FormField>
      <FormField id="new-lead-email" label="Correo (opcional)" error={errors.correo}>
        <Input
          testID="lead-form-email"
          accessibilityLabelledBy="new-lead-email"
          value={values.correo}
          onChangeText={(v) => set('correo', v)}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          invalid={Boolean(errors.correo)}
        />
      </FormField>
      {canMutate ? null : <OfflineActionHint />}
      <View className="gap-3 pt-2">
        <Button testID="lead-form-save" size="lg" disabled={!canMutate || create.isPending} onPress={save}>
          <Text>{create.isPending ? 'Creando…' : 'Crear lead'}</Text>
        </Button>
        <Button variant="ghost" onPress={onBack} disabled={create.isPending}>
          <Text>Elegir otra conversación</Text>
        </Button>
      </View>
    </ScrollView>
  );
}
