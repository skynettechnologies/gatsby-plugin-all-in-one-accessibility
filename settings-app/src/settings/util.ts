/**
 * ---------------------------------------------------------------------------
 * All in One Accessibility - helpers (Gatsby plugin)
 * ---------------------------------------------------------------------------
 * Validation and conversion helpers shared by the API layer (api.ts) and the
 * settings page. Same rules as AIOA.util (assets/js/core.js) and the server's
 * API service in the PHP / TypeScript versions.
 */

import type { CSSProperties, KeyboardEvent } from "react"

/**
 * Website host: a bare domain name such as "www.example.com" or "shop.com".
 *
 * Stricter than the standalone settings page: "localhost" and IP addresses are never
 * accepted. The settings page manages the live site's domain (never the dev server's),
 * "localhost" is a registration Skynet shares between installs, and registration
 * derives the account email from this value (no-reply@<website>), so anything else
 * would be stored as an unusable contact address.
 */
export const DOMAIN_RE = /^(?=.{3,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/

/**
 * Reduce a URL to its hostname: "https://www.Example.com/shop" -> "www.example.com".
 * The page runs on the `gatsby develop` server, so the site's address always comes
 * from gatsby-config (config.json), never from window.location.
 */
export function normalizeDomain(value: unknown): string {
    return String(value ?? "")
        .trim()
        .toLowerCase()
        .replace(/^[a-z][a-z0-9+.-]*:\/\//, "") // scheme
        .replace(/[/?#].*$/, "") // path, query, hash
        .replace(/^[^@]*@/, "") // user info
        .replace(/:\d+$/, "") // port
        .replace(/^\.+|\.+$/g, "")
}

/** True for a bare hostname that may be sent to Skynet (see DOMAIN_RE) */
export function isValidDomain(domain: string): boolean {
    return DOMAIN_RE.test(domain)
}

/** "#abc" / "aabbcc" -> "AABBCC", or null when the value is not a hex color */
export function parseHex(value: unknown): string | null {
    let hex = String(value ?? "")
        .trim()
        .replace(/^#/, "")
    if (/^[0-9a-f]{3}$/i.test(hex)) {
        hex = hex
            .split("")
            .map(c => c + c)
            .join("")
    }
    return /^[0-9a-f]{6}$/i.test(hex) ? hex.toUpperCase() : null
}

/** Saved widget position -> grid value ("middel_left" in older saves -> "middle_left") */
export function positionValue(value: unknown): string {
    return String(value ?? "").replace(/^middel_/, "middle_")
}

/** Whole number from a field or API value ("40", 40.7, "0.500" -> 40, 40, 0); fallback when empty or not a number */
export function wholeNumber<T>(value: unknown, fallback: T): number | T {
    if (value === null || value === undefined || String(value).trim() === "") {
        return fallback
    }
    const number = Math.trunc(Number(value))
    return Number.isFinite(number) ? number : fallback
}

/**
 * Text of a whole-number field after the admin typed or pasted: "0.500" -> "0".
 * With max, the value is also kept between 0 and max. Empty stays empty.
 */
export function wholeNumberText(raw: string, max?: number): string {
    let number = wholeNumber(raw, null)
    if (number === null) {
        return raw.trim() === "" ? "" : raw
    }
    if (max !== undefined) {
        number = Math.min(Math.max(number, 0), max)
    }
    return String(number)
}

/** Keys a whole-number field never accepts (".", ",", "e", "+", "-") */
export function blockNonDigitKeys(event: KeyboardEvent<HTMLInputElement>): void {
    if (!event.ctrlKey && !event.metaKey && [".", ",", "e", "E", "+", "-"].includes(event.key)) {
        event.preventDefault()
    }
}

/* ---------- Conversions (API values may be numbers, numeric strings or null) ---------- */

export type JsonObject = Record<string, unknown>

export function isObject(value: unknown): value is JsonObject {
    return value !== null && typeof value === "object" && !Array.isArray(value)
}

export function toFloat(value: unknown): number {
    if (typeof value === "boolean") return value ? 1 : 0
    if (typeof value === "number") return Number.isFinite(value) ? value : 0
    if (typeof value === "string") {
        const match = /^\s*[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/.exec(value)
        return match ? parseFloat(match[0]) : 0
    }
    return 0
}

export function toInt(value: unknown): number {
    const number = toFloat(value)
    return Number.isFinite(number) ? Math.trunc(number) : 0
}

export function toStr(value: unknown): string {
    if (value === null || value === undefined || value === false || typeof value === "object") return ""
    return value === true ? "1" : String(value)
}

export function asList(value: unknown): unknown[] {
    return Array.isArray(value) ? value : []
}

/** Empty like PHP's empty(): missing, null, false, 0, "", "0", [] or {} */
export function isEmpty(value: unknown): boolean {
    if (value === null || value === undefined || value === false || value === 0 || value === "" || value === "0") {
        return true
    }
    if (typeof value === "object") return Object.keys(value).length === 0
    return false
}

/** Round half away from zero, like PHP's round() */
export function phpRound(value: number, precision = 0): number {
    const factor = 10 ** precision
    const shifted = Number((Math.abs(value) * factor).toPrecision(15))
    const result = Math.floor(shifted + 0.5) / factor
    return value < 0 ? -result : result
}

/** base64 of a UTF-8 string (domains are ASCII, but stay safe) */
export function base64(value: string): string {
    const bytes = new TextEncoder().encode(value)
    let binary = ""
    bytes.forEach(byte => {
        binary += String.fromCharCode(byte)
    })
    return btoa(binary)
}

/* ---------- Storage (never throws: storage may be blocked) ---------- */

export const storage = {
    get(key: string): string {
        try {
            return window.localStorage.getItem(key) || ""
        } catch {
            return ""
        }
    },
    set(key: string, value: string): void {
        try {
            window.localStorage.setItem(key, value)
        } catch {
            /* storage blocked */
        }
    },
    remove(key: string): void {
        try {
            window.localStorage.removeItem(key)
        } catch {
            /* storage blocked */
        }
    },
}

/* ---------- Icons ---------- */

// The 29 widget icons (aioa-icon-type-1.svg ... aioa-icon-type-29.svg), bundled by Vite
const ICON_URLS = import.meta.glob<string>("./icons/*.svg", { eager: true, query: "?url", import: "default" })

/** URL of an icon type such as "aioa-icon-type-5" (unknown types fall back to type 1) */
export function iconUrl(iconType: string): string {
    return ICON_URLS[`./icons/${iconType}.svg`] ?? ICON_URLS["./icons/aioa-icon-type-1.svg"] ?? ""
}

/** True when the icon type exists in src/settings/icons */
export function isIconType(iconType: string): boolean {
    return `./icons/${iconType}.svg` in ICON_URLS
}

/** Element id slug: "top_left" => "top-left", "aioa-extra-small-icon" => "extra-small" */
export function slug(value: string): string {
    return value.replaceAll("aioa-", "").replaceAll("-icon", "").replaceAll("_", "-")
}

/** Inline style with CSS custom properties ("--gx": 1) */
export function cssVars(vars: Record<string, string | number>): CSSProperties {
    return vars as CSSProperties
}
