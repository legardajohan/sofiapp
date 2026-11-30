import { useState, useEffect, useMemo } from 'react';
import { PlanPeriodPicker, type PlanPeriodSelection } from '@/components/billing';
import { PERIOD_LABEL } from '../../billing/lib/format.js';
import { adminPlanToCardData } from '../../admin-plans/lib/to-plan-card.js';
import type { IPlan } from '../../admin-plans/types/index.js';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { CreateTenantPayload, UpdateTenantPayload, ITenant } from '../types/index.js';

interface Props {
  tenant?: ITenant;
  /** Active plans offered when creating a company. */
  plans: IPlan[];
  onSuccess: (payload: CreateTenantPayload | UpdateTenantPayload) => void;
  onCancel: () => void;
}

const MB = 1024 * 1024;
/** Mismos valores que `NOTAS_DE_VOZ_DEFAULT` del backend. */
const NOTAS_DE_VOZ_DEFAULT = { maxDuracionSegundos: 300, maxBytes: 16 * MB };

const toSlug = (value: string): string =>
  value
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-]/g, '');

export function TenantForm({ tenant, plans, onSuccess, onCancel }: Props): React.ReactElement {
  const isEdit = Boolean(tenant);
  const [showAdmin, setShowAdmin] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);
  // «Sin plan» (null) is preselected: the company starts in trial unless a plan + period is chosen.
  const [plan, setPlan] = useState<PlanPeriodSelection | null>(null);
  const planCards = useMemo(() => plans.map(adminPlanToCardData), [plans]);

  const [form, setForm] = useState({
    nombre: tenant?.nombre ?? '',
    slug: tenant?.slug ?? '',
    nit: tenant?.nit ?? '',
    contactoEmail: tenant?.contacto.email ?? '',
    contactoTelefono: tenant?.contacto.telefono ?? '',
    vozDuracion: String(tenant?.notasDeVoz?.maxDuracionSegundos ?? NOTAS_DE_VOZ_DEFAULT.maxDuracionSegundos),
    vozMb: String(Math.round((tenant?.notasDeVoz?.maxBytes ?? NOTAS_DE_VOZ_DEFAULT.maxBytes) / MB)),
    adminNombre: '',
    adminEmail: '',
    adminPassword: '',
  });

  const handleNombre = (value: string): void => {
    setForm((prev) => ({
      ...prev,
      nombre: value,
      slug: isEdit ? prev.slug : toSlug(value),
    }));
  };

  useEffect(() => {
    if (tenant) {
      setForm({
        nombre: tenant.nombre,
        slug: tenant.slug,
        nit: tenant.nit ?? '',
        contactoEmail: tenant.contacto.email,
        contactoTelefono: tenant.contacto.telefono,
        vozDuracion: String(tenant.notasDeVoz?.maxDuracionSegundos ?? NOTAS_DE_VOZ_DEFAULT.maxDuracionSegundos),
        vozMb: String(Math.round((tenant.notasDeVoz?.maxBytes ?? NOTAS_DE_VOZ_DEFAULT.maxBytes) / MB)),
        adminNombre: '',
        adminEmail: '',
        adminPassword: '',
      });
    }
  }, [tenant]);

  const handleSubmit = (e: React.FormEvent): void => {
    e.preventDefault();
    setAdminError(null);

    if (!isEdit) {
      // Validar que si showAdmin está activo, todos los campos del admin deben estar llenos
      if (showAdmin) {
        const adminFieldsComplete =
          form.adminNombre.trim() && form.adminEmail.trim() && form.adminPassword.trim();
        if (!adminFieldsComplete) {
          setAdminError('Complete todos los campos del administrador (nombre, email y contraseña)');
          return;
        }
      }

      const payload: CreateTenantPayload = {
        nombre: form.nombre,
        slug: form.slug,
        nit: form.nit || undefined,
        contacto: { email: form.contactoEmail, telefono: form.contactoTelefono },
        plan: plan ?? undefined,
        adminUser: showAdmin
          ? {
              nombre: form.adminNombre,
              email: form.adminEmail,
              password: form.adminPassword,
            }
          : undefined,
      };
      onSuccess(payload);
    } else {
      const payload: UpdateTenantPayload = {
        nombre: form.nombre,
        nit: form.nit || undefined,
        contacto: { email: form.contactoEmail, telefono: form.contactoTelefono },
        notasDeVoz: {
          maxDuracionSegundos: Number(form.vozDuracion),
          maxBytes: Number(form.vozMb) * MB,
        },
      };
      onSuccess(payload);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <Label htmlFor="tenant-nombre">Nombre *</Label>
        <Input
          id="tenant-nombre"
          className="mt-1"
          value={form.nombre}
          onChange={(e) => handleNombre(e.target.value)}
          minLength={2}
          maxLength={100}
          required
        />
      </div>

      <div>
        <Label htmlFor="tenant-slug">
          Slug * {isEdit && <span className="text-xs text-muted-foreground">(no editable)</span>}
        </Label>
        <Input
          id="tenant-slug"
          className="mt-1 disabled:cursor-not-allowed"
          value={form.slug}
          onChange={(e) => !isEdit && setForm((p) => ({ ...p, slug: e.target.value }))}
          readOnly={isEdit}
          disabled={isEdit}
          pattern="^[a-z0-9\-]+$"
          required
        />
      </div>

      <div>
        <Label htmlFor="tenant-nit">NIT</Label>
        <Input
          id="tenant-nit"
          className="mt-1"
          value={form.nit}
          onChange={(e) => setForm((p) => ({ ...p, nit: e.target.value }))}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label htmlFor="tenant-contacto-email">Email contacto *</Label>
          <Input
            id="tenant-contacto-email"
            type="email"
            className="mt-1"
            value={form.contactoEmail}
            onChange={(e) => setForm((p) => ({ ...p, contactoEmail: e.target.value }))}
            required
          />
        </div>
        <div>
          <Label htmlFor="tenant-contacto-telefono">Teléfono *</Label>
          <Input
            id="tenant-contacto-telefono"
            className="mt-1"
            value={form.contactoTelefono}
            onChange={(e) => setForm((p) => ({ ...p, contactoTelefono: e.target.value }))}
            minLength={7}
            required
          />
        </div>
      </div>

      {/* The plan of an existing company changes only through «Activar o renovar» / «Cambiar plan». */}
      {!isEdit && (
        <div className="space-y-2">
          <Label>Plan</Label>
          <PlanPeriodPicker
            plans={planCards}
            value={plan}
            onChange={setPlan}
            label="Plan de la empresa"
            noneOption={{ label: 'Sin plan', description: 'La empresa empieza en prueba, sin vigencia.' }}
          />
          {plan && (
            <p className="text-xs text-muted-foreground">
              Se activa hoy con el periodo {PERIOD_LABEL[plan.period].toLowerCase()}.
            </p>
          )}
        </div>
      )}

      {/* HU-OMNI-07: solo al editar. Una empresa nueva arranca con los valores por defecto y no
          hace falta decidir esto para darla de alta. */}
      {isEdit && (
        <fieldset className="space-y-3 border-t border-border pt-4">
          <legend className="text-sm font-medium">Notas de voz</legend>
          <p className="text-xs text-muted-foreground">
            Límite de las grabaciones que envían los asesores desde la bandeja.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="tenant-voz-duracion">Duración máxima (segundos)</Label>
              <Input
                id="tenant-voz-duracion"
                type="number"
                inputMode="numeric"
                className="mt-1"
                min={5}
                max={900}
                step={1}
                value={form.vozDuracion}
                onChange={(e) => setForm((p) => ({ ...p, vozDuracion: e.target.value }))}
                required
              />
            </div>
            <div>
              <Label htmlFor="tenant-voz-mb">Tamaño máximo (MB)</Label>
              <Input
                id="tenant-voz-mb"
                type="number"
                inputMode="numeric"
                className="mt-1"
                min={1}
                max={16}
                step={1}
                value={form.vozMb}
                onChange={(e) => setForm((p) => ({ ...p, vozMb: e.target.value }))}
                required
              />
            </div>
          </div>
        </fieldset>
      )}

      {!isEdit && (
        <div className="border-t border-border pt-4">
          <Button type="button" variant="link" className="h-auto p-0" onClick={() => setShowAdmin((v) => !v)}>
            {showAdmin ? '▲ Ocultar' : '▼ Agregar'} administrador inicial
          </Button>

          {showAdmin && (
            <div className="mt-3 space-y-3 rounded-md bg-muted p-4">
              {adminError && (
                <div className="rounded-md border border-destructive/30 bg-destructive-subtle p-3">
                  <p className="text-sm text-destructive">{adminError}</p>
                </div>
              )}
              <div>
                <Label htmlFor="tenant-admin-nombre">Nombre *</Label>
                <Input
                  id="tenant-admin-nombre"
                  className="mt-1"
                  value={form.adminNombre}
                  onChange={(e) => setForm((p) => ({ ...p, adminNombre: e.target.value }))}
                  minLength={2}
                  required
                />
              </div>
              <div>
                <Label htmlFor="tenant-admin-email">Email *</Label>
                <Input
                  id="tenant-admin-email"
                  type="email"
                  className="mt-1"
                  value={form.adminEmail}
                  onChange={(e) => setForm((p) => ({ ...p, adminEmail: e.target.value }))}
                  required
                />
              </div>
              <div>
                <Label htmlFor="tenant-admin-password">Contraseña *</Label>
                <Input
                  id="tenant-admin-password"
                  type="password"
                  className="mt-1"
                  value={form.adminPassword}
                  onChange={(e) => setForm((p) => ({ ...p, adminPassword: e.target.value }))}
                  minLength={8}
                  required
                />
              </div>
            </div>
          )}
        </div>
      )}

      <div className="flex justify-end gap-3 pt-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit">{isEdit ? 'Guardar cambios' : 'Crear empresa'}</Button>
      </div>
    </form>
  );
}
