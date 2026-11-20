const { defineConfig } = require('@meteorjs/rspack');

/**
 * Rspack configuration for Meteor (see @meteorjs/rspack).
 *
 * In development the Rspack dev server (hot reload) runs on RSPACK_DEVSERVER_PORT. Inside
 * Docker it must listen on all interfaces so the browser on the host can reach it.
 */
module.exports = defineConfig((Meteor) => ({
  ...(Meteor.isDevelopment && Meteor.isClient && { devServer: { host: '0.0.0.0' } }),
}));
