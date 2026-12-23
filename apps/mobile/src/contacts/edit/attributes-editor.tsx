import type { ContactAttributeErrors, ContactAttributeInput } from '@sofiapp/core';
import type { ContactFieldDTO } from '@sofiapp/shared/contacts';
import { ChevronDown, Lock, Plus, X } from 'lucide-react-native';
import { useState, type ReactElement } from 'react';
import { Pressable, View } from 'react-native';
import { Sheet } from '@/components/sheet';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { useThemeColors } from '@/theme/use-theme-colors';

interface AttributesEditorProps {
  attributes: ContactAttributeInput[];
  onChange: (attributes: ContactAttributeInput[]) => void;
  /** Active fields of the company's catalog. */
  fields: ContactFieldDTO[];
  /** Without permission, sensitive rows show but cannot be touched, and sensitive fields cannot be picked. */
  canEditSensitive: boolean;
  errors: ContactAttributeErrors;
  disabled?: boolean;
}

/**
 * Custom fields of the contact (MOB-12 D7, HU-FLOW-05): pick a field of the catalog and write its
 * value. What is sensitive and how it is named is decided by the catalog, not by the row. Creating
 * fields stays on the web.
 */
export function AttributesEditor({
  attributes,
  onChange,
  fields,
  canEditSensitive,
  errors,
  disabled = false,
}: AttributesEditorProps): ReactElement {
  const colors = useThemeColors();
  const [picking, setPicking] = useState<number | null>(null);
  const used = new Set(attributes.map((a) => a.key));

  function update(index: number, patch: Partial<ContactAttributeInput>): void {
    onChange(attributes.map((a, i) => (i === index ? { ...a, ...patch } : a)));
  }

  return (
    <View className="gap-3">
      <View className="gap-0.5">
        <Text accessibilityRole="header" className="text-base font-semibold">
          Campos personalizados
        </Text>
        <Text className="text-sm text-muted-foreground">Los campos los define tu empresa desde la web.</Text>
      </View>
      {attributes.map((attribute, index) => {
        const locked = attribute.sensible && !canEditSensitive;
        const error = errors[index];
        return (
          <View key={index} className="gap-1.5">
            <View className="flex-row items-center gap-2">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Campo: ${attribute.label || 'sin elegir'}`}
                accessibilityState={{ disabled: disabled || locked }}
                disabled={disabled || locked}
                onPress={() => setPicking(index)}
                className="min-h-11 flex-1 flex-row items-center gap-1.5 rounded-md border border-input bg-background px-3 active:bg-accent"
              >
                {attribute.sensible ? <Lock size={14} color={colors.mutedForeground} /> : null}
                <Text className={attribute.label ? 'flex-1 text-sm' : 'flex-1 text-sm text-muted-foreground'} numberOfLines={1}>
                  {attribute.label || 'Elige un campo'}
                </Text>
                <ChevronDown size={16} color={colors.mutedForeground} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Quitar ${attribute.label || 'este campo'}`}
                disabled={disabled || locked}
                onPress={() => onChange(attributes.filter((_, i) => i !== index))}
                className="h-11 w-11 items-center justify-center rounded-full active:bg-accent"
              >
                <X size={18} color={colors.mutedForeground} />
              </Pressable>
            </View>
            <Input
              accessibilityLabel={`Valor de ${attribute.label || 'este campo'}`}
              value={attribute.valor}
              onChangeText={(valor) => update(index, { valor })}
              placeholder={locked ? 'Sin acceso a este dato' : attribute.key ? 'Escribe el valor' : 'Primero elige el campo'}
              editable={!disabled && !locked && attribute.key !== ''}
              invalid={error !== undefined}
            />
            {error ? (
              <Text accessibilityLiveRegion="polite" className="text-sm text-destructive">
                {error}
              </Text>
            ) : null}
          </View>
        );
      })}
      <Pressable
        accessibilityRole="button"
        disabled={disabled}
        onPress={() => onChange([...attributes, { key: '', label: '', valor: '', sensible: false }])}
        className="min-h-11 flex-row items-center gap-2 self-start rounded-md px-1 active:bg-accent"
      >
        <Plus size={18} color={colors.primary} />
        <Text className="text-sm font-medium text-primary">Agregar campo</Text>
      </Pressable>
      <Sheet open={picking !== null} onClose={() => setPicking(null)} title="Elige un campo">
        {fields.length === 0 ? (
          <Text className="py-4 text-muted-foreground">Tu empresa todavía no tiene campos personalizados.</Text>
        ) : (
          fields.map((field) => {
            const taken = used.has(field.key) && attributes[picking ?? -1]?.key !== field.key;
            const blocked = (field.sensible && !canEditSensitive) || taken;
            return (
              <Pressable
                key={field.id}
                accessibilityRole="button"
                accessibilityState={{ disabled: blocked }}
                disabled={blocked}
                onPress={() => {
                  if (picking !== null) update(picking, { key: field.key, label: field.label, sensible: field.sensible });
                  setPicking(null);
                }}
                className="min-h-12 flex-row items-center gap-2 rounded-xl px-2 active:bg-accent"
              >
                <Text className={blocked ? 'flex-1 text-base text-muted-foreground' : 'flex-1 text-base'}>{field.label}</Text>
                {field.sensible ? <Text className="text-xs text-muted-foreground">Sensible</Text> : null}
                {taken ? <Text className="text-xs text-muted-foreground">Ya está</Text> : null}
              </Pressable>
            );
          })
        )}
      </Sheet>
    </View>
  );
}
