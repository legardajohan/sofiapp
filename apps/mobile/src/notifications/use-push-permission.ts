import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { getPushPermission, type PushPermission } from './push-permission';
import { enablePush } from './push-registration';

/** The permission as Ajustes shows it; re-read on return from the system settings. */
export function usePushPermission(): {
  permission: PushPermission | null;
  enabling: boolean;
  enable(): Promise<void>;
} {
  const [permission, setPermission] = useState<PushPermission | null>(null);
  const [enabling, setEnabling] = useState(false);

  useEffect(() => {
    let alive = true;
    const read = (): void => {
      void getPushPermission().then((value) => {
        if (alive) setPermission(value);
      });
    };
    read();
    const subscription = AppState.addEventListener('change', (status) => {
      if (status === 'active') read();
    });
    return () => {
      alive = false;
      subscription.remove();
    };
  }, []);

  const enable = useCallback(async (): Promise<void> => {
    setEnabling(true);
    try {
      setPermission(await enablePush());
    } finally {
      setEnabling(false);
    }
  }, []);

  return { permission, enabling, enable };
}
