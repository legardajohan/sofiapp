import { CATALOG_COLOR_PRESETS } from '@sofiapp/core';
import { TAG_NAME_MAX, type TagDTO } from '@sofiapp/shared/catalog';
import { useState, type ReactElement } from 'react';
import { View } from 'react-native';
import { ColorPicker } from '@/catalog/color-picker';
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
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';

/** What each traffic-light tag means (the web's help text). */
export const TRAFFIC_LIGHT_HELP: Record<string, string> = {
  verde: 'La conversación progresa',
  naranja: 'Estancada o con una objeción pendiente',
  rojo: 'Bloqueada, a punto de perderse',
  azul: 'Consulta general, sin intención comercial aún',
};

export interface TagFormValues {
  nombre: string;
  color: string;
}

/**
 * Create or edit a tag (MOB-15 D4): name and one of the shared colors. A traffic-light tag keeps its
 * meaning when renamed, and the sheet says so. A tag whose color is not one of the 8 (made on the web
 * with a free hex) keeps it until another one is chosen.
 */
export function TagFormSheet({
  tag,
  pending,
  disabled,
  onClose,
  onSubmit,
}: {
  /** `null` creates. */
  tag: TagDTO | null;
  pending: boolean;
  disabled: boolean;
  onClose(): void;
  onSubmit(values: TagFormValues): void;
}): ReactElement {
  const [nombre, setNombre] = useState(tag?.nombre ?? '');
  const [color, setColor] = useState(tag?.color ?? CATALOG_COLOR_PRESETS[0]!.hex);
  const name = nombre.trim();
  const unchanged = tag !== null && name === tag.nombre && color.toUpperCase() === tag.color.toUpperCase();
  const canSave = name.length > 0 && !unchanged && !pending && !disabled;

  return (
    <Sheet
      open
      onClose={onClose}
      title={tag ? 'Editar etiqueta' : 'Nueva etiqueta'}
      description={
        tag?.semaforo
          ? 'Es de semaforización: puedes cambiar su nombre y su color, pero conserva su significado en el CRM.'
          : 'Clasifica las conversaciones de la bandeja y sirve para filtrarlas.'
      }
      footer={
        <Button testID="tag-form-save" disabled={!canSave} onPress={() => onSubmit({ nombre: name, color })}>
          <Text>{pending ? 'Guardando…' : tag ? 'Guardar cambios' : 'Crear etiqueta'}</Text>
        </Button>
      }
    >
      <View className="gap-5 pb-2">
        <View className="gap-1.5">
          <Text className="text-sm font-medium">Nombre</Text>
          <Input
            testID="tag-form-name"
            accessibilityLabel="Nombre"
            value={nombre}
            onChangeText={setNombre}
            placeholder="Ej.: Interesado"
            maxLength={TAG_NAME_MAX}
            autoFocus={tag === null}
            editable={!disabled}
            returnKeyType="done"
          />
        </View>
        <ColorPicker value={color} onChange={setColor} previewLabel={nombre} disabled={disabled} />
      </View>
    </Sheet>
  );
}

/**
 * Deleting a tag: always confirmed in red, because it leaves every contact that has it. A
 * traffic-light tag also warns that reports and the automatic classification stop using it.
 */
export function DeleteTagDialog({
  tag,
  pending,
  onClose,
  onConfirm,
}: {
  tag: TagDTO;
  pending: boolean;
  onClose(): void;
  onConfirm(): void;
}): ReactElement {
  return (
    <AlertDialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{`¿Eliminar «${tag.nombre}»?`}</AlertDialogTitle>
          <AlertDialogDescription>
            {tag.semaforo
              ? 'Es de semaforización. Los informes y la clasificación automática dejarán de usarla, y se quitará de las conversaciones que la tengan. Podrás volver a crearla, pero como una etiqueta normal.'
              : 'Se quitará de los contactos que la tengan. No se puede deshacer.'}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogAction testID="tag-delete-confirm" variant="destructive" disabled={pending} onPress={onConfirm}>
            <Text>{pending ? 'Eliminando…' : 'Eliminar etiqueta'}</Text>
          </AlertDialogAction>
          <AlertDialogCancel>
            <Text>Cancelar</Text>
          </AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
