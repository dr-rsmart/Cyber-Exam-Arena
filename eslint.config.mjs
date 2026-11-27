import babelParser from '@babel/eslint-parser';
import js from '@eslint/js';
import globals from 'globals';

const tsParserOptions = {
  requireConfigFile: false,
  babelOptions: {
    presets: [
      '@babel/preset-typescript',
      ['@babel/preset-react', { runtime: 'automatic' }],
    ],
  },
};

export default [
  {
    ignores: [
      'dist/**',
      'build/**',
      'node_modules/**',
      'data/**',
      'cyber-exams-bevy/**',
      'perf/k6/**',
      'e2e/**',
      'playwright.config.ts',
    ],
  },
  js.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: {
      parser: babelParser,
      parserOptions: tsParserOptions,
      globals: {
        ...globals.browser,
        ...globals.es2022,
      },
    },
    rules: {
      eqeqeq: ['error', 'always'],
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-control-regex': 'off',
      // TypeScript's tsc --noEmit handles undefined & type-only identifier checks accurately
      'no-undef': 'off',
      'no-unused-vars': 'off',
      'no-redeclare': 'off',
    },
  },
  {
    files: ['server/**/*.ts'],
    languageOptions: {
      parser: babelParser,
      parserOptions: tsParserOptions,
      globals: {
        ...globals.node,
        ...globals.es2022,
      },
    },
    rules: {
      eqeqeq: ['error', 'always'],
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-control-regex': 'off',
      'no-undef': 'off',
      'no-unused-vars': 'off',
      'no-redeclare': 'off',
    },
  },
  {
    files: ['perf/**/*.mjs', 'eslint.config.mjs'],
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.es2022,
      },
    },
    rules: {
      eqeqeq: ['error', 'always'],
      'no-eval': 'error',
    },
  },
];
