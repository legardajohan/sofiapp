import { COMMERCIAL_STATUS_LABEL, formatInteger } from '@sofiapp/core';
import type { ContactCardDTO, ContactOptionDTO, ContactOptionsByType, ContactOptionType } from '@sofiapp/shared/contacts';
import { History, IdCard } from 'lucide-react-native';
import type { ReactElement } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/text';
import { useThemeColors } from '@/theme/use-theme-colors';
import { TagChip } from '@/inbox/tag-chip';
import { formatDateTime, formatShortDate } from './format';
import { OptionChip } from './option-chip';
import { Field, Section } from './section';
import { SensitiveValue } from './sensitive-value';

const CATALOGS: { type: ContactOptionType; field: 'nivelInteres' | 'objecionPrincipal' | 'rolContacto'; label: string }[] = [
  { type: 'interes', field: 'nivelInteres', label: 'Interés' },
  { type: 'objecion', field: 'objecionPrincipal', label: 'Objeción' },
  { type: 'rol', field: 'rolContacto', label: 'Rol' },
];

/** The option behind a stored key, archived ones included so older cards still read. */
function findOption(options: ContactOptionsByType | undefined, type: ContactOptionType, key: string): ContactOptionDTO | undefined {
  return options?.[type].find((o) => o.key === key);
}

function Empty(): ReactElement {
  return <Text className="text-sm italic text-muted-foreground">Sin registrar</Text>;
}

/** Identity, catalogs, custom fields and campaigns of the contact (MOB-12 D4, D6). */
export function ContactDetails({
  contact,
  options,
}: {
  contact: ContactCardDTO;
  options: ContactOptionsByType | undefined;
}): ReactElement {
  const colors = useThemeColors();
  const hidden = !contact.puedeVerSensibles;

  return (
    <Section icon={<IdCard size={18} color={colors.primary} />} title="Datos">
      <Field label="Estado">
        <Text className="text-sm">{(COMMERCIAL_STATUS_LABEL as Readonly<Record<string, string>>)[contact.estadoComercial] ?? contact.estadoComercial}</Text>
      </Field>
      <Field label="Teléfono">
        <Text className="text-sm font-medium" selectable>
          {contact.telefono}
        </Text>
      </Field>
      <Field label="Correo">
        <SensitiveValue value={contact.correo} hidden={hidden} />
      </Field>
      <Field label="Documento">
        <SensitiveValue value={contact.documento} hidden={hidden} />
      </Field>
      {CATALOGS.map(({ type, field, label }) => {
        const key = contact[field];
        const option = key ? findOption(options, type, key) : undefined;
        return (
          <Field key={type} label={label}>
            {key === null ? <Empty /> : option ? <OptionChip option={option} /> : <Text className="text-sm">{key}</Text>}
          </Field>
        );
      })}
      <Field label="Etiquetas">
        {contact.tags.length > 0 ? (
          <View className="flex-row flex-wrap gap-1.5">
            {contact.tags.map((tag) => (
              <TagChip key={tag.id} tag={tag} />
            ))}
          </View>
        ) : (
          <Text className="text-sm italic text-muted-foreground">Sin etiquetas</Text>
        )}
      </Field>
      {contact.atributos.map((attribute) => (
        <Field key={attribute.key} label={attribute.label}>
          {attribute.sensible ? (
            <SensitiveValue value={attribute.valor} hidden={attribute.oculto} />
          ) : (
            <Text className="text-sm" selectable>
              {attribute.valor}
            </Text>
          )}
        </Field>
      ))}
      {contact.marketingOptOut || contact.bloqueado ? (
        <Field label="Campañas">
          <Text className="text-sm">
            {contact.bloqueado ? 'Bloqueado: fuera de toda campaña' : 'No quiere recibir campañas'}
          </Text>
        </Field>
      ) : null}
    </Section>
  );
}

/** When the contact arrived, when they last wrote and how long the conversation is (MOB-12 D5). */
export function ContactHistory({ contact, messageCount }: { contact: ContactCardDTO; messageCount: number }): ReactElement {
  const colors = useThemeColors();
  return (
    <Section icon={<History size={18} color={colors.primary} />} title="Historial">
      <Field label="Cliente desde">
        <Text className="text-sm">{formatShortDate(contact.createdAt)}</Text>
      </Field>
      <Field label="Último mensaje">
        {contact.ultimoMensajeAt ? <Text className="text-sm">{formatDateTime(contact.ultimoMensajeAt)}</Text> : <Empty />}
      </Field>
      <Field label="Mensajes">
        <Text className="text-sm" style={{ fontVariant: ['tabular-nums'] }}>
          {formatInteger(messageCount)}
        </Text>
      </Field>
    </Section>
  );
}
