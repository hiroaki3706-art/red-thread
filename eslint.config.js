import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist', 'dist-ghost', 'release', 'node_modules', 'iiwake', '**/.wrangler'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
);
