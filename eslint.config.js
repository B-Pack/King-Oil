import eslint from '@eslint/js'
import ts from 'typescript-eslint'
export default ts.config(
  {
    ignores: [
      '**/dist/**',
      '**/.local/**',
      '**/node_modules/**',
      'test-results/**',
      'playwright-report/**',
      'King-Oil-Discs.mjs',
    ],
  },
  eslint.configs.recommended,
  ...ts.configs.recommended,
  { rules: { '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }] } },
)
