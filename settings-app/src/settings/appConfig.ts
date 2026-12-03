/**
 * ---------------------------------------------------------------------------
 * All in One Accessibility - site config (Gatsby plugin)
 * ---------------------------------------------------------------------------
 * What the plugin's gatsby-node.js tells the settings page about the Gatsby site,
 * served next to the page as config.json: the live site's domain (from the
 * websiteUrl option or siteMetadata.siteUrl) and the plugin options.
 */

import type { DataRegion } from "./api"
import { isObject, toStr } from "./util"

export interface IgnoredOption {
    name: string
    value: string
    reason: string
}

export interface AioaConfig {
    platform: string
    pluginVersion: string
    /** Live site's domain, "" when none could be found */
    website: string
    /** Where the domain came from */
    websiteSource: "" | "websiteUrl" | "siteMetadata.siteUrl"
    /** Why there is no domain: siteUrl missing, or not a public domain */
    websiteProblem: "" | "missing" | "not-public"
    /** siteMetadata.siteUrl as written, when it is not a public domain */
    siteUrl: string
    region: DataRegion
    loadStrategy: "idle" | "delay" | "head"
    delay: number
    scriptSrc: string
    widgetInDevelopment: boolean
    /** 1.0.x script options set in gatsby-config */
    legacyOptions: string[]
    ignoredOptions: IgnoredOption[]
}

const SOURCES = ["", "websiteUrl", "siteMetadata.siteUrl"] as const
const PROBLEMS = ["", "missing", "not-public"] as const
const STRATEGIES = ["idle", "delay", "head"] as const

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
    return allowed.includes(value as T) ? (value as T) : fallback
}

/** Load config.json; rejects when it is missing or is not the plugin's config */
export async function loadConfig(): Promise<AioaConfig> {
    const response = await fetch("./config.json", { cache: "no-store", headers: { Accept: "application/json" } })
    if (!response.ok) {
        throw new Error("config.json answered " + response.status)
    }
    const raw: unknown = await response.json()
    if (!isObject(raw)) {
        throw new Error("config.json is not an object")
    }
    return {
        platform: toStr(raw.platform) || "Gatsby",
        pluginVersion: toStr(raw.pluginVersion),
        website: toStr(raw.website),
        websiteSource: oneOf(raw.websiteSource, SOURCES, ""),
        websiteProblem: oneOf(raw.websiteProblem, PROBLEMS, ""),
        siteUrl: toStr(raw.siteUrl),
        region: raw.region === "eu" ? "eu" : "global",
        loadStrategy: oneOf(raw.loadStrategy, STRATEGIES, "idle"),
        delay: Number(raw.delay) || 0,
        scriptSrc: toStr(raw.scriptSrc),
        widgetInDevelopment: raw.widgetInDevelopment !== false,
        legacyOptions: Array.isArray(raw.legacyOptions) ? raw.legacyOptions.map(toStr).filter(Boolean) : [],
        ignoredOptions: Array.isArray(raw.ignoredOptions)
            ? raw.ignoredOptions.filter(isObject).map(o => ({ name: toStr(o.name), value: toStr(o.value), reason: toStr(o.reason) }))
            : [],
    }
}
