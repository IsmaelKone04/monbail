import base from '@monbail/config/eslint/base';

export default [
  ...base,
  {
    ignores: ['dist/**', 'node_modules/**', 'prisma/migrations/**'],
  },
  {
    files: ['**/*.ts'],
    rules: {
      // NestJS s'appuie sur l'injection par décorateurs : les imports de classes
      // utilisées comme types de paramètres de constructeur doivent rester des
      // imports de valeur (emitDecoratorMetadata). On désactive donc la règle.
      '@typescript-eslint/consistent-type-imports': 'off',
      '@typescript-eslint/no-extraneous-class': 'off',
    },
  },
];
