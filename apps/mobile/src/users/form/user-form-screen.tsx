import { isApiError } from '@sofiapp/api-client';
import { canGrantAdminPermission, COMPANY_ROLE_LABEL, creatableRoles } from '@sofiapp/core';
import type { CompanyRole } from '@sofiapp/shared/auth';
import type { CreateUserBody, ManagedUserDTO, UpdateUserBody } from '@sofiapp/shared/users';
import { useNavigation, usePreventRemove, useRouter } from 'expo-router';
import { useEffect, useState, type ReactElement, type ReactNode } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StateMessage } from '@/components/list-states';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { RadioGroup, RadioGroupOption } from '@/components/ui/radio-group';
import { Switch } from '@/components/ui/switch';
import { Text } from '@/components/ui/text';
import { showActionError } from '@/inbox/actions/use-action-feedback';
import { useThemeColors } from '@/theme/use-theme-colors';
import { usePeople, usersHooks, useViewer } from '../hooks';
import { MIN_PASSWORD } from '../password-sheet';

const NO_COORDINATOR = 'none';
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Field = 'nombre' | 'email' | 'password' | 'rolEmpresa';
type FieldErrors = Partial<Record<Field, string>>;

interface FormValues {
  nombre: string;
  email: string;
  password: string;
  rolEmpresa: CompanyRole | null;
  coordinatorId: string;
  managesAdmins: boolean;
}

/** The web form's rules, so both apps refuse the same thing before asking the API. */
function validate(values: FormValues, creating: boolean): FieldErrors {
  const errors: FieldErrors = {};
  if (values.nombre.trim().length < 2) errors.nombre = 'Escribe el nombre completo.';
  if (!EMAIL.test(values.email.trim())) errors.email = 'Escribe un correo válido.';
  if (creating && values.password.length < MIN_PASSWORD) errors.password = `Usa al menos ${MIN_PASSWORD} caracteres.`;
  if (creating && !values.rolEmpresa) errors.rolEmpresa = 'Elige qué puede hacer esta persona.';
  return errors;
}

/** The API's 400 lists `{ path, message }`: each message goes under its field. */
function serverFieldErrors(error: unknown): FieldErrors | null {
  if (!isApiError(error) || error.status !== 400) return null;
  const issues = (error.data as { errors?: { path?: unknown; message?: unknown }[] } | null)?.errors;
  if (!Array.isArray(issues)) return null;
  const out: FieldErrors = {};
  for (const issue of issues) {
    const field = typeof issue.path === 'string' ? issue.path.replace(/^body\./, '') : '';
    if ((field === 'nombre' || field === 'email' || field === 'password' || field === 'rolEmpresa') && typeof issue.message === 'string') {
      out[field] = issue.message;
    }
  }
  return Object.keys(out).length > 0 ? out : null;
}

function FormField({ label, error, children }: { label: string; error?: string; children: ReactNode }): ReactElement {
  return (
    <View className="gap-1.5">
      <Text className="text-sm font-medium">{label}</Text>
      {children}
      {error ? (
        <Text accessibilityLiveRegion="polite" className="text-sm text-destructive">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * Create someone, or edit their data (MOB-18 D8). The role of an existing person changes in its own
 * sheet, where a coordinator's team is resolved. Seeded once; leaving with changes asks first; it
 * goes back only once the API confirms.
 */
function UserForm({ user }: { user: ManagedUserDTO | null }): ReactElement {
  const router = useRouter();
  const navigation = useNavigation();
  const viewer = useViewer();
  const roles = creatableRoles(viewer.user);
  const { coordinators } = usePeople(user?.id);
  const create = usersHooks.useCreate();
  const update = usersHooks.useUpdate();
  const pending = create.isPending || update.isPending;
  const creating = user === null;

  const [seed] = useState<FormValues>(() => ({
    nombre: user?.nombre ?? '',
    email: user?.email ?? '',
    password: '',
    rolEmpresa: user?.rolEmpresa ?? (roles.length === 1 ? (roles[0] ?? null) : null),
    // A coordinator creates advisors for their own team.
    coordinatorId: user?.coordinadorId ?? (viewer.isCoordinator && viewer.user ? viewer.user.sub : NO_COORDINATOR),
    managesAdmins: user?.puedeGestionarAdministradores ?? false,
  }));
  const [values, setValues] = useState<FormValues>(seed);
  const [tried, setTried] = useState(false);
  const [serverErrors, setServerErrors] = useState<FieldErrors>({});
  const set = (patch: Partial<FormValues>): void => {
    setValues((v) => ({ ...v, ...patch }));
    setServerErrors({});
  };

  const errors = { ...(tried ? validate(values, creating) : {}), ...serverErrors };
  const asksCoordinator = creating && values.rolEmpresa === 'asesor' && !viewer.isCoordinator;
  const asksAdminPermission = canGrantAdminPermission(viewer.user) && values.rolEmpresa === 'administrador' && !user?.esPrincipal;
  const dirty = JSON.stringify(values) !== JSON.stringify(seed);

  const [saved, setSaved] = useState(false);
  usePreventRemove(dirty && !saved, ({ data }) => {
    Alert.alert('¿Descartar los cambios?', 'Lo que escribiste no se ha guardado.', [
      { text: 'Seguir editando', style: 'cancel' },
      { text: 'Descartar', style: 'destructive', onPress: () => navigation.dispatch(data.action) },
    ]);
  });
  useEffect(() => {
    if (saved) router.back();
  }, [saved, router]);

  const onError = (title: string) => (error: Error) => {
    const fields = serverFieldErrors(error);
    if (fields) setServerErrors(fields);
    else showActionError(title, error);
  };

  function submit(): void {
    setTried(true);
    if (pending || Object.keys(validate(values, creating)).length > 0) return;
    const coordinadorId = values.coordinatorId === NO_COORDINATOR ? null : values.coordinatorId;
    if (creating) {
      if (!values.rolEmpresa) return;
      const body: CreateUserBody = {
        nombre: values.nombre.trim(),
        email: values.email.trim(),
        password: values.password,
        rolEmpresa: values.rolEmpresa,
        ...(values.rolEmpresa === 'asesor' && coordinadorId ? { coordinadorId } : {}),
        ...(asksAdminPermission && values.managesAdmins ? { puedeGestionarAdministradores: true } : {}),
      };
      create.mutate(body, { onSuccess: () => setSaved(true), onError: onError('No se pudo crear el usuario') });
      return;
    }
    const body: UpdateUserBody = {
      ...(values.nombre.trim() !== user.nombre ? { nombre: values.nombre.trim() } : {}),
      ...(values.email.trim().toLowerCase() !== user.email ? { email: values.email.trim() } : {}),
      ...(asksAdminPermission && values.managesAdmins !== user.puedeGestionarAdministradores
        ? { puedeGestionarAdministradores: values.managesAdmins }
        : {}),
    };
    if (Object.keys(body).length === 0) {
      setSaved(true);
      return;
    }
    update.mutate({ id: user.id, body }, { onSuccess: () => setSaved(true), onError: onError('No se pudieron guardar los cambios') });
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView contentContainerClassName="gap-5 px-4 pb-8 pt-4" keyboardShouldPersistTaps="handled">
        <FormField label="Nombre" error={errors.nombre}>
          <Input
            testID="user-form-name"
            accessibilityLabel="Nombre"
            value={values.nombre}
            onChangeText={(nombre) => set({ nombre })}
            placeholder="Nombre y apellido"
            autoCapitalize="words"
            textContentType="name"
            maxLength={100}
            editable={!pending}
            invalid={errors.nombre !== undefined}
          />
        </FormField>
        <FormField label="Correo" error={errors.email}>
          <Input
            testID="user-form-email"
            accessibilityLabel="Correo"
            value={values.email}
            onChangeText={(email) => set({ email })}
            placeholder="nombre@empresa.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            textContentType="emailAddress"
            maxLength={254}
            editable={!pending}
            invalid={errors.email !== undefined}
          />
        </FormField>
        {creating ? (
          <FormField label="Contraseña inicial" error={errors.password}>
            <Input
              testID="user-form-password"
              accessibilityLabel="Contraseña inicial"
              value={values.password}
              onChangeText={(password) => set({ password })}
              placeholder={`Al menos ${MIN_PASSWORD} caracteres`}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="newPassword"
              maxLength={128}
              editable={!pending}
              invalid={errors.password !== undefined}
            />
          </FormField>
        ) : null}
        {creating && roles.length > 1 ? (
          <FormField label="Rol" error={errors.rolEmpresa}>
            <RadioGroup
              value={values.rolEmpresa ?? ''}
              onValueChange={(r) => set({ rolEmpresa: r as CompanyRole })}
              accessibilityLabel="Rol"
            >
              {roles.map((r) => (
                <RadioGroupOption key={r} value={r} label={COMPANY_ROLE_LABEL[r]} testID={`user-form-role-${r}`} disabled={pending} />
              ))}
            </RadioGroup>
          </FormField>
        ) : null}
        {asksCoordinator ? (
          <FormField label="Coordinador">
            <RadioGroup
              value={values.coordinatorId}
              onValueChange={(coordinatorId) => set({ coordinatorId })}
              accessibilityLabel="Coordinador"
            >
              <RadioGroupOption value={NO_COORDINATOR} label="Sin coordinador" disabled={pending} />
              {coordinators.map((c) => (
                <RadioGroupOption key={c.id} value={c.id} label={c.nombre} disabled={pending} />
              ))}
            </RadioGroup>
          </FormField>
        ) : null}
        {asksAdminPermission ? (
          <Pressable
            accessibilityRole="switch"
            accessibilityLabel="Puede gestionar administradores"
            accessibilityState={{ checked: values.managesAdmins, disabled: pending }}
            disabled={pending}
            onPress={() => set({ managesAdmins: !values.managesAdmins })}
            className="min-h-12 flex-row items-center gap-3"
          >
            <View className="flex-1">
              <Text className="text-sm font-medium">Puede gestionar administradores</Text>
              <Text className="text-sm text-muted-foreground">Crea, edita y desactiva a otros administradores.</Text>
            </View>
            <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
              <Switch checked={values.managesAdmins} onCheckedChange={() => undefined} />
            </View>
          </Pressable>
        ) : null}
      </ScrollView>
      <View className="border-t border-border px-4 py-3">
        <Button testID="user-form-save" disabled={pending} onPress={submit}>
          <Text>{pending ? 'Guardando…' : creating ? 'Crear usuario' : 'Guardar cambios'}</Text>
        </Button>
      </View>
    </KeyboardAvoidingView>
  );
}

/** `/users/new` and `/users/[id]/edit`. */
export function UserFormScreen({ userId }: { userId?: string }): ReactElement {
  const colors = useThemeColors();
  const query = usersHooks.useUser(userId ?? '', userId !== undefined);

  let body: ReactElement;
  if (userId === undefined) {
    body = <UserForm user={null} />;
  } else if (query.data) {
    body = <UserForm user={query.data} />;
  } else if (query.isPending) {
    body = (
      <View className="flex-1 items-center justify-center">
        <ActivityIndicator color={colors.mutedForeground} accessibilityLabel="Cargando los datos del usuario" />
      </View>
    );
  } else {
    body = (
      <StateMessage
        title="No se pudieron cargar los datos"
        description="Revisa tu conexión e inténtalo de nuevo."
        action={{ label: 'Reintentar', onPress: () => void query.refetch() }}
      />
    );
  }

  return (
    <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: colors.background }}>
      {body}
    </SafeAreaView>
  );
}
