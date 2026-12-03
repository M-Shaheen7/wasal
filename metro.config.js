const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
const blockList = config.resolver.blockList ?? [];

// The workspace SDK and emulator contain native binaries and disk images.
config.resolver.blockList = [
  ...(Array.isArray(blockList) ? blockList : [blockList]),
  /[/\\]\.wasal-tools(?:[/\\]|$)/,
];

module.exports = config;
