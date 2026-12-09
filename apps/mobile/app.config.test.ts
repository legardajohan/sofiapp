import type { ConfigContext } from 'expo/config';
import buildConfig, { resolveVariant, VARIANTS } from './app.config';

function configFor(variant: string | undefined): ReturnType<typeof buildConfig> {
  const previous = process.env.APP_VARIANT;
  if (variant === undefined) delete process.env.APP_VARIANT;
  else process.env.APP_VARIANT = variant;
  try {
    return buildConfig({ config: {} } as ConfigContext);
  } finally {
    if (previous === undefined) delete process.env.APP_VARIANT;
    else process.env.APP_VARIANT = previous;
  }
}

describe('app.config', () => {
  it.each([
    ['development', 'SofiApp (Dev)', 'co.sofiapp.app.dev', 'sofiapp-dev'],
    ['staging', 'SofiApp (Staging)', 'co.sofiapp.app.staging', 'sofiapp-staging'],
    ['production', 'SofiApp', 'co.sofiapp.app', 'sofiapp'],
  ])('builds the %s variant with its own name, identifiers and scheme', (variant, name, id, scheme) => {
    const config = configFor(variant);
    expect(config.name).toBe(name);
    expect(config.ios?.bundleIdentifier).toBe(id);
    expect(config.android?.package).toBe(id);
    expect(config.scheme).toBe(scheme);
    expect(config.extra?.appVariant).toBe(variant);
  });

  it('gives every variant a different identifier', () => {
    const ids = Object.values(VARIANTS).map((v) => v.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('falls back to development without a value', () => {
    expect(resolveVariant(undefined)).toBe('development');
    expect(resolveVariant('')).toBe('development');
    expect(configFor(undefined).ios?.bundleIdentifier).toBe('co.sofiapp.app.dev');
  });

  it('throws on an unknown variant', () => {
    expect(() => resolveVariant('prod')).toThrow(/Unknown APP_VARIANT "prod"/);
    expect(() => resolveVariant('toString')).toThrow(/Unknown APP_VARIANT/);
  });
});
