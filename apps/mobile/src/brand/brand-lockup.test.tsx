import { render, screen } from '@testing-library/react-native';
import { BrandLockup, DARK_WORDMARK_INK, lockupFill } from './brand-lockup';
import { LOCKUP_ART } from './lockup-art.generated';

const mockScheme = jest.fn<'light' | 'dark', []>(() => 'dark');
jest.mock('@/theme/color-scheme', () => ({ useAppColorScheme: () => mockScheme() }));

// MOB-20: in dark the lockup used to exist only as the clipped, animated rainbow; where a device
// could not draw it, nothing showed. Every path now has a visible fill in both themes.
describe('BrandLockup', () => {
  it('gives every path a visible fill in dark: the icon its gradient, the wordmark white', () => {
    for (const path of LOCKUP_ART.paths) {
      const fill = lockupFill(path, true);
      expect(fill).toBe(path.gradient ? `url(#${path.gradient})` : DARK_WORDMARK_INK);
      expect(fill).not.toBe('#000000');
    }
    expect(LOCKUP_ART.paths.some((p) => p.gradient === null)).toBe(true);
  });

  it("keeps the SVG's own colors in light", () => {
    const wordmark = LOCKUP_ART.paths.find((p) => p.gradient === null);
    expect(wordmark && lockupFill(wordmark, false)).toBe('#000000');
  });

  it.each(['dark', 'light'] as const)('renders as one image in %s', async (scheme) => {
    mockScheme.mockReturnValue(scheme);
    await render(<BrandLockup width={220} />);
    expect(screen.getByRole('image', { name: 'SofiApp' })).toBeTruthy();
  });
});
