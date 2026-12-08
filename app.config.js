// Extends app.json. Only adds the test-only cleartext plugin when TAILWATCH_TEST_CLEARTEXT=1.
module.exports = ({ config }) => {
  if (process.env.TAILWATCH_TEST_CLEARTEXT === '1') {
    return { ...config, plugins: [...(config.plugins || []), './plugins/with-test-cleartext.js'] }
  }
  return config
}
