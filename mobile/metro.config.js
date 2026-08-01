// Learn more https://docs.expo.io/guides/customizing-metro
const { getDefaultConfig } = require('expo/metro-config');

const { withNativeWind } = require('nativewind/metro');

/** @type {import('expo/metro-config').MetroConfig} */

const config = getDefaultConfig(__dirname);

// inlineRem: 16 — RNR/NativeWind converts rem-based utilities (text-sm, gap-2,
// etc.) to px using this base, matching the design tokens.
module.exports = withNativeWind(config, { input: './global.css', inlineRem: 16 });
