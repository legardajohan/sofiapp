/**
 * Query keys of stages and tags management (MOB-15). They keep the web's prefixes: `['estados']`
 * (the stage selectors use `['estados', 'active']`) and `['tags']`, so invalidating a prefix reaches
 * every reader in both apps.
 */
export const catalogKeys = {
  stagesRoot: ['estados'] as const,
  /** Every stage with its lead count: the management screen. */
  stagesWithUsage: ['estados', 'uso'] as const,
  tags: ['tags'] as const,
};
