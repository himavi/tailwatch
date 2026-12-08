// The template turns on R8 for release builds. R8 strips the constructor WorkManager's Room
// database needs (crash: NoSuchMethodException WorkDatabase_Impl.<init>), which breaks the
// background alert task. Ship release builds without minification instead.
const { withGradleProperties } = require('expo/config-plugins')

module.exports = function withNoMinify(config) {
  return withGradleProperties(config, (cfg) => {
    const props = cfg.modResults.filter(
      (p) => !(p.type === 'property' && p.key === 'android.enableMinifyInReleaseBuilds'),
    )
    props.push({ type: 'property', key: 'android.enableMinifyInReleaseBuilds', value: 'false' })
    cfg.modResults = props
    return cfg
  })
}
