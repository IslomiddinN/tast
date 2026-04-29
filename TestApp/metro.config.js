const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

config.resolver.assetExts.push('wasm');

config.server = config.server ?? {};
const baseEnhanceMiddleware = config.server.enhanceMiddleware;

config.server.enhanceMiddleware = (middleware, server) => {
  const next = baseEnhanceMiddleware ? baseEnhanceMiddleware(middleware, server) : middleware;
  return (req, res, nextHandler) => {
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
    return next(req, res, nextHandler);
  };
};

module.exports = config;
