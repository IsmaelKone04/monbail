/**
 * Preset unique d'Expo : il embarque la transformation JSX React Native, le
 * support d'`expo-router` et (SDK 54) le plugin `react-native-worklets` requis
 * par Reanimated. Rien à ajouter tant qu'aucune lib native supplémentaire ne le
 * demande.
 */
module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
  };
};
