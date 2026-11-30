import { TriangleAlert } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { PERIOD_LABEL, formatDate } from '../../billing/lib/format.js';
import { useInvoiceDetail } from '../hooks/useAdminInvoices.js';
import { formatAge } from '../lib/age.js';
import { formatCopExact } from '../lib/money.js';
import type { IAdminInvoiceDetail } from '../types/index.js';
import { CopyField } from './CopyField.js';
import { IssueInvoiceForm } from './IssueInvoiceForm.js';

interface Selection {
  tenantId: string;
  invoiceId: string;
}

interface Props {
  selection: Selection | null;
  onClose: () => void;
}

function Section({ title, children }: { title: string; children: React.ReactNode }): React.ReactElement {
  return (
    <section className="space-y-1">
      <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      <dl className="divide-y divide-border/60">{children}</dl>
    </section>
  );
}

function Amount({ label, value }: { label: string; value: string }): React.ReactElement {
  return <CopyField label={label} value={value} display={formatCopExact(value)} />;
}

function DetailBody({ detail, onClose }: { detail: IAdminInvoiceDetail; onClose: () => void }): React.ReactElement {
  const { buyer, issuer } = detail;
  return (
    <div className="space-y-6">
      {detail.buyerMissing && (
        <Alert variant="warning">
          <TriangleAlert className="size-4" aria-hidden="true" />
          <div>
            <AlertTitle>Sin datos del adquiriente</AlertTitle>
            <AlertDescription>
              Este pago no tiene datos fiscales: confírmalos con la empresa antes de emitir.
            </AlertDescription>
          </div>
        </Alert>
      )}
      {detail.issuerIncomplete && (
        <Alert variant="warning">
          <TriangleAlert className="size-4" aria-hidden="true" />
          <div>
            <AlertTitle>Emisor incompleto</AlertTitle>
            <AlertDescription>
              Falta el NIT del emisor en la configuración. Emite con la cuenta del portal de la DIAN.
            </AlertDescription>
          </div>
        </Alert>
      )}

      {buyer && (
        <Section title="Adquiriente">
          <CopyField label="Razón social" value={buyer.legalName} />
          <CopyField label={`Documento (${buyer.documentType})`} value={buyer.documentNumber} />
          {buyer.checkDigit && <CopyField label="Dígito de verificación" value={buyer.checkDigit} />}
          <CopyField label="Correo de facturación" value={buyer.billingEmail} />
          <CopyField label="Teléfono" value={buyer.phone} />
          <CopyField label="Dirección" value={buyer.address} />
          <CopyField label="Departamento" value={buyer.state} />
          <CopyField label="Ciudad" value={buyer.city} />
          <CopyField label="Responsabilidades" value={buyer.taxResponsibilities.join(', ')} />
        </Section>
      )}

      <Section title="Emisor">
        <CopyField label="Razón social" value={issuer.legalName} />
        {issuer.nit && <CopyField label="NIT" value={issuer.nit} />}
        {issuer.checkDigit && <CopyField label="Dígito de verificación" value={issuer.checkDigit} />}
        {issuer.address && <CopyField label="Dirección" value={issuer.address} />}
        {issuer.city && <CopyField label="Ciudad" value={issuer.city} />}
        {issuer.email && <CopyField label="Correo" value={issuer.email} />}
      </Section>

      <Section title="Concepto y montos">
        <CopyField label="Concepto" value={detail.concept} />
        <Amount label="Base gravable" value={detail.baseAmount} />
        <CopyField label="Tarifa de IVA" value={detail.vatRatePct} display={`${detail.vatRatePct} %`} />
        <Amount label="IVA" value={detail.vatAmount} />
        <Amount label="Total" value={detail.totalAmount} />
      </Section>

      <Section title="Pago">
        <CopyField label="Referencia" value={detail.paymentReference} mono />
        <CopyField label="Fecha del pago" value={detail.paidAt} display={formatDate(detail.paidAt)} />
        <CopyField label="Periodo" value={PERIOD_LABEL[detail.period]} />
      </Section>

      <Separator />

      <section className="space-y-3">
        <div>
          <h3 className="text-sm font-semibold text-foreground">Registrar factura emitida</h3>
          <p className="text-xs text-muted-foreground">
            Una vez registrada no se puede editar. Revisa el número, el CUFE y los archivos.
          </p>
        </div>
        <IssueInvoiceForm tenantId={detail.tenantId} invoiceId={detail.id} onIssued={onClose} />
      </section>
    </div>
  );
}

/** Side panel: data ready to copy into the DIAN portal and the form that registers the result. */
export function InvoiceDetailSheet({ selection, onClose }: Props): React.ReactElement {
  const { data, isPending, isError, refetch } = useInvoiceDetail(
    selection?.tenantId ?? null,
    selection?.invoiceId ?? null,
  );

  return (
    <Sheet open={selection !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader className="mb-6 text-left">
          <SheetTitle>{data ? data.tenantName : 'Factura por emitir'}</SheetTitle>
          <SheetDescription>
            {data
              ? `Pagada el ${formatDate(data.paidAt)} · en espera ${formatAge(data.ageHours).replace('hace ', '')}`
              : 'Datos para copiar al portal de la DIAN.'}
          </SheetDescription>
        </SheetHeader>

        {selection && isPending && (
          <div className="space-y-3" aria-busy="true" aria-label="Cargando la factura">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-40 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
        )}
        {selection && isError && (
          <div className="space-y-3 text-sm">
            <p className="text-destructive">No se pudo cargar la factura.</p>
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Reintentar
            </Button>
          </div>
        )}
        {data && <DetailBody detail={data} onClose={onClose} />}
      </SheetContent>
    </Sheet>
  );
}
