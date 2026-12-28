import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/dist/', '**/coverage/', '**/.*/'] },
  ...tseslint.configs.recommended,
  {
    // N-1: ni `any` ni `@ts-ignore` en todo el proyecto
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/ban-ts-comment': 'error',
    },
  },
);
