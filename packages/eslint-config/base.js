// @sofiapp/eslint-config/base (MOB-04, D13): the rules every TypeScript app of the monorepo shares.
// Each app adds its platform on top (web: browser globals, React Refresh; mobile: eslint-config-expo).
// React Hooks is left to each app because Expo ships its own copy of the plugin.
import js from '@eslint/js';
import tseslint from 'typescript-eslint';

/** @type {import('eslint').Linter.Config[]} */
export default [
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      // Root CLAUDE.md rule 5: `any` is forbidden.
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
];
