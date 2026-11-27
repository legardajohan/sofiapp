import { useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { calcularDvNit } from '../lib/nit-dv.js';
import { validarPerfil } from '../lib/validar-perfil.js';
import type {
  IPerfilFiscal,
  IPerfilFiscalEstado,
  PerfilFiscalForm,
  ResponsabilidadFiscal,
  TipoDocumentoFiscal,
} from '../types/index.js';

const TIPOS: { valor: TipoDocumentoFiscal; etiqueta: string }[] = [
  { valor: 'NIT', etiqueta: 'NIT' },
  { valor: 'CC', etiqueta: 'Cédula de ciudadanía' },
  { valor: 'CE', etiqueta: 'Cédula de extranjería' },
  { valor: 'PP', etiqueta: 'Pasaporte' },
];

const RESPONSABILIDADES: { valor: ResponsabilidadFiscal; etiqueta: string }[] = [
  { valor: 'R-99-PN', etiqueta: 'No aplica / otros (R-99-PN)' },
  { valor: 'O-13', etiqueta: 'Gran contribuyente (O-13)' },
  { valor: 'O-15', etiqueta: 'Autorretenedor (O-15)' },
  { valor: 'O-23', etiqueta: 'Agente de retención de IVA (O-23)' },
  { valor: 'O-47', etiqueta: 'Régimen simple de tributación (O-47)' },
];

function desdePerfil(p: IPerfilFiscal): PerfilFiscalForm {
  return {
    tipoDocumento: p.tipoDocumento,
    numeroDocumento: p.numeroDocumento,
    dv: p.dv,
    razonSocial: p.razonSocial,
    correoFacturacion: p.correoFacturacion,
    telefono: p.telefono,
    direccion: p.direccion,
    departamento: p.departamento,
    municipio: p.municipio,
    responsabilidadesFiscales: [...p.responsabilidadesFiscales],
  };
}

interface Props {
  estado: IPerfilFiscalEstado;
  guardando: boolean;
  onGuardar: (perfil: PerfilFiscalForm) => void;
}

function Campo({
  id,
  etiqueta,
  error,
  children,
  className,
}: {
  id: string;
  etiqueta: string;
  error: string | undefined;
  children: React.ReactNode;
  className?: string;
}): React.ReactElement {
  return (
    <div className={className}>
      <Label htmlFor={id} className="mb-1.5 block">
        {etiqueta}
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

/** Datos fiscales del pago (factura DIAN). Llega precargado y el DV se valida mientras se escribe. */
export function FiscalProfileForm({ estado, guardando, onGuardar }: Props): React.ReactElement {
  const [form, setForm] = useState<PerfilFiscalForm>(() => desdePerfil(estado.perfil));
  const [tocados, setTocados] = useState<ReadonlySet<string>>(new Set());
  const [intentado, setIntentado] = useState(false);

  const errores = validarPerfil(form);
  const mostrar = (campo: keyof PerfilFiscalForm): string | undefined =>
    intentado || tocados.has(campo) ? errores[campo] : undefined;
  const tocar = (campo: string): void => setTocados((t) => new Set(t).add(campo));
  const cambiar = <K extends keyof PerfilFiscalForm>(campo: K, valor: PerfilFiscalForm[K]): void =>
    setForm((f) => ({ ...f, [campo]: valor }));

  const esNit = form.tipoDocumento === 'NIT';
  const dvSugerido = esNit ? calcularDvNit(form.numeroDocumento.trim()) : null;

  const alEnviar = (ev: React.FormEvent): void => {
    ev.preventDefault();
    setIntentado(true);
    if (Object.keys(errores).length > 0) return;
    onGuardar({
      ...form,
      numeroDocumento: form.numeroDocumento.trim(),
      razonSocial: form.razonSocial.trim(),
      correoFacturacion: form.correoFacturacion.trim(),
      telefono: form.telefono.trim(),
      direccion: form.direccion.trim(),
      departamento: form.departamento.trim(),
      municipio: form.municipio.trim(),
      dv: esNit ? form.dv : null,
    });
  };

  const alternarResponsabilidad = (r: ResponsabilidadFiscal, on: boolean): void =>
    cambiar(
      'responsabilidadesFiscales',
      on ? [...form.responsabilidadesFiscales, r] : form.responsabilidadesFiscales.filter((x) => x !== r),
    );

  return (
    <form onSubmit={alEnviar} noValidate className="space-y-4" aria-label="Datos de facturación">
      <div className="grid gap-4 sm:grid-cols-6">
        <Campo id="fiscal-tipo" etiqueta="Tipo de documento" error={undefined} className="sm:col-span-2">
          <Select
            value={form.tipoDocumento}
            onValueChange={(v) => {
              const tipo = v as TipoDocumentoFiscal;
              setForm((f) => ({ ...f, tipoDocumento: tipo, dv: tipo === 'NIT' ? f.dv : null }));
            }}
          >
            <SelectTrigger id="fiscal-tipo">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TIPOS.map((t) => (
                <SelectItem key={t.valor} value={t.valor}>
                  {t.etiqueta}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Campo>

        <Campo
          id="fiscal-numero"
          etiqueta={esNit ? 'NIT (sin DV)' : 'Número de documento'}
          error={mostrar('numeroDocumento')}
          className={esNit ? 'sm:col-span-3' : 'sm:col-span-4'}
        >
          <Input
            id="fiscal-numero"
            inputMode={form.tipoDocumento === 'CE' || form.tipoDocumento === 'PP' ? 'text' : 'numeric'}
            autoComplete="off"
            value={form.numeroDocumento}
            onChange={(e) => cambiar('numeroDocumento', e.target.value)}
            onBlur={() => tocar('numeroDocumento')}
            aria-invalid={!!mostrar('numeroDocumento')}
            aria-describedby={mostrar('numeroDocumento') ? 'fiscal-numero-error' : undefined}
          />
        </Campo>

        {esNit && (
          <Campo id="fiscal-dv" etiqueta="DV" error={mostrar('dv')} className="sm:col-span-1">
            <Input
              id="fiscal-dv"
              inputMode="numeric"
              maxLength={1}
              autoComplete="off"
              value={form.dv ?? ''}
              onChange={(e) => cambiar('dv', e.target.value.replace(/\D/g, '') || null)}
              onBlur={() => tocar('dv')}
              aria-invalid={!!mostrar('dv')}
              aria-describedby={mostrar('dv') ? 'fiscal-dv-error' : undefined}
            />
          </Campo>
        )}
      </div>

      {esNit && dvSugerido && !form.dv && (
        <p className="-mt-2 text-xs text-muted-foreground">
          El dígito de verificación de este NIT es{' '}
          <button
            type="button"
            className="font-medium text-primary underline underline-offset-2"
            onClick={() => cambiar('dv', dvSugerido)}
          >
            {dvSugerido}
          </button>
          . Pulsa el número para usarlo.
        </p>
      )}

      <Campo id="fiscal-razon" etiqueta="Razón social o nombre completo" error={mostrar('razonSocial')}>
        <Input
          id="fiscal-razon"
          autoComplete="organization"
          value={form.razonSocial}
          onChange={(e) => cambiar('razonSocial', e.target.value)}
          onBlur={() => tocar('razonSocial')}
          aria-invalid={!!mostrar('razonSocial')}
        />
      </Campo>

      <div className="grid gap-4 sm:grid-cols-2">
        <Campo id="fiscal-correo" etiqueta="Correo de facturación" error={mostrar('correoFacturacion')}>
          <Input
            id="fiscal-correo"
            type="email"
            autoComplete="email"
            value={form.correoFacturacion}
            onChange={(e) => cambiar('correoFacturacion', e.target.value)}
            onBlur={() => tocar('correoFacturacion')}
            aria-invalid={!!mostrar('correoFacturacion')}
          />
        </Campo>
        <Campo id="fiscal-telefono" etiqueta="Teléfono" error={mostrar('telefono')}>
          <Input
            id="fiscal-telefono"
            type="tel"
            autoComplete="tel"
            value={form.telefono}
            onChange={(e) => cambiar('telefono', e.target.value)}
            onBlur={() => tocar('telefono')}
            aria-invalid={!!mostrar('telefono')}
          />
        </Campo>
      </div>

      <Campo id="fiscal-direccion" etiqueta="Dirección" error={mostrar('direccion')}>
        <Input
          id="fiscal-direccion"
          autoComplete="street-address"
          value={form.direccion}
          onChange={(e) => cambiar('direccion', e.target.value)}
          onBlur={() => tocar('direccion')}
          aria-invalid={!!mostrar('direccion')}
        />
      </Campo>

      <div className="grid gap-4 sm:grid-cols-2">
        <Campo id="fiscal-departamento" etiqueta="Departamento" error={mostrar('departamento')}>
          <Input
            id="fiscal-departamento"
            autoComplete="address-level1"
            value={form.departamento}
            onChange={(e) => cambiar('departamento', e.target.value)}
            onBlur={() => tocar('departamento')}
            aria-invalid={!!mostrar('departamento')}
          />
        </Campo>
        <Campo id="fiscal-municipio" etiqueta="Municipio" error={mostrar('municipio')}>
          <Input
            id="fiscal-municipio"
            autoComplete="address-level2"
            value={form.municipio}
            onChange={(e) => cambiar('municipio', e.target.value)}
            onBlur={() => tocar('municipio')}
            aria-invalid={!!mostrar('municipio')}
          />
        </Campo>
      </div>

      <fieldset className="space-y-2">
        <legend className="mb-1.5 text-sm font-medium leading-none text-foreground">Responsabilidad fiscal (RUT)</legend>
        {RESPONSABILIDADES.map((r) => (
          <div key={r.valor} className="flex items-center gap-2">
            <Checkbox
              id={`resp-${r.valor}`}
              checked={form.responsabilidadesFiscales.includes(r.valor)}
              onCheckedChange={(v) => alternarResponsabilidad(r.valor, v === true)}
            />
            <Label htmlFor={`resp-${r.valor}`} className="text-sm font-normal">
              {r.etiqueta}
            </Label>
          </div>
        ))}
        {mostrar('responsabilidadesFiscales') && (
          <p className="text-xs text-destructive">{errores.responsabilidadesFiscales}</p>
        )}
      </fieldset>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant={estado.completo ? 'outline' : 'default'} disabled={guardando} className="active:scale-[0.98]">
          {guardando && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          {guardando ? 'Guardando…' : 'Guardar datos'}
        </Button>
        {estado.completo && !guardando && (
          <span className="inline-flex items-center gap-1 text-sm text-success">
            <Check className="size-4" aria-hidden="true" />
            Datos guardados
          </span>
        )}
      </div>
    </form>
  );
}
