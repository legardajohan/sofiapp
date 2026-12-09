// MOB-04 sample screen: proves the tokens (light/dark from the system), the vendored components and
// the shared packages on a real device. Replaced by the login in MOB-05.
import { formatInteger, formatShortTime, roleLabel } from '@sofiapp/core';
import { isApiError } from '@sofiapp/api-client';
import { SUBSCRIPTION_REQUIRED_CODE } from '@sofiapp/shared/auth';
import { useState, type ReactElement } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { useAppColorScheme } from '@/theme/color-scheme';

const THEME_LABEL = { light: 'claro', dark: 'oscuro' } as const;

/** The token families a screen leans on most; each chip is painted by the token it names. */
const SWATCHES = [
  { name: 'Primario', className: 'bg-primary' },
  { name: 'Éxito', className: 'bg-success' },
  { name: 'Atención', className: 'bg-warning' },
  { name: 'Error', className: 'bg-destructive' },
  { name: 'Apagado', className: 'bg-muted border border-border' },
] as const;

function Row({ label, value }: { label: string; value: string }): ReactElement {
  return (
    <View className="flex-row items-baseline justify-between gap-4">
      <Text className="text-sm text-muted-foreground">{label}</Text>
      <Text className="shrink text-right font-medium">{value}</Text>
    </View>
  );
}

export function ShowcaseScreen({ now = new Date() }: { now?: Date }): ReactElement {
  const scheme = useAppColorScheme();
  const [pressed, setPressed] = useState(0);
  // Wiring check for api-client and shared/auth without any request (no tenantId anywhere).
  const packagesReady = !isApiError(null) && SUBSCRIPTION_REQUIRED_CODE.length > 0;

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top', 'bottom']}>
      <ScrollView contentContainerClassName="gap-8 px-5 py-8">
        <View className="gap-2">
          <Text accessibilityRole="header" className="text-3xl font-bold tracking-tight">
            SofiApp móvil
          </Text>
          <Text className="text-base leading-6 text-muted-foreground">
            Base de la app: colores de la web, componentes y lógica compartida.
          </Text>
        </View>

        <View className="flex-row flex-wrap gap-3" accessibilityLabel="Colores del tema">
          {SWATCHES.map((swatch) => (
            <View key={swatch.name} className="items-center gap-1.5">
              <View className={`h-12 w-12 rounded-lg ${swatch.className}`} />
              <Text className="text-xs text-muted-foreground">{swatch.name}</Text>
            </View>
          ))}
        </View>

        <Card>
          <CardHeader>
            <CardTitle>Comprobación</CardTitle>
            <CardDescription>Datos calculados con @sofiapp/core en este teléfono.</CardDescription>
          </CardHeader>
          <CardContent>
            <Row label="Tema" value={THEME_LABEL[scheme]} />
            <Row label="Rol de ejemplo" value={roleLabel({ rol: 'admin', rolEmpresa: 'asesor' })} />
            <Row label="Número" value={formatInteger(1250)} />
            <Row label="Hora" value={formatShortTime(now.getTime())} />
            <Row label="Paquetes" value={packagesReady ? 'Conectados' : 'Sin conectar'} />
          </CardContent>
        </Card>

        <View className="gap-3">
          <Button onPress={() => setPressed((n) => n + 1)}>
            <Text>Probar botón</Text>
          </Button>
          <Text className="text-center text-sm text-muted-foreground" accessibilityLiveRegion="polite">
            {pressed === 0 ? 'Aún no lo has tocado.' : `Lo tocaste ${formatInteger(pressed)} ${pressed === 1 ? 'vez' : 'veces'}.`}
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
