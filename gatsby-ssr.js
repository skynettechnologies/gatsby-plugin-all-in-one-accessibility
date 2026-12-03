"use strict"

/**
 * All in One Accessibility - server rendering (Gatsby plugin)
 *
 * Only for loadStrategy "head": the widget script tag is written into the <head> of
 * every page at build time, with `defer`, so it is in the HTML before any JavaScript
 * runs. The default strategies add the tag in the browser instead (gatsby-browser.js).
 */

const React = require("react")
const { SCRIPT_ID, normalizeOptions, scriptSrc, isActive } = require("./lib/widget")

exports.onRenderBody = ({ setHeadComponents }, pluginOptions) => {
  const options = normalizeOptions(pluginOptions)
  if (options.loadStrategy !== "head" || !isActive(options, process.env.NODE_ENV)) return

  setHeadComponents([
    React.createElement("script", {
      key: SCRIPT_ID,
      id: SCRIPT_ID,
      src: scriptSrc(options),
      defer: true,
    }),
  ])
}
