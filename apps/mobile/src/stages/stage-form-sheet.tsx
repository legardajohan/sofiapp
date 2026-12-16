import { DEFAULT_STAGE_COLOR, STAGE_NAME_MAX, type ManagedStageDTO, type UpdateStageBody } from '@sofiapp/shared/catalog';
import { useState, type ReactElement } from 'react';
import { Pressable, View } from 'react-native';
import { ColorPicker } from '@/catalog/color-picker';
import { Sheet } from '@/components/sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Text } from '@/components/ui/text';

export interface StageFormValues {
  label: string;
  color: string;
  activo: boolean;
  esSalida: boolean;
  esConversion: boolean;
}

/** One switch with its explanation; the whole row toggles it (44 pt and more). */
function SwitchRow({
  label,
  hint,
  value,
  onChange,
  disabled,
  testID,
}: {
  label: string;
  hint: string;
  value: boolean;
  onChange(value: boolean): void;
  disabled?: boolean;
  testID: string;
}): ReactElement {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => onChange(!value)}
      testID={testID}
      className="min-h-12 flex-row items-center gap-3 py-2"
    >
      <View className="flex-1">
        <Text className="text-base">{label}</Text>
        <Text className="text-sm text-muted-foreground">{hint}</Text>
      </View>
      <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden pointerEvents="none">
        <Switch checked={value} onCheckedChange={onChange} disabled={disabled} />
      </View>
    </Pressable>
  );
}

/** What changed, so an edit sends only that (the backend validates each field on its own). */
export function stagePatch(stage: ManagedStageDTO, values: StageFormValues): UpdateStageBody {
  const patch: UpdateStageBody = {};
  const label = values.label.trim();
  if (label !== stage.label) patch.label = label;
  if (values.color.toUpperCase() !== stage.color.toUpperCase()) patch.color = values.color;
  if (values.activo !== stage.activo) patch.activo = values.activo;
  if (values.esSalida !== stage.esSalida) patch.esSalida = values.esSalida;
  if (values.esConversion !== stage.esConversion) patch.esConversion = values.esConversion;
  return patch;
}

/**
 * Create or edit a stage (MOB-15 D4): name, color and, when editing, whether it is active and the
 * two flags the web shows. The entry stage cannot be archived, so its switch is not offered. It
 * closes only when the API confirms; a refusal keeps what was typed.
 */
export function StageFormSheet({
  open,
  stage,
  isEntry,
  pending,
  disabled,
  onClose,
  onSubmit,
}: {
  open: boolean;
  /** `null` creates. */
  stage: ManagedStageDTO | null;
  isEntry: boolean;
  pending: boolean;
  /** Offline. */
  disabled: boolean;
  onClose(): void;
  onSubmit(values: StageFormValues): void;
}): ReactElement {
  // Seeded once per open: the screen remounts the sheet with a new `key`.
  const [values, setValues] = useState<StageFormValues>(() => ({
    label: stage?.label ?? '',
    color: stage?.color ?? DEFAULT_STAGE_COLOR,
    activo: stage?.activo ?? true,
    esSalida: stage?.esSalida ?? false,
    esConversion: stage?.esConversion ?? false,
  }));
  const set = <K extends keyof StageFormValues>(key: K, value: StageFormValues[K]): void =>
    setValues((v) => ({ ...v, [key]: value }));

  const name = values.label.trim();
  const unchanged = stage !== null && Object.keys(stagePatch(stage, values)).length === 0;
  const canSave = name.length > 0 && !unchanged && !pending && !disabled;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={stage ? 'Editar etapa' : 'Nueva etapa'}
      description={stage ? undefined : 'Aparecerá al final del embudo; luego puedes moverla.'}
      footer={
        <Button testID="stage-form-save" disabled={!canSave} onPress={() => onSubmit({ ...values, label: name })}>
          <Text>{pending ? 'Guardando…' : stage ? 'Guardar cambios' : 'Crear etapa'}</Text>
        </Button>
      }
    >
      <View className="gap-5 pb-2">
        <View className="gap-1.5">
          <Text nativeID="stage-name-label" className="text-sm font-medium">
            Nombre
          </Text>
          <Input
            testID="stage-form-name"
            accessibilityLabelledBy="stage-name-label"
            accessibilityLabel="Nombre"
            value={values.label}
            onChangeText={(text) => set('label', text)}
            placeholder="Ej.: Visita agendada"
            maxLength={STAGE_NAME_MAX}
            autoFocus={stage === null}
            editable={!disabled}
            returnKeyType="done"
          />
        </View>
        <ColorPicker value={values.color} onChange={(hex) => set('color', hex)} previewLabel={values.label} disabled={disabled} />
        {stage ? (
          <View>
            {isEntry ? null : (
              <SwitchRow
                testID="stage-form-active"
                label="Activa"
                hint="Archivada, sale del embudo y de los selectores; sus leads la conservan."
                value={values.activo}
                onChange={(v) => set('activo', v)}
                disabled={disabled}
              />
            )}
            <SwitchRow
              testID="stage-form-exit"
              label="Etapa de salida"
              hint="Marca el final del proceso, como «Pagado» o «Perdido»."
              value={values.esSalida}
              onChange={(v) => set('esSalida', v)}
              disabled={disabled}
            />
            <SwitchRow
              testID="stage-form-conversion"
              label="Cuenta como venta"
              hint="Los leads que llegan aquí suman a las conversiones de las campañas."
              value={values.esConversion}
              onChange={(v) => set('esConversion', v)}
              disabled={disabled}
            />
          </View>
        ) : null}
      </View>
    </Sheet>
  );
}
