// Test builds only: allow plain-HTTP calls so an emulator can reach a local proxy and a local
// validator (http://10.0.2.2:...). Enabled by TAILWATCH_TEST_CLEARTEXT=1 in app.config.js.
// Release builds for users never set it.
const { withAndroidManifest } = require('expo/config-plugins')

module.exports = function withTestCleartext(config) {
  return withAndroidManifest(config, (cfg) => {
    const app = cfg.modResults.manifest.application?.[0]
    if (app) app.$['android:usesCleartextTraffic'] = 'true'
    return cfg
  })
}
