import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { motivo } from '@/features/leads/lib/errors';
import { useIssueInvoice } from '../hooks/useAdminInvoices.js';
import {
  CUFE_LENGTH,
  formatFileSize,
  normalizeCufe,
  normalizeNumber,
  validateCufe,
  validateFile,
  validateNumber,
  type InvoiceFileField,
} from '../lib/invoice-form.js';

interface Props {
  tenantId: string;
  invoiceId: string;
  onIssued: () => void;
}

const FILE_ACCEPT: Record<InvoiceFileField, string> = {
  pdf: '.pdf,application/pdf',
  xml: '.xml,application/xml,text/xml',
};

function FieldError({ id, message }: { id: string; message: string | null }): React.ReactElement | null {
  return message ? (
    <p id={id} className="text-xs text-destructive">
      {message}
    </p>
  ) : null;
}

/** Registers the invoice the superadmin already issued in the DIAN portal. */
export function IssueInvoiceForm({ tenantId, invoiceId, onIssued }: Props): React.ReactElement {
  const [number, setNumber] = useState('');
  const [cufe, setCufe] = useState('');
  const [files, setFiles] = useState<Record<InvoiceFileField, File | null>>({ pdf: null, xml: null });
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const mutation = useIssueInvoice(tenantId, invoiceId);

  const errors = {
    number: validateNumber(number),
    cufe: validateCufe(cufe),
    pdf: validateFile('pdf', files.pdf),
    xml: validateFile('xml', files.xml),
  };
  const valid = !errors.number && !errors.cufe && !errors.pdf && !errors.xml;
  const shown = (key: keyof typeof errors): string | null => (touched[key] ? errors[key] : null);
  const touch = (key: string): void => setTouched((t) => ({ ...t, [key]: true }));

  function submit(e: React.FormEvent): void {
    e.preventDefault();
    if (!valid || !files.pdf || !files.xml || mutation.isPending) return;
    setServerError(null);
    mutation.mutate(
      { number: normalizeNumber(number), cufe: normalizeCufe(cufe), pdf: files.pdf, xml: files.xml },
      {
        onSuccess: () => {
          toast.success('Factura registrada');
          onIssued();
        },
        onError: (err) => setServerError(motivo(err, 'No se pudo registrar la factura. Inténtalo de nuevo.')),
      },
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div className="space-y-1.5">
        <Label htmlFor="invoice-number">Número de factura</Label>
        <Input
          id="invoice-number"
          value={number}
          autoComplete="off"
          placeholder="Ej. SETP990000123"
          aria-invalid={!!shown('number')}
          aria-describedby="invoice-number-error"
          onChange={(e) => setNumber(e.target.value.toUpperCase())}
          onBlur={() => touch('number')}
        />
        <FieldError id="invoice-number-error" message={shown('number')} />
      </div>

      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between">
          <Label htmlFor="invoice-cufe">CUFE</Label>
          <span className="text-xs tabular-nums text-muted-foreground">
            {normalizeCufe(cufe).length}/{CUFE_LENGTH}
          </span>
        </div>
        <Input
          id="invoice-cufe"
          value={cufe}
          autoComplete="off"
          spellCheck={false}
          className="font-mono text-xs"
          aria-invalid={!!shown('cufe')}
          aria-describedby="invoice-cufe-error"
          onChange={(e) => setCufe(e.target.value)}
          onBlur={() => touch('cufe')}
        />
        <FieldError id="invoice-cufe-error" message={shown('cufe')} />
      </div>

      {(['pdf', 'xml'] as const).map((field) => (
        <div key={field} className="space-y-1.5">
          <Label htmlFor={`invoice-${field}`}>Archivo {field.toUpperCase()}</Label>
          <Input
            id={`invoice-${field}`}
            type="file"
            accept={FILE_ACCEPT[field]}
            aria-invalid={!!shown(field)}
            aria-describedby={`invoice-${field}-error`}
            onChange={(e) => {
              setFiles((f) => ({ ...f, [field]: e.target.files?.[0] ?? null }));
              touch(field);
            }}
          />
          {files[field] && !errors[field] && (
            <p className="text-xs text-muted-foreground">
              {files[field]?.name} · {formatFileSize(files[field]?.size ?? 0)}
            </p>
          )}
          <FieldError id={`invoice-${field}-error`} message={shown(field)} />
        </div>
      ))}

      {serverError && (
        <p role="alert" className="text-sm text-destructive">
          {serverError}
        </p>
      )}

      <Button
        type="submit"
        className="w-full transition-transform duration-150 ease-out active:scale-[0.97]"
        disabled={!valid || mutation.isPending}
      >
        {mutation.isPending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
        Registrar factura
      </Button>
    </form>
  );
}
