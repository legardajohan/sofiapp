import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { TenantRenewalTable } from './TenantRenewalTable.js';
import type { RevenueOverview } from '../types/index.js';

interface Props {
  overview: RevenueOverview | undefined;
}

/** "Empresas por atender": expiring soon, expired and without a plan. */
export function TenantRenewalTabs({ overview }: Props): React.ReactElement {
  if (!overview) {
    return (
      <Card aria-busy="true">
        <CardContent className="space-y-3 pt-6">
          <Skeleton className="h-9 w-80" />
          <Skeleton className="h-32 w-full" />
        </CardContent>
      </Card>
    );
  }

  const { expiringSoon, expired, noPlan } = overview;
  const now = new Date(overview.generatedAt);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Empresas por atender</CardTitle>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="expiringSoon">
          <TabsList>
            <TabsTrigger value="expiringSoon">
              Por vencer ({expiringSoon.days} días) · {expiringSoon.total}
            </TabsTrigger>
            <TabsTrigger value="expired">Vencidas · {expired.total}</TabsTrigger>
            <TabsTrigger value="noPlan">Sin plan · {noPlan.total}</TabsTrigger>
          </TabsList>
          <TabsContent value="expiringSoon" className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {expiringSoon.withAutoRenew} de {expiringSoon.total} con cobro automático
            </p>
            <TenantRenewalTable
              list={expiringSoon}
              showExpiry
              now={now}
              emptyMessage="Ninguna empresa vence en los próximos 7 días"
            />
          </TabsContent>
          <TabsContent value="expired">
            <TenantRenewalTable list={expired} showExpiry now={now} emptyMessage="No hay empresas vencidas" />
          </TabsContent>
          <TabsContent value="noPlan">
            <TenantRenewalTable
              list={noPlan}
              showExpiry={false}
              now={now}
              emptyMessage="Todas las empresas tienen plan"
            />
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
