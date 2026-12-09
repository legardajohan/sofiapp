import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { isAxiosError } from 'axios';
import { toast } from 'sonner';
import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { Plus, Search, X } from 'lucide-react';
import { useAdminTenantsStore } from '../useAdminTenantsStore.js';
import {
  getAdminTenants,
  createAdminTenant,
  updateAdminTenant,
  deleteAdminTenant,
} from '../../../api/admin-tenants.js';
import { TenantTable } from '../components/TenantTable.js';
import { TenantForm } from '../components/TenantForm.js';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { TenantUsagePanel } from '../components/TenantUsagePanel.js';
import { getAdminPlans } from '../../../api/admin-plans.js';
import type { CreateTenantPayload, UpdateTenantPayload, ITenant } from '../types/index.js';

/** Backend message of a failed request, if the error carries one. */
function backendMessage(error: unknown): string | null {
  if (!isAxiosError(error)) return null;
  const message = (error.response?.data as { message?: unknown } | undefined)?.message;
  return typeof message === 'string' && message !== '' ? message : null;
}

export function AdminTenantsPage(): React.ReactElement {
  const queryClient = useQueryClient();
  const {
    searchTerm,
    currentPage,
    isModalOpen,
    tenantEditing,
    openCreate,
    openEdit,
    closeModal,
    setSearch,
    setPage,
  } = useAdminTenantsStore();

  // Deep link from the revenue panel (HU-SAAS-07): `?search=<slug>&open=<tenantId>`. Read once on
  // mount; the params are cleared after they are applied.
  const [searchParams, setSearchParams] = useSearchParams();
  const [deepLink] = useState(() => ({
    search: searchParams.get('search')?.trim() || null,
    open: searchParams.get('open') || null,
  }));
  const deepLinkDone = useRef(deepLink.search === null && deepLink.open === null);

  // Estado local del texto tecleado; sólo se lanza la búsqueda al enviar (Enter/botón),
  // así el input no se desmonta con cada recarga y no pierde el foco.
  const [searchInput, setSearchInput] = useState(deepLink.search ?? searchTerm);

  const handleSearchSubmit = (e: React.FormEvent): void => {
    e.preventDefault();
    setSearch(searchInput.trim());
  };

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>): void => {
    const value = e.target.value;
    setSearchInput(value);
    // Al vaciar el buscador se restaura el listado completo sin necesidad de Enter.
    if (value.trim() === '' && searchTerm !== '') {
      setSearch('');
    }
  };

  const handleClearSearch = (): void => {
    setSearchInput('');
    setSearch('');
  };

  useEffect(() => {
    if (deepLink.search !== null) setSearch(deepLink.search);
  }, [deepLink.search, setSearch]);

  const { data, isLoading, isError, isPlaceholderData } = useQuery({
    queryKey: ['admin-tenants', searchTerm, currentPage],
    queryFn: () => getAdminTenants({ search: searchTerm || undefined, page: currentPage }),
    placeholderData: keepPreviousData,
  });

  // Once the list for the seeded search has arrived: open the requested tenant (if present), once.
  useEffect(() => {
    if (deepLinkDone.current || !data || isPlaceholderData) return;
    if (deepLink.search !== null && searchTerm !== deepLink.search) return;
    deepLinkDone.current = true;
    const target = deepLink.open ? data.data.find((t) => t._id === deepLink.open) : undefined;
    if (target) openEdit(target);
    setSearchParams({}, { replace: true });
  }, [data, isPlaceholderData, searchTerm, deepLink, openEdit, setSearchParams]);

  const { data: plans } = useQuery({ queryKey: ['admin-plans'], queryFn: getAdminPlans });
  const activePlans = (plans ?? []).filter((p) => p.activo);
  // Mapa completo (incluye inactivos) para mostrar el nombre del plan asignado en la tabla.
  const planNameById = new Map((plans ?? []).map((p) => [p._id, p.nombre]));

  const createMutation = useMutation({
    mutationFn: createAdminTenant,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-tenants'] });
      toast.success('Empresa creada. Su usuario principal ya puede entrar a pagar el plan.');
      closeModal();
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateTenantPayload }) =>
      updateAdminTenant(id, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-tenants'] });
      closeModal();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteAdminTenant,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-tenants'] });
    },
  });

  const handleFormSuccess = (payload: CreateTenantPayload | UpdateTenantPayload): void => {
    if (tenantEditing) {
      updateMutation.mutate({ id: tenantEditing._id, payload: payload as UpdateTenantPayload });
    } else {
      createMutation.mutate(payload as CreateTenantPayload);
    }
  };

  // La confirmación vive en el AlertDialog que envuelve el botón de borrar (TenantTable).
  const handleDelete = (tenant: ITenant): void => {
    deleteMutation.mutate(tenant._id);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Empresas</h1>
          <p className="mt-1 text-sm text-muted-foreground">Gestión de tenants del sistema</p>
        </div>
        <Button onClick={openCreate}>
          <Plus />
          Nueva empresa
        </Button>
      </div>

      <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="text"
            placeholder="Busca por nombre o slug y presiona enter"
            value={searchInput}
            onChange={handleSearchChange}
            className="pl-9"
          />
          {searchInput && (
            <button
              type="button"
              onClick={handleClearSearch}
              aria-label="Limpiar búsqueda"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-sm p-1 text-muted-foreground transition-colors hover:text-foreground"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
        <Button type="submit" variant="outline">
          Buscar
        </Button>
      </form>

      {searchTerm && (
        <p className="text-sm text-muted-foreground">
          Resultados para «{searchTerm}».{' '}
          <button
            type="button"
            onClick={handleClearSearch}
            className="font-medium text-primary hover:underline"
          >
            Ver todas
          </button>
        </p>
      )}

      {isLoading && <p className="text-muted-foreground">Cargando…</p>}
      {isError && <p className="text-destructive">Error al cargar las empresas.</p>}

      {deleteMutation.isError && (
        <p className="text-sm text-destructive">No se pudo eliminar la empresa. Intenta de nuevo.</p>
      )}

      {data && (
        <TenantTable
          tenants={data.data}
          total={data.total}
          page={data.page}
          limit={data.limit}
          planNameById={planNameById}
          onPageChange={setPage}
          onEdit={openEdit}
          onDelete={handleDelete}
        />
      )}

      <Dialog open={isModalOpen} onOpenChange={(open) => !open && closeModal()}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{tenantEditing ? 'Editar empresa' : 'Nueva empresa'}</DialogTitle>
          </DialogHeader>
          <TenantForm
            tenant={tenantEditing ?? undefined}
            onSuccess={handleFormSuccess}
            onCancel={closeModal}
          />
          {(createMutation.isError || updateMutation.isError) && (
            <p role="alert" className="text-sm text-destructive">
              {backendMessage(createMutation.error ?? updateMutation.error) ??
                'Error al guardar. Verifica los datos e intenta de nuevo.'}
            </p>
          )}
          {tenantEditing && (
            <TenantUsagePanel
              tenantId={tenantEditing._id}
              tenantName={tenantEditing.nombre}
              plans={activePlans}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
