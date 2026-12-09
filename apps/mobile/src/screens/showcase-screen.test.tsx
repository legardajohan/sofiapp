import { fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import { TOKENS } from '@/theme/tokens.generated';
import { useThemeColors } from '@/theme/use-theme-colors';
import { useAppColorScheme, type AppColorScheme } from '@/theme/color-scheme';
import { ShowcaseScreen } from './showcase-screen';

jest.mock('@/theme/color-scheme', () => ({ useAppColorScheme: jest.fn() }));

const mockedScheme = jest.mocked(useAppColorScheme);

function withScheme(scheme: AppColorScheme): void {
  mockedScheme.mockReturnValue(scheme);
}

describe('ShowcaseScreen', () => {
  beforeEach(() => withScheme('light'));

  it('renders the Spanish copy and values computed by @sofiapp/core', async () => {
    await render(<ShowcaseScreen now={new Date('2026-12-07T15:30:00Z')} />);
    expect(await screen.findByText('SofiApp móvil')).toBeTruthy();
    expect(screen.getByText('Asesor')).toBeTruthy();
    expect(screen.getByText('1.250')).toBeTruthy();
    expect(screen.getByText('Conectados')).toBeTruthy();
  });

  it.each([
    ['light', 'claro'],
    ['dark', 'oscuro'],
  ] as const)('shows the %s system theme', async (scheme, label) => {
    withScheme(scheme);
    await render(<ShowcaseScreen />);
    expect(await screen.findByText(label)).toBeTruthy();
  });

  it('answers the sample button', async () => {
    await render(<ShowcaseScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Probar botón' }));
    expect(screen.getByText('Lo tocaste 1 vez.')).toBeTruthy();
  });
});

describe('useThemeColors', () => {
  it.each(['light', 'dark'] as const)('returns the %s tokens', async (scheme) => {
    withScheme(scheme);
    const { result } = await renderHook(() => useThemeColors());
    expect(result.current).toBe(TOKENS[scheme]);
    expect(result.current.background).toMatch(/^hsl\(/);
  });

  it('keeps light and dark apart', () => {
    expect(TOKENS.light.background).not.toBe(TOKENS.dark.background);
  });
});
