import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/dist/**', '**/.wrangler/**', 'apps/web/ios/**', 'vendor/**'] },
  js.configs.recommended,
  tseslint.configs.recommended,
  { rules: { 'no-console': 'error' } },
  // The logger is the single place allowed to write to the console.
  { files: ['scripts/*.mjs'], languageOptions: { globals: { process: 'readonly', setTimeout: 'readonly', URL: 'readonly' } } },
  { files: ['apps/api/src/shared/logger.ts'], rules: { 'no-console': ['error', { allow: ['info', 'error'] }] } },
);
