import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { ETIQUETA_PERIODO } from '../lib/formato.js';
import type { PeriodoCobro } from '../types/index.js';

interface Props {
  /** Solo los periodos que algún plan tiene a la venta. */
  disponibles: PeriodoCobro[];
  valor: PeriodoCobro | null;
  onChange: (periodo: PeriodoCobro) => void;
}

/** Selector de periodo. Un valor siempre queda elegido: volver a pulsarlo no lo deselecciona. */
export function PeriodToggle({ disponibles, valor, onChange }: Props): React.ReactElement {
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      value={valor ?? ''}
      onValueChange={(v) => {
        if (v) onChange(v as PeriodoCobro);
      }}
      aria-label="Periodo de cobro"
      className="flex-wrap justify-start"
    >
      {disponibles.map((p) => (
        <ToggleGroupItem
          key={p}
          value={p}
          className="px-4 active:scale-[0.97] data-[state=on]:border-primary data-[state=on]:bg-primary/10 data-[state=on]:text-primary"
        >
          {ETIQUETA_PERIODO[p]}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
