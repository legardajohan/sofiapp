import { TEMPLATE_CATEGORY_LABEL, templateSegments } from '@sofiapp/core';
import type { TemplateCategory } from '@sofiapp/shared/inbox';
import { useMemo, type ReactElement } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';

// MOB-20 D2: a template's body drawn the way WhatsApp will show it. Bold and italic lose their
// marks; each `{{n}}` is a tinted «Variable n» until a value fills it.

/** Breathing room inside the tinted placeholder, narrower than a word space. */
const THIN_SPACE = '\u2009';

interface TemplateBodyProps {
  body: string;
  /** Values typed so far, `{{1}}` first; an empty one keeps the placeholder. */
  params?: readonly string[];
  numberOfLines?: number;
  /** On the primary-colored bubble of the send form. */
  onPrimary?: boolean;
  className?: string;
}

export function TemplateBody({ body, params, numberOfLines, onPrimary, className }: TemplateBodyProps): ReactElement {
  const segments = useMemo(() => templateSegments(body), [body]);
  return (
    <Text numberOfLines={numberOfLines} className={className}>
      {segments.map((s, i) => {
        const weight = cn(s.bold && 'font-semibold', s.italic && 'italic');
        if (s.kind === 'text') {
          return weight ? (
            <Text key={i} className={weight}>
              {s.text}
            </Text>
          ) : (
            s.text
          );
        }
        const value = params?.[s.index - 1]?.trim();
        if (value) {
          return (
            <Text key={i} className={weight}>
              {value}
            </Text>
          );
        }
        // Nested text cannot round its corners: a tint with a thin space each side reads as a chip.
        return (
          <Text
            key={i}
            className={cn(
              'text-sm font-medium',
              onPrimary ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-muted text-muted-foreground',
            )}
          >
            {`${THIN_SPACE}Variable ${s.index}${THIN_SPACE}`}
          </Text>
        );
      })}
    </Text>
  );
}

const CATEGORY_STYLE: Readonly<Record<TemplateCategory, { box: string; text: string }>> = {
  MARKETING: { box: 'bg-primary/10', text: 'text-primary' },
  UTILITY: { box: 'bg-success-subtle', text: 'text-success' },
  AUTHENTICATION: { box: 'bg-warning-subtle', text: 'text-warning' },
};

/** Meta's category in plain words, each with its own tint so a promotion stands apart from a notice. */
export function CategoryBadge({ category }: { category: TemplateCategory }): ReactElement {
  const style = CATEGORY_STYLE[category];
  return (
    <View className={cn('rounded-full px-2 py-0.5', style.box)}>
      <Text className={cn('text-xs font-medium', style.text)}>{TEMPLATE_CATEGORY_LABEL[category]}</Text>
    </View>
  );
}

/** A quiet mark for facts that are not a category: the language, Meta's samples. */
export function NeutralBadge({ children }: { children: string }): ReactElement {
  return (
    <View className="rounded-full bg-muted px-2 py-0.5">
      <Text className="text-xs font-medium text-muted-foreground">{children}</Text>
    </View>
  );
}
