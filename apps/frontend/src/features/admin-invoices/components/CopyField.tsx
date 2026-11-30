import { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';

interface Props {
  label: string;
  /** Raw value that goes to the clipboard (e.g. `83949.58`, never the formatted `$ 83.950`). */
  value: string;
  /** What the person reads when it differs from the copied value. */
  display?: string;
  mono?: boolean;
}

const FEEDBACK_MS = 1_500;

/** One value of the DIAN portal form with its copy button. */
export function CopyField({ label, value, display, mono = false }: Props): React.ReactElement {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      toast.error('No se pudo copiar. Selecciona el texto y cópialo a mano.');
      return;
    }
    toast.success('Copiado');
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), FEEDBACK_MS);
  }

  return (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <div className="min-w-0">
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd className={`break-words text-sm text-foreground ${mono ? 'font-mono text-xs' : ''}`}>
          {display ?? value}
        </dd>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-8 shrink-0 transition-transform duration-150 ease-out active:scale-[0.97]"
        aria-label={`Copiar ${label}`}
        onClick={() => void copy()}
      >
        {copied ? (
          <Check className="size-4 text-success" aria-hidden="true" />
        ) : (
          <Copy className="size-4" aria-hidden="true" />
        )}
      </Button>
    </div>
  );
}
