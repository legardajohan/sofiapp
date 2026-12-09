import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { PERIOD_LABEL } from '../../billing/lib/format.js';
import {
  RENEWAL_ISSUE_HINT,
  RENEWAL_ISSUE_LABEL,
  TENANT_STATUS_LABEL,
  formatBogotaDate,
  formatDaysFrom,
  tenantDeepLink,
} from '../lib/revenue-format.js';
import type { RevenueList, TenantRenewalRow } from '../types/index.js';

interface Props {
  list: RevenueList;
  /** `noPlan` rows have no expiry, so the column is hidden. */
  showExpiry: boolean;
  emptyMessage: string;
  now: Date;
}

function statusVariant(status: TenantRenewalRow['tenantStatus']): 'success' | 'secondary' | 'destructive' {
  if (status === 'activo') return 'success';
  return status === 'suspendido' ? 'destructive' : 'secondary';
}

function AutoRenewCell({ row }: { row: TenantRenewalRow }): React.ReactElement {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Badge variant={row.autoRenew ? 'success' : 'outline'}>{row.autoRenew ? 'Encendido' : 'Apagado'}</Badge>
      {row.renewalIssue && (
        <TooltipProvider delayDuration={150}>
          <Tooltip>
            <TooltipTrigger asChild>
              <Badge variant="destructive" tabIndex={0}>
                {RENEWAL_ISSUE_LABEL[row.renewalIssue]}
              </Badge>
            </TooltipTrigger>
            <TooltipContent>{RENEWAL_ISSUE_HINT[row.renewalIssue]}</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      )}
    </div>
  );
}

/** One table shared by the three tabs (expiring soon, expired, no plan). */
export function TenantRenewalTable({ list, showExpiry, emptyMessage, now }: Props): React.ReactElement {
  if (list.items.length === 0) {
    return <p className="py-10 text-center text-sm text-muted-foreground">{emptyMessage}</p>;
  }
  return (
    <div className="space-y-3">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Empresa</TableHead>
            <TableHead>Estado</TableHead>
            <TableHead>Plan y periodo</TableHead>
            {showExpiry && <TableHead>Vence</TableHead>}
            <TableHead>Cobro automático</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {list.items.map((row) => (
            <TableRow key={row.tenantId}>
              <TableCell>
                <Link
                  to={tenantDeepLink(row.slug, row.tenantId)}
                  className="rounded-sm font-medium text-foreground underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {row.name}
                </Link>
                <div className="text-xs text-muted-foreground">{row.slug}</div>
              </TableCell>
              <TableCell>
                <Badge variant={statusVariant(row.tenantStatus)}>{TENANT_STATUS_LABEL[row.tenantStatus]}</Badge>
              </TableCell>
              <TableCell>
                {row.plan ? (
                  <>
                    {row.plan.name}
                    {row.period && <span className="text-muted-foreground"> · {PERIOD_LABEL[row.period]}</span>}
                  </>
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </TableCell>
              {showExpiry && (
                <TableCell>
                  {row.validUntil ? (
                    <>
                      <div>{formatBogotaDate(row.validUntil)}</div>
                      <div className="text-xs text-muted-foreground">{formatDaysFrom(row.validUntil, now)}</div>
                    </>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
              )}
              <TableCell>
                <AutoRenewCell row={row} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {list.total > list.items.length && (
        <p className="text-xs text-muted-foreground">
          Mostrando {list.items.length} de {list.total}
        </p>
      )}
    </div>
  );
}
