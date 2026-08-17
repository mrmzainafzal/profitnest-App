const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");

const config = withNativeWind(getDefaultConfig(__dirname), {
  input: "./global.css",
  // Force write CSS to file system instead of virtual modules
  // This fixes iOS styling issues in development mode
  forceWriteFileSystem: true,
});

// EAS/doctor validate that the Metro config extends @expo/metro-config via
// transformer._expoRelativeProjectRoot. getDefaultConfig sets it to "" for
// non-monorepo projects, which trips that check. Normalize like the upstream
// fix (expo/expo#34901): keep the property set to the project root.
config.transformer = {
  ...config.transformer,
  _expoRelativeProjectRoot: __dirname,
};

// eas-cli (15.x) validates that the Metro config extends @expo/metro-config
// by checking transformer.assetPlugins for expo-asset/tools/hashAssetFiles.
// SDK 54's default config no longer adds it, so restore it explicitly —
// @expo/metro-config still supports this legacy plugin (getAssets.js skips
// its own hash injection when the plugin already set fileHashes).
config.transformer.assetPlugins = [
  ...(config.transformer.assetPlugins ?? []),
  require.resolve("expo-asset/tools/hashAssetFiles"),
];

module.exports = config;
