import { useEffect, type ReactElement } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { ClipPath, Defs, FeGaussianBlur, Filter, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useAppColorScheme } from '@/theme/color-scheme';
import { LOCKUP_ART, type LockupPath } from './lockup-art.generated';

// Mobile port of the web's SofiAppLogin (SofiAppLogin.css + rainbow-fill.css): the same lockup and
// the same layers. Light: the SVG's own colors with its purple drop shadow. Dark: the silhouette is
// filled with the moving rainbow and a blurred copy of it glows behind, over a plain base (the icon's
// gradient and a white wordmark) that keeps the lockup visible where the rainbow cannot be drawn. A specular sheen sweeps
// across both themes. With reduced motion, nothing moves.
// The colors below are part of the brand art (like the SVG's own), not UI tokens.

const W = LOCKUP_ART.width;
const H = LOCKUP_ART.height;

/** rainbow-fill.css hues; the last one closes the loop. */
const RAINBOW = ['#ff1f5a', '#b81fff', '#5a3bff', '#0a9bff', '#16c46a', '#ffc21a', '#ff7a1a', '#ff1f5a'];
const RAINBOW_PERIOD = 2 * W; // `background-size: 200%`: one loop of hues spans twice the logo.
const RAINBOW_MS = 8000;

/** The web's effects were tuned for a 240 px lockup: their pixel sizes, in viewBox units. */
const PX = W / 240;
/** Room around the backdrop so the shadow and the glow are not cut at the edges. */
const PAD = 60 * PX;

const SHEEN_WIDTH = 0.07 * W;
const SHEEN_START = 15 * SHEEN_WIDTH; // translateX(1500%): just off the right edge.
const SHEEN_END = -2.5 * SHEEN_WIDTH; // translateX(-250%): past the left edge.
const EASE_OUT = Easing.bezier(0.22, 1, 0.36, 1);

const AnimatedRect = Animated.createAnimatedComponent(Rect);

interface BrandLockupProps {
  /** Width in points; the height follows the lockup's aspect ratio. */
  width: number;
}

/** The SofiApp lockup (icon + wordmark), announced as one image. */
export function BrandLockup({ width }: BrandLockupProps): ReactElement {
  const dark = useAppColorScheme() === 'dark';
  const reduceMotion = useReducedMotion();
  const rainbowX = useSharedValue(0);
  const sheenX = useSharedValue(SHEEN_START);

  useEffect(() => {
    if (reduceMotion) return undefined;
    // sofiaLogin-sweep (5 s): resting off-canvas until 58 %, the pass until 76 %, then back.
    sheenX.value = withRepeat(
      withSequence(
        withDelay(2900, withTiming(SHEEN_END, { duration: 900, easing: EASE_OUT })),
        withTiming(SHEEN_START, { duration: 0 }),
        withTiming(SHEEN_START, { duration: 1200 }),
      ),
      -1,
    );
    if (dark) {
      rainbowX.value = withRepeat(withTiming(-RAINBOW_PERIOD, { duration: RAINBOW_MS, easing: Easing.linear }), -1);
    }
    return () => {
      cancelAnimation(sheenX);
      cancelAnimation(rainbowX);
      rainbowX.value = 0;
      sheenX.value = SHEEN_START;
    };
  }, [dark, reduceMotion, rainbowX, sheenX]);

  const scale = width / W;
  const height = H * scale;

  return (
    <View accessible accessibilityRole="image" accessibilityLabel="SofiApp" style={{ width, height }}>
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: -PAD * scale,
          top: -PAD * scale,
          width: (W + 2 * PAD) * scale,
          height: (H + 2 * PAD) * scale,
          opacity: dark ? 0.75 : 1,
        }}
      >
        {dark ? <Aura rainbowX={rainbowX} /> : <DropShadow />}
      </View>

      <Svg width={width} height={height} viewBox={`0 0 ${W} ${H}`}>
        <Defs>
          <SilhouetteClip />
          <RainbowGradient />
          <LinearGradient id="lockup-sheen" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#ffffff" stopOpacity={0} />
            <Stop offset="0.5" stopColor="#ffffff" stopOpacity={0.62} />
            <Stop offset="1" stopColor="#ffffff" stopOpacity={0} />
          </LinearGradient>
          {LOCKUP_ART.gradients.map((g) => (
            <LinearGradient key={g.id} id={g.id} x1={g.x1} y1={g.y1} x2={g.x2} y2={g.y2} gradientUnits="userSpaceOnUse">
              {g.stops.map((s) => (
                <Stop key={s.offset} offset={s.offset} stopColor={s.color} />
              ))}
            </LinearGradient>
          ))}
        </Defs>

        {/* Always drawn (MOB-20): in dark the rainbow below covers it exactly, and if a device cannot
            draw the clipped, animated rainbow, the lockup still shows instead of vanishing. */}
        {LOCKUP_ART.paths.map((p, i) => (
          <LockupShape key={i} path={p} fill={lockupFill(p, dark)} />
        ))}
        {dark ? <RainbowFill rainbowX={rainbowX} /> : null}

        {reduceMotion ? null : <Sheen sheenX={sheenX} />}
      </Svg>
    </View>
  );
}

/** The wordmark's ink on a dark background: the SVG's black would vanish there. Brand art, not a token. */
export const DARK_WORDMARK_INK = '#ffffff';

/** A path's own fill: its gradient (the icon), else the wordmark ink of the theme. */
export function lockupFill(path: LockupPath, dark: boolean): string {
  if (path.gradient) return `url(#${path.gradient})`;
  return dark ? DARK_WORDMARK_INK : '#000000';
}

function LockupShape({ path, fill }: { path: LockupPath; fill: string }): ReactElement {
  const [tx, ty] = path.translate;
  return <Path d={path.d} fill={fill} transform={`translate(${tx} ${ty})`} />;
}

/** The exact outline of the lockup, used like the web's `--sofia-lockup-mask`. */
function SilhouetteClip(): ReactElement {
  return (
    <ClipPath id="lockup-silhouette">
      {LOCKUP_ART.paths.map((p, i) => (
        <LockupShape key={i} path={p} fill="#ffffff" />
      ))}
    </ClipPath>
  );
}

/** Two loops of hues side by side, so sliding one period left wraps seamlessly. */
function RainbowGradient(): ReactElement {
  const steps = RAINBOW.length - 1;
  const stops = Array.from({ length: 2 * steps + 1 }, (_, i) => RAINBOW[i % steps] ?? RAINBOW[0]);
  return (
    <LinearGradient id="lockup-rainbow" x1="0" y1="0" x2="1" y2="0">
      {stops.map((color, i) => (
        <Stop key={i} offset={i / (2 * steps)} stopColor={color} />
      ))}
    </LinearGradient>
  );
}

function RainbowFill({ rainbowX }: { rainbowX: SharedValue<number> }): ReactElement {
  const animatedProps = useAnimatedProps(() => ({ x: rainbowX.value }));
  return (
    <G clipPath="url(#lockup-silhouette)">
      <AnimatedRect animatedProps={animatedProps} y={0} width={2 * RAINBOW_PERIOD} height={H} fill="url(#lockup-rainbow)" />
    </G>
  );
}

function Sheen({ sheenX }: { sheenX: SharedValue<number> }): ReactElement {
  const animatedProps = useAnimatedProps(() => ({ x: sheenX.value }));
  return (
    <G clipPath="url(#lockup-silhouette)">
      {/* rotate(8deg) of the web, as a skew: the strip leans right at the top. */}
      <G transform={`translate(0 ${H / 2}) skewX(-8) translate(0 ${-H / 2})`}>
        <AnimatedRect
          animatedProps={animatedProps}
          y={-1.2 * H}
          width={SHEEN_WIDTH}
          height={3.4 * H}
          fill="url(#lockup-sheen)"
        />
      </G>
    </G>
  );
}

/** Padded canvas behind the lockup: same coordinates, with room for blur. */
function Backdrop({ children }: { children: ReactElement }): ReactElement {
  return (
    <Svg width="100%" height="100%" viewBox={`${-PAD} ${-PAD} ${W + 2 * PAD} ${H + 2 * PAD}`}>
      {children}
    </Svg>
  );
}

/** Light: `drop-shadow(0 10px 18px rgba(88,45,203,.18)) drop-shadow(0 2px 5px rgba(20,12,46,.12))`. */
function DropShadow(): ReactElement {
  return (
    <Backdrop>
      <>
        <Defs>
          <Filter id="lockup-shadow-far" x="-20%" y="-80%" width="140%" height="260%">
            <FeGaussianBlur stdDeviation={9 * PX} />
          </Filter>
          <Filter id="lockup-shadow-near" x="-20%" y="-50%" width="140%" height="200%">
            <FeGaussianBlur stdDeviation={2.5 * PX} />
          </Filter>
        </Defs>
        <G filter="url(#lockup-shadow-far)" transform={`translate(0 ${10 * PX})`} opacity={0.18}>
          {LOCKUP_ART.paths.map((p, i) => (
            <LockupShape key={i} path={p} fill="#582dcb" />
          ))}
        </G>
        <G filter="url(#lockup-shadow-near)" transform={`translate(0 ${2 * PX})`} opacity={0.12}>
          {LOCKUP_ART.paths.map((p, i) => (
            <LockupShape key={i} path={p} fill="#140c2e" />
          ))}
        </G>
      </>
    </Backdrop>
  );
}

/** Dark: the rainbow silhouette blurred (`blur(17px)`), glowing behind the lockup. */
function Aura({ rainbowX }: { rainbowX: SharedValue<number> }): ReactElement {
  return (
    <Backdrop>
      <>
        <Defs>
          <SilhouetteClip />
          <RainbowGradient />
          <Filter id="lockup-aura" x="-30%" y="-80%" width="160%" height="260%">
            <FeGaussianBlur stdDeviation={17 * PX} />
          </Filter>
        </Defs>
        <G filter="url(#lockup-aura)">
          <RainbowFill rainbowX={rainbowX} />
        </G>
      </>
    </Backdrop>
  );
}
