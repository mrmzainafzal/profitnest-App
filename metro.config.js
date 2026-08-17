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

module.exports = config;
