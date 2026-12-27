import easJson from './eas.json';

interface BuildProfile {
  developmentClient?: boolean;
  distribution?: string;
  autoIncrement?: boolean;
  pnpm?: string;
  ios?: { simulator?: boolean; buildConfiguration?: string };
  env?: Record<string, string>;
}

interface EasConfig {
  cli: { appVersionSource?: string };
  build: { production: BuildProfile; 'ios-simulator': BuildProfile } & Record<string, BuildProfile>;
  submit?: Record<string, unknown>;
}

const eas: EasConfig = easJson;

/** The API every store build talks to (MOB-21/MOB-22). Never a placeholder or a local address. */
const PRODUCTION_API_URL = 'https://api.sofiapp.co/api';

describe('eas.json', () => {
  it('builds the store binary against the real API with the pinned pnpm (MOB-22)', () => {
    const production = eas.build.production;
    expect(production.distribution).toBe('store');
    expect(production.autoIncrement).toBe(true);
    expect(production.pnpm).toBe('9.15.0');
    expect(production.env).toEqual({ APP_VARIANT: 'production', EXPO_PUBLIC_API_URL: PRODUCTION_API_URL });
    expect(eas.cli.appVersionSource).toBe('remote');
  });

  it('has a production submit profile without invented Apple identifiers (MOB-22)', () => {
    expect(eas.submit?.production).toEqual({});
  });

  it('keeps the standalone iOS simulator profile for Appetize (MOB-21)', () => {
    const simulator = eas.build['ios-simulator'];
    expect(simulator.developmentClient).toBe(false);
    expect(simulator.ios).toEqual({ simulator: true, buildConfiguration: 'Release' });
    expect(simulator.env?.EXPO_PUBLIC_API_URL).toBe(PRODUCTION_API_URL);
  });

  it('never ships secrets in a profile (EXPO_PUBLIC_* values end up in the bundle)', () => {
    for (const profile of Object.values(eas.build)) {
      for (const name of Object.keys(profile.env ?? {})) {
        expect(name).not.toMatch(/TOKEN|SECRET|PASSWORD|AUTH|DSN/);
      }
    }
  });
});
