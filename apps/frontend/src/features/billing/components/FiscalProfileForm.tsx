import { useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { calculateNitCheckDigit } from '../lib/nit-check-digit.js';
import { validateProfile } from '../lib/validate-profile.js';
import type {
  FiscalDocumentType,
  FiscalProfileForm,
  IFiscalProfile,
  IFiscalProfileState,
  TaxResponsibility,
} from '../types/index.js';

const DOCUMENT_TYPES: { value: FiscalDocumentType; label: string }[] = [
  { value: 'NIT', label: 'NIT' },
  { value: 'CC', label: 'Cédula de ciudadanía' },
  { value: 'CE', label: 'Cédula de extranjería' },
  { value: 'PP', label: 'Pasaporte' },
];

const TAX_RESPONSIBILITIES: { value: TaxResponsibility; label: string }[] = [
  { value: 'R-99-PN', label: 'No aplica / otros (R-99-PN)' },
  { value: 'O-13', label: 'Gran contribuyente (O-13)' },
  { value: 'O-15', label: 'Autorretenedor (O-15)' },
  { value: 'O-23', label: 'Agente de retención de IVA (O-23)' },
  { value: 'O-47', label: 'Régimen simple de tributación (O-47)' },
];

function toForm(p: IFiscalProfile): FiscalProfileForm {
  return {
    documentType: p.documentType,
    documentNumber: p.documentNumber,
    checkDigit: p.checkDigit,
    legalName: p.legalName,
    billingEmail: p.billingEmail,
    phone: p.phone,
    address: p.address,
    state: p.state,
    city: p.city,
    taxResponsibilities: [...p.taxResponsibilities],
  };
}

interface Props {
  state: IFiscalProfileState;
  saving: boolean;
  onSave: (profile: FiscalProfileForm) => void;
}

function Field({
  id,
  label,
  error,
  children,
  className,
}: {
  id: string;
  label: string;
  error: string | undefined;
  children: React.ReactNode;
  className?: string;
}): React.ReactElement {
  return (
    <div className={className}>
      <Label htmlFor={id} className="mb-1.5 block">
        {label}
      </Label>
      {children}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

/** Fiscal data of the payment (DIAN invoice). Arrives prefilled and the check digit is validated as you type. */
export function FiscalProfileForm({ state, saving, onSave }: Props): React.ReactElement {
  const [form, setForm] = useState<FiscalProfileForm>(() => toForm(state.profile));
  const [touched, setTouched] = useState<ReadonlySet<string>>(new Set());
  const [attempted, setAttempted] = useState(false);

  const errors = validateProfile(form);
  const visibleError = (field: keyof FiscalProfileForm): string | undefined =>
    attempted || touched.has(field) ? errors[field] : undefined;
  const touch = (field: string): void => setTouched((t) => new Set(t).add(field));
  const change = <K extends keyof FiscalProfileForm>(field: K, value: FiscalProfileForm[K]): void =>
    setForm((f) => ({ ...f, [field]: value }));

  const isNit = form.documentType === 'NIT';
  const suggestedDigit = isNit ? calculateNitCheckDigit(form.documentNumber.trim()) : null;

  const handleSubmit = (ev: React.FormEvent): void => {
    ev.preventDefault();
    setAttempted(true);
    if (Object.keys(errors).length > 0) return;
    onSave({
      ...form,
      documentNumber: form.documentNumber.trim(),
      legalName: form.legalName.trim(),
      billingEmail: form.billingEmail.trim(),
      phone: form.phone.trim(),
      address: form.address.trim(),
      state: form.state.trim(),
      city: form.city.trim(),
      checkDigit: isNit ? form.checkDigit : null,
    });
  };

  const toggleResponsibility = (r: TaxResponsibility, on: boolean): void =>
    change(
      'taxResponsibilities',
      on ? [...form.taxResponsibilities, r] : form.taxResponsibilities.filter((x) => x !== r),
    );

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4" aria-label="Datos de facturación">
      <div className="grid gap-4 sm:grid-cols-6">
        <Field id="fiscal-type" label="Tipo de documento" error={undefined} className="sm:col-span-2">
          <Select
            value={form.documentType}
            onValueChange={(v) => {
              const type = v as FiscalDocumentType;
              setForm((f) => ({ ...f, documentType: type, checkDigit: type === 'NIT' ? f.checkDigit : null }));
            }}
          >
            <SelectTrigger id="fiscal-type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DOCUMENT_TYPES.map((t) => (
                <SelectItem key={t.value} value={t.value}>
                  {t.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field
          id="fiscal-number"
          label={isNit ? 'NIT (sin DV)' : 'Número de documento'}
          error={visibleError('documentNumber')}
          className={isNit ? 'sm:col-span-3' : 'sm:col-span-4'}
        >
          <Input
            id="fiscal-number"
            inputMode={form.documentType === 'CE' || form.documentType === 'PP' ? 'text' : 'numeric'}
            autoComplete="off"
            value={form.documentNumber}
            onChange={(e) => change('documentNumber', e.target.value)}
            onBlur={() => touch('documentNumber')}
            aria-invalid={!!visibleError('documentNumber')}
            aria-describedby={visibleError('documentNumber') ? 'fiscal-number-error' : undefined}
          />
        </Field>

        {isNit && (
          <Field id="fiscal-check-digit" label="DV" error={visibleError('checkDigit')} className="sm:col-span-1">
            <Input
              id="fiscal-check-digit"
              inputMode="numeric"
              maxLength={1}
              autoComplete="off"
              value={form.checkDigit ?? ''}
              onChange={(e) => change('checkDigit', e.target.value.replace(/\D/g, '') || null)}
              onBlur={() => touch('checkDigit')}
              aria-invalid={!!visibleError('checkDigit')}
              aria-describedby={visibleError('checkDigit') ? 'fiscal-check-digit-error' : undefined}
            />
          </Field>
        )}
      </div>

      {isNit && suggestedDigit && !form.checkDigit && (
        <p className="-mt-2 text-xs text-muted-foreground">
          El dígito de verificación de este NIT es{' '}
          <button
            type="button"
            className="font-medium text-primary underline underline-offset-2"
            onClick={() => change('checkDigit', suggestedDigit)}
          >
            {suggestedDigit}
          </button>
          . Pulsa el número para usarlo.
        </p>
      )}

      <Field id="fiscal-legal-name" label="Razón social o nombre completo" error={visibleError('legalName')}>
        <Input
          id="fiscal-legal-name"
          autoComplete="organization"
          value={form.legalName}
          onChange={(e) => change('legalName', e.target.value)}
          onBlur={() => touch('legalName')}
          aria-invalid={!!visibleError('legalName')}
        />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="fiscal-email" label="Correo de facturación" error={visibleError('billingEmail')}>
          <Input
            id="fiscal-email"
            type="email"
            autoComplete="email"
            value={form.billingEmail}
            onChange={(e) => change('billingEmail', e.target.value)}
            onBlur={() => touch('billingEmail')}
            aria-invalid={!!visibleError('billingEmail')}
          />
        </Field>
        <Field id="fiscal-phone" label="Teléfono" error={visibleError('phone')}>
          <Input
            id="fiscal-phone"
            type="tel"
            autoComplete="tel"
            value={form.phone}
            onChange={(e) => change('phone', e.target.value)}
            onBlur={() => touch('phone')}
            aria-invalid={!!visibleError('phone')}
          />
        </Field>
      </div>

      <Field id="fiscal-address" label="Dirección" error={visibleError('address')}>
        <Input
          id="fiscal-address"
          autoComplete="street-address"
          value={form.address}
          onChange={(e) => change('address', e.target.value)}
          onBlur={() => touch('address')}
          aria-invalid={!!visibleError('address')}
        />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="fiscal-state" label="Departamento" error={visibleError('state')}>
          <Input
            id="fiscal-state"
            autoComplete="address-level1"
            value={form.state}
            onChange={(e) => change('state', e.target.value)}
            onBlur={() => touch('state')}
            aria-invalid={!!visibleError('state')}
          />
        </Field>
        <Field id="fiscal-city" label="Municipio" error={visibleError('city')}>
          <Input
            id="fiscal-city"
            autoComplete="address-level2"
            value={form.city}
            onChange={(e) => change('city', e.target.value)}
            onBlur={() => touch('city')}
            aria-invalid={!!visibleError('city')}
          />
        </Field>
      </div>

      <fieldset className="space-y-2">
        <legend className="mb-1.5 text-sm font-medium leading-none text-foreground">Responsabilidad fiscal (RUT)</legend>
        {TAX_RESPONSIBILITIES.map((r) => (
          <div key={r.value} className="flex items-center gap-2">
            <Checkbox
              id={`responsibility-${r.value}`}
              checked={form.taxResponsibilities.includes(r.value)}
              onCheckedChange={(v) => toggleResponsibility(r.value, v === true)}
            />
            <Label htmlFor={`responsibility-${r.value}`} className="text-sm font-normal">
              {r.label}
            </Label>
          </div>
        ))}
        {visibleError('taxResponsibilities') && (
          <p className="text-xs text-destructive">{errors.taxResponsibilities}</p>
        )}
      </fieldset>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant={state.complete ? 'outline' : 'default'} disabled={saving} className="active:scale-[0.98]">
          {saving && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          {saving ? 'Guardando…' : 'Guardar datos'}
        </Button>
        {state.complete && !saving && (
          <span className="inline-flex items-center gap-1 text-sm text-success">
            <Check className="size-4" aria-hidden="true" />
            Datos guardados
          </span>
        )}
      </div>
    </form>
  );
}
