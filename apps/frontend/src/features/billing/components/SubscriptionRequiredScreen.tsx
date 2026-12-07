import { CreditCard, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader } from '@/components/ui/card';
import { useAuthStore } from '@/stores/authStore';
import { useSession } from '@/features/auth/hooks/useSession';
import { useLogout } from '@/features/auth/hooks/useLogout';

/**
 * Full-screen block for a non-principal user whose company has no current plan (ADR 0025 §6).
 * No plan, price or validity: those belong to the principal and the API refuses them to everyone else.
 */
export function SubscriptionRequiredScreen(): React.ReactElement {
  const user = useAuthStore((s) => s.user);
  const { refetch, isFetching } = useSession();
  const logout = useLogout();
  const displayName = user?.nombre ?? user?.sub ?? '';

  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-6">
      <Card className="w-full max-w-md animate-in fade-in-0 duration-200 ease-out motion-reduce:animate-none">
        <CardHeader className="items-center text-center">
          <span className="mb-2 flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <CreditCard aria-hidden="true" className="size-6" />
          </span>
          <h1 className="text-xl font-semibold leading-none tracking-tight text-balance">
            Tu empresa no tiene un plan activo
          </h1>
          <CardDescription>Contacta a tu administrador para que active el plan.</CardDescription>
        </CardHeader>
        <CardContent className="text-center">
          {displayName && <p className="text-sm text-muted-foreground">Sesión iniciada como {displayName}</p>}
        </CardContent>
        <CardFooter className="flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Button className="w-full sm:w-auto" onClick={() => void logout()}>
            Cerrar sesión
          </Button>
          <Button
            variant="outline"
            className="w-full sm:w-auto"
            disabled={isFetching}
            onClick={() => void refetch()}
          >
            {isFetching && <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />}
            Comprobar de nuevo
          </Button>
        </CardFooter>
      </Card>
    </main>
  );
}
