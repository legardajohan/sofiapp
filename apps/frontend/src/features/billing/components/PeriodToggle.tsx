import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { PERIOD_LABEL } from '../lib/format.js';
import type { PeriodoCobro } from '../types/index.js';

interface Props {
  /** Only the periods that at least one plan has for sale. */
  available: PeriodoCobro[];
  value: PeriodoCobro | null;
  onChange: (period: PeriodoCobro) => void;
}

/** Period selector. One value always stays selected: pressing it again does not deselect it. */
export function PeriodToggle({ available, value, onChange }: Props): React.ReactElement {
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      value={value ?? ''}
      onValueChange={(v) => {
        if (v) onChange(v as PeriodoCobro);
      }}
      aria-label="Periodo de cobro"
      className="flex-wrap justify-start"
    >
      {available.map((p) => (
        <ToggleGroupItem
          key={p}
          value={p}
          className="px-4 active:scale-[0.97] data-[state=on]:border-primary data-[state=on]:bg-primary/10 data-[state=on]:text-primary"
        >
          {PERIOD_LABEL[p]}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
