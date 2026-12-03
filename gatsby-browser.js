"use strict"

/**
 * All in One Accessibility - browser (Gatsby plugin)
 *
 * Adds the widget script once, after Gatsby's first render (so the widget never
 * changes the page before React has hydrated it):
 *   idle   when the browser is next idle (default)
 *   delay  `delay` milliseconds later
 *   head   the tag is already in the HTML (gatsby-ssr.js); added here only if it is missing
 *
 * The tag is found by its id, so it is never added twice; client-side navigation
 * keeps the widget that is already on the page.
 */

const { SCRIPT_ID, normalizeOptions, scriptSrc, isActive } = require("./lib/widget")

function addWidget(src) {
  if (document.getElementById(SCRIPT_ID)) return
  const tag = document.createElement("script")
  tag.id = SCRIPT_ID
  tag.src = src
  tag.async = true
  document.head.appendChild(tag)
}

exports.onInitialClientRender = (_, pluginOptions) => {
  const options = normalizeOptions(pluginOptions)
  if (!isActive(options, process.env.NODE_ENV)) return

  const add = () => addWidget(scriptSrc(options))

  if (options.loadStrategy === "head") {
    add()
  } else if (options.loadStrategy === "delay") {
    window.setTimeout(add, options.delay)
  } else if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(add, { timeout: 3000 })
  } else {
    window.setTimeout(add, 200)
  }
}
