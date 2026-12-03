"use strict"

/**
 * ---------------------------------------------------------------------------
 * All in One Accessibility - widget script and plugin options (Gatsby plugin)
 * ---------------------------------------------------------------------------
 * Shared by gatsby-node.js (Node), gatsby-ssr.js and gatsby-browser.js (bundled
 * by Gatsby's webpack), so this file uses no Node or browser APIs.
 *
 * The widget loader reads its own <script> tag (found by the id "aioa-adawidget")
 * and splits its src by hand, so the query string must stay exactly
 *   ?colorcode=#<hex>&token=<license key>&position=<position>[.<icon type>.<icon size>]
 * in that order, with a literal "#" before the color.
 */

/** Id the widget loader finds its own tag by. Never change it. */
const SCRIPT_ID = "aioa-adawidget"

/** Path of the settings page on the `gatsby develop` server */
const SETTINGS_PATH = "/__aioa"

/** Platform sent to Skynet Technologies when a free widget account is created */
const PLATFORM = "Gatsby"

/** Widget script host per data region */
const REGION_HOSTS = {
  global: "https://www.skynettechnologies.com",
  eu: "https://eu.skynettechnologies.com",
}

const SCRIPT_PATH = "/accessibility/js/all-in-one-accessibility-js-widget-minify.js"

/** Values the script URL starts from when gatsby-config sets none (same as the other platforms) */
const DEFAULT_COLOR = "420083"
const DEFAULT_POSITION = "bottom_right"

/** Icon defaults of 1.0.x, used only when gatsby-config sets iconType or iconSize */
const LEGACY_ICON_TYPE = "aioa-icon-type-1"
const LEGACY_ICON_SIZE = "aioa-big-icon"

const LOAD_STRATEGIES = ["idle", "delay", "head"]
const REGIONS = ["global", "eu"]

/** Widget positions the script URL accepts ("middel_" is the spelling older saves use) */
const POSITIONS = [
  "top_left",
  "top_center",
  "top_right",
  "middle_left",
  "middle_right",
  "middel_left",
  "middel_right",
  "bottom_left",
  "bottom_center",
  "bottom_right",
]

const ICON_SIZES = ["aioa-big-icon", "aioa-medium-icon", "aioa-default-icon", "aioa-small-icon", "aioa-extra-small-icon"]
const ICON_TYPE_COUNT = 29

const DEFAULT_DELAY = 5000
const MAX_DELAY = 60000

/**
 * Bare public hostname: "www.example.com", "shop.example.co.uk".
 * "localhost" and IP addresses never match: a free widget account is created per
 * domain, with no-reply@<domain> as its contact address.
 */
const DOMAIN_RE = /^(?=.{3,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/

/** Reduce a URL to its hostname: "https://www.Example.com/shop" -> "www.example.com" */
function normalizeDomain(value) {
  return String(value == null ? "" : value)
    .trim()
    .toLowerCase()
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, "") // scheme
    .replace(/[/?#].*$/, "") // path, query, hash
    .replace(/^[^@]*@/, "") // user info
    .replace(/:\d+$/, "") // port
    .replace(/^\.+|\.+$/g, "")
}

function isValidDomain(domain) {
  return DOMAIN_RE.test(String(domain || ""))
}

function isIconType(value) {
  const match = /^aioa-icon-type-(\d+)$/.exec(value)
  return Boolean(match) && Number(match[1]) >= 1 && Number(match[1]) <= ICON_TYPE_COUNT
}

/** "#abc" / "AABBCC" -> "aabbcc", or null */
function parseHex(value) {
  let hex = String(value == null ? "" : value)
    .trim()
    .replace(/^#/, "")
  if (/^[0-9a-f]{3}$/i.test(hex)) {
    hex = hex
      .split("")
      .map(c => c + c)
      .join("")
  }
  return /^[0-9a-f]{6}$/i.test(hex) ? hex.toLowerCase() : null
}

/** https origin on skynettechnologies.com, without a trailing slash, or null */
function parseHost(value) {
  const host = String(value == null ? "" : value)
    .trim()
    .replace(/\/+$/, "")
  return /^https:\/\/(?:[a-z0-9-]+\.)*skynettechnologies\.com$/i.test(host) ? host.toLowerCase() : null
}

function isSet(value) {
  return value !== undefined && value !== null && String(value).trim() !== ""
}

/**
 * Plugin options with defaults, and every value checked. Values that cannot be used
 * are dropped (the default applies) and listed in `ignored`, so gatsby-node can warn
 * about them instead of failing a build that worked with 1.0.x.
 */
function normalizeOptions(raw) {
  const input = raw && typeof raw === "object" ? raw : {}
  const ignored = []
  const ignore = (name, value, reason) => ignored.push({ name, value: String(value), reason })

  const options = {
    websiteUrl: "",
    region: "global",
    loadStrategy: "idle",
    delay: DEFAULT_DELAY,
    includeInDevelopment: true,
    settingsPage: true,
    // 1.0.x script options (null: not set)
    licenseKey: "",
    colorcode: null,
    position: null,
    iconType: null,
    iconSize: null,
    host: null,
    ignored,
  }

  if (isSet(input.websiteUrl)) {
    const domain = normalizeDomain(input.websiteUrl)
    if (isValidDomain(domain)) options.websiteUrl = domain
    else ignore("websiteUrl", input.websiteUrl, "expected your live site's domain, for example www.example.com")
  }

  if (isSet(input.region)) {
    const region = String(input.region).trim().toLowerCase()
    if (REGIONS.includes(region)) options.region = region
    else ignore("region", input.region, 'expected "global" or "eu"')
  }

  if (isSet(input.loadStrategy)) {
    const strategy = String(input.loadStrategy).trim().toLowerCase()
    if (LOAD_STRATEGIES.includes(strategy)) options.loadStrategy = strategy
    else ignore("loadStrategy", input.loadStrategy, 'expected "idle", "delay" or "head"')
  }

  if (isSet(input.delay)) {
    const delay = Number(input.delay)
    if (Number.isFinite(delay) && delay >= 0) options.delay = Math.min(Math.round(delay), MAX_DELAY)
    else ignore("delay", input.delay, "expected a number of milliseconds")
  }

  if (typeof input.includeInDevelopment === "boolean") options.includeInDevelopment = input.includeInDevelopment
  if (typeof input.settingsPage === "boolean") options.settingsPage = input.settingsPage

  if (isSet(input.licenseKey)) {
    const key = String(input.licenseKey).trim()
    if (/^[A-Za-z0-9._~-]{1,200}$/.test(key)) options.licenseKey = key
    else ignore("licenseKey", input.licenseKey, "expected letters, digits, '.', '_', '~' or '-'")
  }

  if (isSet(input.colorcode)) {
    const color = parseHex(input.colorcode)
    if (color) options.colorcode = color
    else ignore("colorcode", input.colorcode, "expected a hex color such as 420083")
  }

  if (isSet(input.position)) {
    const position = String(input.position).trim().toLowerCase()
    if (POSITIONS.includes(position)) options.position = position
    else ignore("position", input.position, "expected one of " + POSITIONS.filter(p => !p.startsWith("middel_")).join(", "))
  }

  if (isSet(input.iconType)) {
    const iconType = String(input.iconType).trim().toLowerCase()
    if (isIconType(iconType)) options.iconType = iconType
    else ignore("iconType", input.iconType, "expected aioa-icon-type-1 to aioa-icon-type-" + ICON_TYPE_COUNT)
  }

  if (isSet(input.iconSize)) {
    const iconSize = String(input.iconSize).trim().toLowerCase()
    if (ICON_SIZES.includes(iconSize)) options.iconSize = iconSize
    else ignore("iconSize", input.iconSize, "expected one of " + ICON_SIZES.join(", "))
  }

  if (isSet(input.host)) {
    const host = parseHost(input.host)
    if (host) options.host = host
    else ignore("host", input.host, "expected https://www.skynettechnologies.com or https://eu.skynettechnologies.com")
  }

  return options
}

/**
 * The widget script URL. With no 1.0.x options this is the same URL the Framer and
 * Strapi plugins use; 1.0.x options are passed through in the format 1.0.x used.
 */
function scriptSrc(options) {
  const host = options.host || REGION_HOSTS[options.region] || REGION_HOSTS.global
  let position = options.position || DEFAULT_POSITION
  if (options.iconType || options.iconSize) {
    position += "." + (options.iconType || LEGACY_ICON_TYPE) + "." + (options.iconSize || LEGACY_ICON_SIZE)
  }
  return (
    host +
    SCRIPT_PATH +
    "?colorcode=#" +
    (options.colorcode || DEFAULT_COLOR) +
    "&token=" +
    options.licenseKey +
    "&position=" +
    position
  )
}

/**
 * Data region the widget is served from: the region option, unless a 1.0.x `host`
 * points at the EU server. Sent as no_required_eu when a free account is created.
 */
function effectiveRegion(options) {
  if (options.host) return /^https:\/\/eu\./.test(options.host) ? "eu" : "global"
  return options.region === "eu" ? "eu" : "global"
}

/** Whether the widget is added in this build (`gatsby develop` sets NODE_ENV to "development") */
function isActive(options, nodeEnv) {
  return nodeEnv !== "development" || options.includeInDevelopment
}

module.exports = {
  SCRIPT_ID,
  SETTINGS_PATH,
  PLATFORM,
  REGION_HOSTS,
  LOAD_STRATEGIES,
  REGIONS,
  POSITIONS,
  ICON_SIZES,
  MAX_DELAY,
  normalizeDomain,
  isValidDomain,
  normalizeOptions,
  scriptSrc,
  effectiveRegion,
  isActive,
}
