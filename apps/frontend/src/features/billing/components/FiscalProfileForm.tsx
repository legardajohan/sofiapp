import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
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

const DEFAULT_RESPONSIBILITIES: TaxResponsibility[] = ['R-99-PN'];
const ADVANCED = 'advanced';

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
    taxResponsibilities: p.taxResponsibilities.length > 0 ? [...p.taxResponsibilities] : [...DEFAULT_RESPONSIBILITIES],
  };
}

interface Props {
  state: IFiscalProfileState;
  saving: boolean;
  onSave: (profile: FiscalProfileForm) => void;
  submitLabel?: string;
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

/**
 * Fiscal data of the payment (DIAN invoice). Arrives prefilled; the NIT check digit is computed
 * from the number (shown, never typed) and the tax responsibilities live in «Opciones avanzadas».
 */
export function FiscalProfileForm({
  state,
  saving,
  onSave,
  submitLabel = 'Guardar datos',
}: Props): React.ReactElement {
  const [form, setForm] = useState<FiscalProfileForm>(() => toForm(state.profile));
  const [touched, setTouched] = useState<ReadonlySet<string>>(new Set());
  const [attempted, setAttempted] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState('');

  const errors = validateProfile(form);
  const visibleError = (field: keyof FiscalProfileForm): string | undefined =>
    attempted || touched.has(field) ? errors[field] : undefined;
  const touch = (field: string): void => setTouched((t) => new Set(t).add(field));
  const change = <K extends keyof FiscalProfileForm>(field: K, value: FiscalProfileForm[K]): void =>
    setForm((f) => ({ ...f, [field]: value }));

  const isNit = form.documentType === 'NIT';
  const checkDigit = isNit ? calculateNitCheckDigit(form.documentNumber.trim()) : null;

  const handleSubmit = (ev: React.FormEvent): void => {
    ev.preventDefault();
    setAttempted(true);
    if (Object.keys(errors).length > 0) {
      if (errors.taxResponsibilities) setAdvancedOpen(ADVANCED);
      return;
    }
    onSave({
      ...form,
      documentNumber: form.documentNumber.trim(),
      legalName: form.legalName.trim(),
      billingEmail: form.billingEmail.trim(),
      phone: form.phone.trim(),
      address: form.address.trim(),
      state: form.state.trim(),
      city: form.city.trim(),
      checkDigit,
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
            onValueChange={(v) => setForm((f) => ({ ...f, documentType: v as FiscalDocumentType }))}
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
          className="sm:col-span-4"
        >
          <Input
            id="fiscal-number"
            inputMode={form.documentType === 'CE' || form.documentType === 'PP' ? 'text' : 'numeric'}
            autoComplete="off"
            value={form.documentNumber}
            onChange={(e) => change('documentNumber', e.target.value)}
            onBlur={() => touch('documentNumber')}
            aria-invalid={!!visibleError('documentNumber')}
            aria-describedby={
              visibleError('documentNumber') ? 'fiscal-number-error' : isNit ? 'fiscal-check-digit' : undefined
            }
          />
          {isNit && (
            <p id="fiscal-check-digit" className="mt-1 text-xs text-muted-foreground" aria-live="polite">
              {checkDigit !== null ? (
                <>
                  DV <span className="font-semibold tabular-nums text-foreground">{checkDigit}</span>
                </>
              ) : (
                'Escribe el NIT sin puntos ni DV'
              )}
            </p>
          )}
        </Field>
      </div>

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

      <Accordion type="single" collapsible value={advancedOpen} onValueChange={setAdvancedOpen}>
        <AccordionItem value={ADVANCED} className="border-b-0">
          <AccordionTrigger className="py-2 text-sm font-medium">Opciones avanzadas</AccordionTrigger>
          <AccordionContent>
            <fieldset className="space-y-2">
              <legend className="mb-1.5 text-sm font-medium leading-none text-foreground">
                Responsabilidad fiscal (RUT)
              </legend>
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
          </AccordionContent>
        </AccordionItem>
      </Accordion>

      <Button type="submit" disabled={saving} className="active:scale-[0.98]">
        {saving && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
        {saving ? 'Guardando…' : submitLabel}
      </Button>
    </form>
  );
}
