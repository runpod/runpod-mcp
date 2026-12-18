import node from '@runpod/eslint-config/node';
import { defineConfig, globalIgnores } from 'eslint/config';

// Where this repo differs from the shared config, each with its reason.
// `pnpm lint` fails on warnings, so a warn-level rule is a soft signal in
// the editor and a hard one in CI.
export default defineConfig([
  // Generator output: fix the generator, not the file.
  globalIgnores(['src/specgen/generated/']),
  { extends: [node] },
  {
    files: ['tests/**', 'scripts/**', 'specgen/generator/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['../src/**', '../../src/**', '../../../src/**'],
              message: "Import source modules through the '#src/...' alias.",
            },
          ],
        },
      ],
    },
  },
  {
    rules: {
      // `x == null` is how the code tests for null and undefined together.
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      // There is no logger: the server, the scripts and the evals write
      // through console.
      'no-console': 'off',
      // The smoke scripts poll, and the install wizard prompts, in sequence
      // by design.
      'no-await-in-loop': 'off',
    },
  },
  {
    files: ['**/*.ts'],
    rules: {
      // Block comments here are prose with examples, which TSDoc rejects.
      'tsdoc/syntax': 'off',
      // node:test runs each registered test itself; the promise it returns
      // is not meant to be awaited.
      '@typescript-eslint/no-floating-promises': [
        'error',
        {
          allowForKnownSafeCalls: [
            {
              from: 'package',
              package: 'node:test',
              name: ['test', 'describe', 'it', 'suite'],
            },
          ],
        },
      ],
      // `() => {}` and `on() {}` are deliberate no-op callbacks and stub
      // methods.
      '@typescript-eslint/no-empty-function': [
        'error',
        { allow: ['arrowFunctions', 'methods'] },
      ],
    },
  },
  {
    // tsup and ESLint load their config from the default export.
    files: ['**/*.config.{ts,js,mjs}'],
    rules: { 'import/no-default-export': 'off' },
  },
  {
    // A return type on a test helper or a smoke script documents nothing.
    // The rule stays on for src/ and the generator, whose functions are the
    // package's surface.
    files: ['tests/**', 'scripts/**', 'evals/**'],
    rules: { '@typescript-eslint/explicit-function-return-type': 'off' },
  },
  {
    // Rules the shared config enables that the code did not meet when the
    // config was adopted. Re-enable them one at a time as the findings are
    // fixed; no-explicit-any keeps the warning level it had before.
    files: ['**/*.ts'],
    rules: {
      camelcase: 'off',
      'no-bitwise': 'off',
      'no-implicit-coercion': 'off',
      'no-nested-ternary': 'off',
      'no-new': 'off',
      'no-param-reassign': 'off',
      'no-promise-executor-return': 'off',
      'no-sequences': 'off',
      'no-template-curly-in-string': 'off',
      'no-unsafe-finally': 'off',
      'no-useless-escape': 'off',
      'prefer-named-capture-group': 'off',
      'import/first': 'off',
      'import/no-cycle': 'off',
      '@typescript-eslint/consistent-type-definitions': 'off',
      '@typescript-eslint/no-base-to-string': 'off',
      '@typescript-eslint/no-confusing-void-expression': 'off',
      '@typescript-eslint/no-duplicate-type-constituents': 'off',
      '@typescript-eslint/no-dynamic-delete': 'off',
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-loop-func': 'off',
      '@typescript-eslint/no-meaningless-void-operator': 'off',
      '@typescript-eslint/no-misused-promises': 'off',
      '@typescript-eslint/no-non-null-assertion': 'off',
      '@typescript-eslint/no-shadow': 'off',
      '@typescript-eslint/no-unnecessary-boolean-literal-compare': 'off',
      '@typescript-eslint/no-unnecessary-condition': 'off',
      '@typescript-eslint/no-unsafe-argument': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-return': 'off',
      '@typescript-eslint/non-nullable-type-assertion-style': 'off',
      '@typescript-eslint/prefer-optional-chain': 'off',
      '@typescript-eslint/prefer-promise-reject-errors': 'off',
      '@typescript-eslint/require-await': 'off',
      '@typescript-eslint/restrict-template-expressions': 'off',
      '@typescript-eslint/unbound-method': 'off',
    },
  },
]);
