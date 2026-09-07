/**
 * Metro dans un monorepo pnpm — configuration recommandée par Expo
 * (https://docs.expo.dev/guides/monorepos/).
 *
 *   1. `watchFolders` : on ajoute la racine du dépôt pour que Metro recompile
 *      quand `@monbail/domain` change.
 *   2. `nodeModulesPaths` : Metro résout d'abord dans le `node_modules` du
 *      projet, puis dans celui du workspace (pnpm n'aplatit pas l'arbre).
 *
 * On ne touche pas à `disableHierarchicalLookup` : la valeur par défaut d'Expo
 * suffit avec les deux réglages ci-dessus.
 */
const { getDefaultConfig } = require('expo/metro-config');
const path = require('node:path');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

config.watchFolders = [...new Set([...(config.watchFolders ?? []), projectRoot, workspaceRoot])];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules'),
];

module.exports = config;
