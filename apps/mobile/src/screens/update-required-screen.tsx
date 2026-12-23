import * as Application from 'expo-application';
import Constants from 'expo-constants';
import type { ReactElement } from 'react';
import { Linking, Platform, View } from 'react-native';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { Screen } from '@/components/screen';

/**
 * Store page of this app (MOB-05 D5). Android uses the package of the installed variant; iOS needs
 * the App Store id (`extra.iosAppStoreId`, set in MOB-09). Null when unknown: no button then.
 */
export function storeUrl(): string | null {
  if (Platform.OS === 'android') {
    return Application.applicationId ? `market://details?id=${Application.applicationId}` : null;
  }
  const extra = Constants.expoConfig?.extra as { iosAppStoreId?: string | null } | undefined;
  return extra?.iosAppStoreId ? `itms-apps://apps.apple.com/app/id${extra.iosAppStoreId}` : null;
}

export function UpdateRequiredScreen(): ReactElement {
  const url = storeUrl();
  return (
    <Screen className="justify-between py-10">
      <View className="flex-1 justify-center gap-3">
        <Text accessibilityRole="header" className="text-2xl font-semibold">
          Actualiza la app
        </Text>
        <Text className="text-lg text-muted-foreground">
          Hay una versión nueva de SofiApp. Actualízala para seguir trabajando.
        </Text>
      </View>
      {url ? (
        <Button size="lg" onPress={() => void Linking.openURL(url)}>
          <Text>Ir a la tienda</Text>
        </Button>
      ) : null}
    </Screen>
  );
}
