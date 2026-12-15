import type { AiTrafficLightDTO } from '@sofiapp/shared/inbox';
import { formatShortTime } from '@sofiapp/core';
import { ChevronDown, Gauge } from 'lucide-react-native';
import { useEffect, useState, type ReactElement } from 'react';
import { Pressable, View, type TextLayoutEvent } from 'react-native';
import Animated, {
  Easing,
  LinearTransition,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useThemeColors } from '@/theme/use-theme-colors';
import { showActionError } from '../actions/use-action-feedback';
import { actionsHooks } from '../hooks';
import { TagChip } from '../tag-chip';

/** A small state change answering a tap: under 200 ms, strong ease-out (MOB-20 D1). */
const TOGGLE_MS = 200;
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
/** The expanded reason never grows past this: the thread stays the main thing on screen. */
const MAX_EXPANDED_LINES = 6;

/**
 * The purchase intent Sofi detected, under the thread header (HU-IA-05, MOB-11 D7). Same rules as
 * the web's `IntentStrip`: ambient, one line, and **nothing** without a classification or when its
 * tag was deleted — an empty state here would be a row of noise in every new conversation. The
 * confidence is not painted as a percentage: it does not tell the advisor what to do differently.
 *
 * MOB-20 D1: when the reason does not fit in one line, tapping the strip shows it whole, under the
 * row, and tapping again folds it. It stays in the normal flow above the thread: the inverted list
 * keeps its newest messages anchored at the bottom, so expanding only trims the top of the view.
 */
export function IntentStrip({
  conversationId,
  trafficLight,
}: {
  conversationId: string;
  trafficLight: AiTrafficLightDTO | null;
}): ReactElement | null {
  if (!trafficLight?.tag) return null;
  // A new conversation starts folded.
  return <Strip key={conversationId} conversationId={conversationId} trafficLight={trafficLight} tag={trafficLight.tag} />;
}

type StripTag = NonNullable<AiTrafficLightDTO['tag']>;

function Strip({
  conversationId,
  trafficLight,
  tag,
}: {
  conversationId: string;
  trafficLight: AiTrafficLightDTO;
  tag: StripTag;
}): ReactElement {
  const colors = useThemeColors();
  const apply = actionsHooks.useApplyTrafficLight();
  const reduceMotion = useReducedMotion();
  const [expanded, setExpanded] = useState(false);
  // Whether the reason needs more than one line; measured on an invisible copy without a line cap.
  const [overflows, setOverflows] = useState(false);
  const rotation = useSharedValue(0);
  const { motivo, pendiente, at } = trafficLight;
  const expandable = overflows || expanded;

  useEffect(() => {
    const target = expanded ? 180 : 0;
    rotation.value = reduceMotion ? target : withTiming(target, { duration: TOGGLE_MS, easing: EASE_OUT });
  }, [expanded, reduceMotion, rotation]);

  const chevronStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${rotation.value}deg` }] }));

  function measure(event: TextLayoutEvent): void {
    setOverflows(event.nativeEvent.lines.length > 1);
  }

  const time = (
    <Text className="text-xs text-muted-foreground" style={{ fontVariant: ['tabular-nums'] }}>
      {formatShortTime(at)}
    </Text>
  );

  return (
    <Animated.View
      layout={reduceMotion ? undefined : LinearTransition.duration(TOGGLE_MS).easing(EASE_OUT)}
      className="border-b border-border bg-muted/40"
    >
      <View className="min-h-11 flex-row items-center gap-2 pr-4">
        <Pressable
          disabled={!expandable}
          onPress={() => setExpanded((v) => !v)}
          accessibilityRole={expandable ? 'button' : undefined}
          accessibilityState={expandable ? { expanded } : undefined}
          accessibilityHint={expandable ? (expanded ? 'Toca para plegar el motivo' : 'Toca para ver el motivo completo') : undefined}
          accessibilityLabel={`Intención de compra detectada por Sofi: ${tag.nombre}. ${motivo}`}
          testID="intent-strip"
          className="min-h-11 flex-1 flex-row items-center gap-2 py-1.5 pl-4 active:bg-muted"
        >
          <Gauge size={14} color={colors.primary} />
          <TagChip tag={tag} />
          <View className="flex-1 justify-center">
            {/* Invisible, uncapped copy of the reason at the same width: tells whether it overflows. */}
            <Text
              testID="intent-measure"
              onTextLayout={measure}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              className="absolute inset-x-0 top-0 text-xs opacity-0"
            >
              {motivo}
            </Text>
            {expanded ? null : (
              <Text numberOfLines={1} className="text-xs text-secondary-foreground">
                {motivo}
              </Text>
            )}
          </View>
          {pendiente ? null : time}
          {expandable ? (
            <Animated.View style={chevronStyle}>
              <ChevronDown size={16} color={colors.mutedForeground} />
            </Animated.View>
          ) : null}
        </Pressable>
        {pendiente ? (
          <Button
            variant="outline"
            className="min-h-9 px-3"
            disabled={apply.isPending}
            // Names the target tag: "Aplicar" alone does not say what will happen.
            accessibilityLabel={`Aplicar la etiqueta ${tag.nombre}`}
            hitSlop={4}
            onPress={() =>
              // The 409s here are actionable ("the tag no longer exists", "already applied"): the
              // server's message is shown as it comes.
              apply.mutate(conversationId, { onError: (error) => showActionError('No se pudo aplicar el semáforo', error) })
            }
          >
            <Text className="text-sm">{apply.isPending ? 'Aplicando…' : 'Aplicar'}</Text>
          </Button>
        ) : null}
      </View>
      {expanded ? (
        // The full reason, at the strip's whole width. The button above already reads it aloud.
        <Pressable
          onPress={() => setExpanded(false)}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          testID="intent-full"
          className="px-4 pb-2.5"
        >
          <Text numberOfLines={MAX_EXPANDED_LINES} className="text-sm leading-5 text-secondary-foreground">
            {motivo}
          </Text>
        </Pressable>
      ) : null}
    </Animated.View>
  );
}
