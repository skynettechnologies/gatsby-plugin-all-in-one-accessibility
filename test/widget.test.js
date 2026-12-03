"use strict"

// node --test test/widget.test.js   (no dependencies: node:test and node:assert)

const test = require("node:test")
const assert = require("node:assert/strict")
const { normalizeOptions, scriptSrc, effectiveRegion, isActive, normalizeDomain, isValidDomain } = require("../lib/widget")

const GLOBAL = "https://www.skynettechnologies.com/accessibility/js/all-in-one-accessibility-js-widget-minify.js"
const EU = "https://eu.skynettechnologies.com/accessibility/js/all-in-one-accessibility-js-widget-minify.js"

test("default script URL matches the other platforms' format", () => {
  const options = normalizeOptions({ plugins: [] })
  assert.equal(scriptSrc(options), GLOBAL + "?colorcode=#420083&token=&position=bottom_right")
  assert.equal(options.loadStrategy, "idle")
  assert.equal(options.region, "global")
  assert.deepEqual(options.ignored, [])
})

test("region eu serves the widget from the EU host", () => {
  const options = normalizeOptions({ region: "eu" })
  assert.equal(scriptSrc(options), EU + "?colorcode=#420083&token=&position=bottom_right")
  assert.equal(effectiveRegion(options), "eu")
})

test("1.0.x options produce the 1.0.x script URL", () => {
  // The README example of 1.0.12
  const options = normalizeOptions({
    licenseKey: "",
    colorcode: "cccccc",
    position: "bottom_left",
    iconType: "aioa-icon-type-2",
    iconSize: "aioa-default-icon",
  })
  assert.equal(scriptSrc(options), GLOBAL + "?colorcode=#cccccc&token=&position=bottom_left.aioa-icon-type-2.aioa-default-icon")
})

test("1.0.x icon defaults apply when only one icon option is set", () => {
  const options = normalizeOptions({ iconType: "aioa-icon-type-3" })
  assert.equal(scriptSrc(options), GLOBAL + "?colorcode=#420083&token=&position=bottom_right.aioa-icon-type-3.aioa-big-icon")
})

test("license key is sent as the token, in the order the widget loader parses", () => {
  const src = scriptSrc(normalizeOptions({ licenseKey: "abc123-XYZ", colorcode: "#1D4ED8" }))
  assert.equal(src, GLOBAL + "?colorcode=#1d4ed8&token=abc123-XYZ&position=bottom_right")
  // The loader: src.split("?")[1].split("&token=")[0].split("colorcode=")[1]
  const query = src.split("?")[1]
  assert.equal(query.split("&token=")[0].split("colorcode=")[1], "#1d4ed8")
  assert.equal(query.split("&token=")[1].split("&position=")[0], "abc123-XYZ")
  assert.equal(query.split("&position=")[1].split(".")[0], "bottom_right")
})

test("1.0.x host wins over region and sets the data region", () => {
  const options = normalizeOptions({ host: "https://eu.skynettechnologies.com/", region: "global" })
  assert.ok(scriptSrc(options).startsWith(EU + "?"))
  assert.equal(effectiveRegion(options), "eu")
})

test("unusable values are ignored and reported, never put in the URL", () => {
  const options = normalizeOptions({
    colorcode: "red",
    position: "middel_center",
    iconType: "aioa-icon-type-99",
    iconSize: "huge",
    licenseKey: 'x"&position=top_left',
    host: "https://evil.example.com",
    websiteUrl: "localhost:8000",
    delay: "soon",
  })
  assert.equal(scriptSrc(options), GLOBAL + "?colorcode=#420083&token=&position=bottom_right")
  assert.deepEqual(
    options.ignored.map(i => i.name).sort(),
    ["colorcode", "delay", "host", "iconSize", "iconType", "licenseKey", "position", "websiteUrl"]
  )
})

test("websiteUrl is reduced to a bare public hostname", () => {
  assert.equal(normalizeOptions({ websiteUrl: "https://www.Example.com/shop?x=1" }).websiteUrl, "www.example.com")
  assert.equal(normalizeDomain("http://user@Shop.example.co.uk:8080/"), "shop.example.co.uk")
  assert.equal(isValidDomain("localhost"), false)
  assert.equal(isValidDomain("127.0.0.1"), false)
  assert.equal(isValidDomain("example.com"), true)
})

test("delay is capped at 60 seconds", () => {
  assert.equal(normalizeOptions({ loadStrategy: "delay", delay: 999999 }).delay, 60000)
  assert.equal(normalizeOptions({ loadStrategy: "delay", delay: "2500" }).delay, 2500)
})

test("includeInDevelopment only affects gatsby develop", () => {
  const options = normalizeOptions({ includeInDevelopment: false })
  assert.equal(isActive(options, "development"), false)
  assert.equal(isActive(options, "production"), true)
  assert.equal(isActive(normalizeOptions({}), "development"), true)
})
