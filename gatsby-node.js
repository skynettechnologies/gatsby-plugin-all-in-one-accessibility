"use strict"

/**
 * All in One Accessibility - Node APIs (Gatsby plugin)
 *
 *   pluginOptionsSchema  validates the options in gatsby-config
 *   onPreInit            warns about 1.0.x options that cannot be used (they are ignored)
 *   onCreateDevServer    serves the settings page on `gatsby develop`, at /__aioa/
 *
 * The settings page is a prebuilt static app (settings/, built from settings-app/).
 * It talks to Skynet Technologies straight from the browser; this file only serves
 * its files and its config.json (the site's domain and the plugin options). Nothing
 * is added to `gatsby build` output.
 */

const fs = require("fs")
const path = require("path")
const {
  SETTINGS_PATH,
  PLATFORM,
  REGIONS,
  LOAD_STRATEGIES,
  MAX_DELAY,
  normalizeDomain,
  isValidDomain,
  normalizeOptions,
  scriptSrc,
  effectiveRegion,
  isActive,
} = require("./lib/widget")
const { version } = require("./package.json")

const SETTINGS_DIR = path.join(__dirname, "settings")
const LEGACY_OPTIONS = ["licenseKey", "colorcode", "position", "iconType", "iconSize", "host"]

exports.pluginOptionsSchema = ({ Joi }) =>
  Joi.object({
    websiteUrl: Joi.string()
      .allow("")
      .description(
        "Your live site's domain, for example www.example.com. The settings page manages the widget of this domain. Defaults to siteMetadata.siteUrl."
      ),
    region: Joi.string()
      .valid(...REGIONS)
      .default("global")
      .description('Where the widget is served from and its data kept: "global" or "eu" (European Union).'),
    loadStrategy: Joi.string()
      .valid(...LOAD_STRATEGIES)
      .default("idle")
      .description(
        'When the widget loads: "idle" (after the page is interactive, default), "delay" (after `delay` ms) or "head" (a deferred tag in every page\'s HTML).'
      ),
    delay: Joi.number().integer().min(0).max(MAX_DELAY).default(5000).description('Milliseconds to wait with loadStrategy "delay".'),
    includeInDevelopment: Joi.boolean().default(true).description("Load the widget on `gatsby develop` too."),
    settingsPage: Joi.boolean().default(true).description("Serve the settings page at /__aioa/ on `gatsby develop`."),

    // 1.0.x script options, still passed to the widget script when set
    licenseKey: Joi.string().allow("").description("1.0.x: license key sent as the script's token."),
    colorcode: Joi.string().allow("").description("1.0.x: widget color in the script URL, for example 420083."),
    position: Joi.string().allow("").description("1.0.x: widget position in the script URL, for example bottom_right."),
    iconType: Joi.string().allow("").description("1.0.x: icon type in the script URL, aioa-icon-type-1 to aioa-icon-type-29."),
    iconSize: Joi.string().allow("").description("1.0.x: icon size in the script URL, for example aioa-default-icon."),
    host: Joi.string().allow("").description("1.0.x: widget script host. Use `region` instead."),
  })

exports.onPreInit = ({ reporter }, pluginOptions) => {
  const options = normalizeOptions(pluginOptions)
  for (const { name, value, reason } of options.ignored) {
    reporter.warn(`[all-in-one-accessibility] Ignoring option ${name} "${value}": ${reason}.`)
  }
}

/** The domain the settings page manages, and where it came from */
function resolveWebsite(store, options) {
  if (options.websiteUrl) {
    return { website: options.websiteUrl, source: "websiteUrl", problem: "" }
  }
  const state = store.getState()
  const siteMetadata = (state.config && state.config.siteMetadata) || {}
  const siteUrl = typeof siteMetadata.siteUrl === "string" ? siteMetadata.siteUrl.trim() : ""
  if (!siteUrl) {
    return { website: "", source: "", problem: "missing" }
  }
  const domain = normalizeDomain(siteUrl)
  if (isValidDomain(domain)) {
    return { website: domain, source: "siteMetadata.siteUrl", problem: "" }
  }
  return { website: "", source: "siteMetadata.siteUrl", problem: "not-public", siteUrl }
}

/** What the settings page needs to know (served as /__aioa/config.json) */
function settingsConfig(store, options) {
  const site = resolveWebsite(store, options)
  return {
    platform: PLATFORM,
    pluginVersion: version,
    website: site.website,
    websiteSource: site.source,
    websiteProblem: site.problem,
    siteUrl: site.siteUrl || "",
    region: effectiveRegion(options),
    loadStrategy: options.loadStrategy,
    delay: options.delay,
    scriptSrc: scriptSrc(options),
    widgetInDevelopment: isActive(options, "development"),
    legacyOptions: LEGACY_OPTIONS.filter(name => options[name]),
    ignoredOptions: options.ignored,
  }
}

/** Address of the dev server, for the console message ("" when Gatsby does not say) */
function devServerOrigin(store) {
  const program = store.getState().program || {}
  if (!program.port) return ""
  const host = !program.host || program.host === "0.0.0.0" || program.host === "::" ? "localhost" : program.host
  return `${program.https ? "https" : "http"}://${host}:${program.port}`
}

exports.onCreateDevServer = ({ app, store, reporter }, pluginOptions) => {
  const options = normalizeOptions(pluginOptions)
  if (!options.settingsPage) return

  if (!fs.existsSync(path.join(SETTINGS_DIR, "index.html"))) {
    reporter.warn(
      "[all-in-one-accessibility] The settings page is missing from this install (settings/index.html). Reinstall the plugin, or run `npm run build` in its folder."
    )
    return
  }

  app.use(SETTINGS_PATH, (req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") return next()

    let file
    try {
      file = decodeURIComponent(req.path)
    } catch {
      return res.status(400).type("text/plain").send("Bad request")
    }

    if (file === "/" || file === "/index.html") {
      // Relative asset URLs need the trailing slash
      if (!req.originalUrl.split("?")[0].endsWith("/")) {
        return res.redirect(302, SETTINGS_PATH + "/")
      }
      res.set("Cache-Control", "no-store")
      return res.sendFile(path.join(SETTINGS_DIR, "index.html"))
    }

    if (file === "/config.json") {
      res.set("Cache-Control", "no-store")
      return res.json(settingsConfig(store, options))
    }

    const absolute = path.resolve(SETTINGS_DIR, "." + file)
    if (!absolute.startsWith(SETTINGS_DIR + path.sep) || !fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) {
      return res.status(404).type("text/plain").send("Not found")
    }
    return res.sendFile(absolute)
  })

  const origin = devServerOrigin(store)
  reporter.info(`[all-in-one-accessibility] Widget settings: ${origin}${SETTINGS_PATH}/`)

  const site = resolveWebsite(store, options)
  if (!site.website) {
    reporter.warn(
      "[all-in-one-accessibility] The settings page needs your live site's domain. Set siteMetadata.siteUrl (for example https://www.example.com) or the plugin's websiteUrl option in gatsby-config."
    )
  }
}
