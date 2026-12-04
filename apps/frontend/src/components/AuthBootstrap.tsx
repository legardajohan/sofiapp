import { useEffect } from 'react';
import { Outlet } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../stores/authStore.js';
import { fetchMe } from '../features/auth/api.js';
import { AUTH_KEYS } from '../features/auth/hooks/useSession.js';
import { Loading } from './Loading.js';

export function AuthBootstrap(): React.ReactElement {
  const status = useAuthStore((s) => s.status);
  const setUser = useAuthStore((s) => s.setUser);
  const setStatus = useAuthStore((s) => s.setStatus);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (status !== 'idle') return;
    setStatus('loading');
    fetchMe()
      .then((session) => {
        // Seed the session query so mounting useSession() does not ask /auth/me twice.
        queryClient.setQueryData(AUTH_KEYS.me, session);
        setUser({ sub: session.sub, rol: session.rol, rolEmpresa: session.rolEmpresa, nombre: session.nombre, esPrincipal: session.esPrincipal, puedeGestionarAdministradores: session.puedeGestionarAdministradores });
      })
      .catch(() => setStatus('unauthenticated'));
  }, [status, setStatus, setUser, queryClient]);

  if (status === 'idle' || status === 'loading') return <Loading />;
  return <Outlet />;
}
