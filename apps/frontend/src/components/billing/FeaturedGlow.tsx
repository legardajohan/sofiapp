import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

interface FeaturedGlowProps {
  active: boolean;
  /** Defaults to "Recomendado". */
  label?: string;
  className?: string;
  children: React.ReactNode;
}

/**
 * Wraps a card with the rotating conic-gradient border (`.featured-glow`, index.css) and a label.
 * The container is the same when inactive, so the layout does not jump when the flag flips.
 * The label is real text (screen readers read it); the border itself is decorative.
 */
export function FeaturedGlow({
  active,
  label = 'Recomendado',
  className,
  children,
}: FeaturedGlowProps): React.ReactElement {
  return (
    <div
      className={cn('relative min-w-0 rounded-2xl', active && 'featured-glow', className)}
      data-featured={active ? 'true' : undefined}
    >
      {active && (
        <Badge className="absolute -top-3 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap shadow-sm">
          {label}
        </Badge>
      )}
      {children}
    </div>
  );
}
