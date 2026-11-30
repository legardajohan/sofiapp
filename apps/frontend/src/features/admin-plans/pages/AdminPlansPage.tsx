import { isAxiosError } from 'axios';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { LayoutGrid, LayoutList, Loader2, Plus, TriangleAlert } from 'lucide-react';
import { useAdminPlansStore, type PlanViewMode } from '../useAdminPlansStore.js';
import {
  getAdminPlans,
  createAdminPlan,
  updateAdminPlan,
  deleteAdminPlan,
} from '../../../api/admin-plans.js';
import { PlanTable } from '../components/PlanTable.js';
import { PlanCards } from '../components/PlanCards.js';
import { PlanForm } from '../components/PlanForm.js';
import { useExchangeRate } from '../hooks/useExchangeRate.js';
import type { CreatePlanPayload, UpdatePlanPayload, IPlan } from '../types/index.js';

/** Backend message (e.g. the 409 for two featured plans), if the error carries one. */
function errorMessageOf(error: unknown): string | null {
  if (!isAxiosError(error)) return null;
  const message = (error.response?.data as { message?: unknown } | undefined)?.message;
  return typeof message === 'string' && message !== '' ? message : null;
}

export function AdminPlansPage(): React.ReactElement {
  const queryClient = useQueryClient();
  const { isModalOpen, planEditing, viewMode, openCreate, openEdit, closeModal, setViewMode } =
    useAdminPlansStore();
  const { rate: copRate } = useExchangeRate();

  const { data, isLoading, isError } = useQuery({
    queryKey: ['admin-plans'],
    queryFn: getAdminPlans,
  });

  const createMutation = useMutation({
    mutationFn: createAdminPlan,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-plans'] });
      closeModal();
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdatePlanPayload }) =>
      updateAdminPlan(id, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-plans'] });
      closeModal();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteAdminPlan,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-plans'] });
    },
  });

  const saveError = createMutation.error ?? updateMutation.error;
  const saveErrorMessage = errorMessageOf(saveError);
  const currentFeaturedName = data?.find((p) => p.featured && p._id !== planEditing?._id)?.nombre;

  const handleFormSuccess = (payload: CreatePlanPayload | UpdatePlanPayload): void => {
    if (planEditing) {
      updateMutation.mutate({ id: planEditing._id, payload: payload as UpdatePlanPayload });
    } else {
      createMutation.mutate(payload as CreatePlanPayload);
    }
  };

  // La confirmación vive en el AlertDialog que envuelve el botón de borrar (PlanTable/PlanCards).
  const handleDelete = (plan: IPlan): void => {
    deleteMutation.mutate(plan._id);
  };

  return (
    <div className="p-6">
      <div className="mb-6 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Planes</h1>
          <p className="mt-1 text-sm text-muted-foreground">Límites de uso y rentabilidad por plan</p>
        </div>
        <div className="flex items-center gap-3">
          <ViewToggle value={viewMode} onChange={setViewMode} />
          <button
            onClick={openCreate}
            className="flex items-center gap-1.5 rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground transition-transform duration-150 ease-out hover:bg-primary-hover active:scale-[0.98]"
          >
            <Plus className="size-4" />
            Nuevo plan
          </button>
        </div>
      </div>

      {isLoading && (
        <p className="flex items-center gap-2 text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Cargando…
        </p>
      )}
      {isError && (
        <p className="flex items-center gap-2 text-destructive">
          <TriangleAlert className="size-4" />
          Error al cargar los planes.
        </p>
      )}

      {data &&
        (viewMode === 'cards' ? (
          <PlanCards plans={data} copRate={copRate} onEdit={openEdit} onDelete={handleDelete} />
        ) : (
          <PlanTable plans={data} copRate={copRate} onEdit={openEdit} onDelete={handleDelete} />
        ))}

      {deleteMutation.isError && (
        <p className="mt-2 flex items-center gap-1.5 text-sm text-destructive">
          <TriangleAlert className="size-4" />
          No se pudo eliminar el plan. Puede estar asignado a una o más empresas.
        </p>
      )}

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 duration-200 animate-in fade-in-0 motion-reduce:animate-none">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg border border-border bg-card p-6 shadow-xl duration-200 animate-in fade-in-0 zoom-in-95 motion-reduce:animate-none">
            <h2 className="mb-4 text-lg font-semibold text-foreground">
              {planEditing ? 'Editar plan' : 'Nuevo plan'}
            </h2>
            <PlanForm
              plan={planEditing ?? undefined}
              onSuccess={handleFormSuccess}
              onCancel={closeModal}
              currentFeaturedName={currentFeaturedName}
            />
            {(createMutation.isError || updateMutation.isError) && (
              <p role="alert" className="mt-2 text-sm text-destructive">
                {saveErrorMessage ?? 'Error al guardar. Verifica los datos e intenta de nuevo.'}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

interface ViewToggleProps {
  value: PlanViewMode;
  onChange: (mode: PlanViewMode) => void;
}

function ViewToggle({ value, onChange }: ViewToggleProps): React.ReactElement {
  const baseBtn =
    'flex items-center justify-center rounded-md p-1.5 transition-colors duration-150 ease-out';
  return (
    <div className="flex items-center gap-0.5 rounded-lg border border-border bg-muted p-0.5">
      <button
        type="button"
        aria-label="Vista de tabla"
        aria-pressed={value === 'table'}
        onClick={() => onChange('table')}
        className={`${baseBtn} ${value === 'table' ? 'bg-card text-primary shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
      >
        <LayoutList className="size-4" />
      </button>
      <button
        type="button"
        aria-label="Vista de tarjetas"
        aria-pressed={value === 'cards'}
        onClick={() => onChange('cards')}
        className={`${baseBtn} ${value === 'cards' ? 'bg-card text-primary shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
      >
        <LayoutGrid className="size-4" />
      </button>
    </div>
  );
}
