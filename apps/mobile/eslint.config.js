// Config plate ESLint pour l'app Expo. `eslint-config-expo` embarque les règles
// React / React Native / Hooks / accessibilité adaptées à ce contexte ; on la
// complète juste avec les dossiers à ignorer.
const expo = require('eslint-config-expo/flat');

module.exports = [
  ...expo,
  {
    ignores: ['dist/**', '.expo/**', 'node_modules/**', 'babel.config.js', 'metro.config.js'],
  },
];
