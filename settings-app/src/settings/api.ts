/**
 * ---------------------------------------------------------------------------
 * All in One Accessibility - API calls (Gatsby plugin)
 * ---------------------------------------------------------------------------
 * The route actions of the PHP / TypeScript settings page (route.php,
 * POST /route?action=...), done in the browser because the page is a static app
 * served by `gatsby develop`. Same requests, same rules, same messages as
 * src/skynet-widget.ts in the TypeScript version:
 *
 *   loadWebsite(domain, opts) fetchWidgetSettings, and registerDomain (once) for a new website
 *   getDashboardLink(domain)  Dashboard sign-in link (manage_domain from check-website)
 *   getScanDetails(domain)    Accessibility Score tab (scanner results + alt_count)
 *   saveSettings(params)      "Save Changes" (widget-setting-update-platform)
 *
 * Registration (add-user-domain) creates an account, so it only runs when the
 * caller allows it (after the admin pressed "Enable" on the settings page), only for
 * a bare hostname, and only when widget-settings has no record of the website. The
 * data region (no_required_eu) is the plugin's `region` option; no geolocation
 * service is used.
 */

import {
    AIOA_API_BASE,
    AIOA_CHECK_WEBSITE_API,
    AIOA_HTTP_TIMEOUT,
    AIOA_PLATFORM,
    AIOA_SCAN_API,
    AIOA_SCAN_LANG,
    AIOA_SCORE_LEVELS,
    AIOA_UPDATE_API,
    AIOA_WIDGET_SETTINGS_API,
} from "./config"
import {
    asList,
    base64,
    isEmpty,
    isObject,
    isValidDomain,
    type JsonObject,
    phpRound,
    storage,
    toFloat,
    toInt,
    toStr,
} from "./util"

/* =======================================================================
 * Types
 * ===================================================================== */

/** The widget-settings "Data" object, with the mobile fields on a paid plan */
export type WidgetSettings = JsonObject

export interface Ratio {
    fixed: number
    total: number
    percentage: number
}

/** What the score card shows */
export interface ScoreSummary {
    domain: string
    score: number
    level: "compliant" | "semi" | "not"
    status: string
    violations: Ratio
    alt_text: Ratio
    pages: { scanned: number; total: number }
    last_scan: string
    report_url: string
}

/** No finished scan results yet: the tab shows "Scanning in progress" */
export interface NoScan {
    no_scan: true
    in_progress: boolean
    message: string
}

/** Where the website's widget data is kept: "eu" sends no_required_eu = 0, "global" sends 1 */
export type DataRegion = "global" | "eu"

export interface LoadOptions {
    /** Register the free widget when the website has no account yet (needs the user's consent) */
    allowRegistration: boolean
    /** Data region sent with a new registration */
    region: DataRegion
}

/**
 * A load error.
 *   pending     the website was registered, its settings are not ready yet
 *   notEnabled  the website has no account, and registration was not allowed
 */
export class AioaError extends Error {
    readonly pending: boolean
    readonly notEnabled: boolean

    constructor(message: string, pending = false, notEnabled = false) {
        super(message)
        this.name = "AioaError"
        this.pending = pending
        this.notEnabled = notEnabled
    }
}

/* =======================================================================
 * Constants
 * ===================================================================== */

// Widget position for mobile (Paid Features): missing from widget-settings, see withMobileFields()
const MOBILE_FIELDS = [
    "is_mobile_position",
    "is_widget_custom_position_mobile",
    "widget_position_mobile",
    "widget_position_top_mobile",
    "widget_position_bottom_mobile",
    "widget_position_left_mobile",
    "widget_position_right_mobile",
    "widget_position_vertical_center_offset_mobile",
    "widget_position_horizontal_center_offset_mobile",
] as const

const INVALID_DOMAIN = "A valid domain is required, for example www.example.com."
const UNABLE_TO_LOAD = "Unable to load widget settings. Please try again."
const NOT_ENABLED = "This site does not have an All in One Accessibility account yet. Enable All in One Accessibility first."

const REGISTERED_KEY = "aioa-registered:"
const REGISTER_AGAIN_AFTER = 10 * 60 * 1000 // ms: no second registration of a website before this

/* =======================================================================
 * Load (fetchWidgetSettings + registerDomain)
 * ===================================================================== */

// One load per website at a time (React StrictMode runs effects twice in development)
const loading = new Map<string, Promise<WidgetSettings>>()

// Websites sent for registration while the plugin is open
const registerSent = new Set<string>()

/**
 * Load the settings of a website. A website that is not registered yet is
 * registered for the free widget first, but only with options.allowRegistration
 * (at most once, see registerWebsite). Rejects with an AioaError.
 */
export function loadWebsite(domain: string, options: LoadOptions): Promise<WidgetSettings> {
    const key = domain + "|" + (options.allowRegistration ? options.region : "read")
    let request = loading.get(key)
    if (!request) {
        request = (async () => {
            if (!isValidDomain(domain)) {
                throw new AioaError(INVALID_DOMAIN)
            }
            const data = await getSettingsData(domain)
            if (data === false) {
                throw new AioaError(UNABLE_TO_LOAD)
            }
            if (data !== null) {
                return data
            }
            if (!options.allowRegistration) {
                throw new AioaError(NOT_ENABLED, false, true)
            }
            return registerWebsite(domain, options.region)
        })().finally(() => loading.delete(key))
        loading.set(key, request)
    }
    return request
}

/** Call once the settings are shown: the website is registered, nothing left to wait for */
export function forgetRegistration(domain: string): void {
    storage.remove(REGISTERED_KEY + domain)
}

function registeredRecently(domain: string): boolean {
    const sentAt = Number(storage.get(REGISTERED_KEY + domain)) || 0
    return sentAt > 0 && Date.now() - sentAt < REGISTER_AGAIN_AFTER
}

/**
 * Register the free widget for a website and resolve with its settings.
 * Sent at most once while the plugin is open, and not again within 10 minutes
 * (localStorage "aioa-registered:<website>"), so "Try again" only loads.
 */
async function registerWebsite(domain: string, region: DataRegion): Promise<WidgetSettings> {
    if (registerSent.has(domain) || registeredRecently(domain)) {
        throw new AioaError(
            "Your website was just registered, and its settings are not ready yet. Please try again in a moment.",
            true
        )
    }
    registerSent.add(domain)
    storage.set(REGISTERED_KEY + domain, String(Date.now()))

    // Check once more: a website registered by now is only loaded, and nothing
    // is registered when the API can't be reached
    let data = await getSettingsData(domain)
    if (data === false) {
        throw new AioaError(UNABLE_TO_LOAD)
    }
    if (data === null) {
        await register(domain, region === "eu" ? "0" : "1")
        data = await waitForSettings(domain)
    }
    if (data === null) {
        throw new AioaError(
            "Your website was registered, but its settings are not ready yet. Please try again in a moment.",
            true
        )
    }
    return data
}

/**
 * Register the free widget (add-user-domain). A Gatsby site has no admin account, so
 * the plugin does not know a name or email: the website is the name and
 * no-reply@<website> the email, as in the Framer and SkynetAccessibility Scanner plugins.
 *
 * Refuses anything but a bare hostname: the account email is derived from it, so a
 * URL or an encoded value would be stored as the contact address.
 */
async function register(domain: string, noRequiredEuValue: "0" | "1"): Promise<JsonObject | null> {
    if (!isValidDomain(domain)) {
        throw new AioaError(`Refusing to register "${domain}": expected a bare hostname such as www.example.com.`)
    }
    return post(AIOA_API_BASE + "add-user-domain", {
        name: domain,
        email: "no-reply@" + domain.replace(/^www\./, ""),
        company_name: "",
        website: base64(domain),
        package_type: "free-widget",
        start_date: new Date().toISOString().slice(0, 19) + "+0000", // UTC, e.g. 2026-11-02T09:30:00+0000
        end_date: "",
        price: "",
        discount_price: "0",
        platform: AIOA_PLATFORM,
        api_key: "",
        is_trial_period: "",
        is_free_widget: "1",
        no_required_eu: noRequiredEuValue,
        bill_address: "",
        country: "",
        state: "",
        city: "",
        post_code: "",
        transaction_id: "",
        subscr_id: "",
        payment_source: "",
    })
}

/**
 * Settings of a registered website, null when it is not registered,
 * or false when the API could not be reached or did not answer with JSON.
 */
async function getSettingsData(domain: string): Promise<WidgetSettings | false | null> {
    const res = await post(AIOA_API_BASE + "widget-settings", { website_url: domain })
    if (res === null) {
        return false
    }
    const data = res.Data
    if (isEmpty(data) || !isObject(data)) {
        return null
    }
    return withMobileFields(domain, data)
}

/**
 * Add the widget position for mobile (Paid Features) to the settings of a paid plan.
 * widget-settings leaves these fields out; the widget's own settings endpoint returns
 * them. Fields widget-settings already sent win. When the call fails the settings are
 * returned as they are and the page uses its defaults.
 */
async function withMobileFields(domain: string, data: WidgetSettings): Promise<WidgetSettings> {
    if (toInt(data.is_free_widget) === 1) {
        return data
    }
    const res = await post(AIOA_WIDGET_SETTINGS_API, { website_url: domain })
    const widget = res ? res.Data : null
    if (!isObject(widget)) {
        return data
    }
    for (const field of MOBILE_FIELDS) {
        if (!Object.hasOwn(data, field) && Object.hasOwn(widget, field)) {
            data[field] = widget[field]
        }
    }
    return data
}

/** Poll for the settings of a website that was just registered (the API needs a moment to sync) */
async function waitForSettings(domain: string, attempts = 3): Promise<WidgetSettings | null> {
    for (let i = 0; i < attempts; i++) {
        await new Promise(resolve => setTimeout(resolve, 1000))
        const data = await getSettingsData(domain)
        if (data) {
            return data
        }
    }
    return null
}

/* =======================================================================
 * Dashboard link (paid plans)
 * ===================================================================== */

/** Dashboard sign-in link: "manage_domain" from check-website. Only https links. */
export async function getDashboardLink(domain: string): Promise<string> {
    if (!isValidDomain(domain)) {
        throw new AioaError(INVALID_DOMAIN)
    }
    const res = await post(AIOA_CHECK_WEBSITE_API, { domain })
    if (res === null) {
        throw new AioaError("Unable to load the dashboard link right now.")
    }
    const link = toStr(res.manage_domain)
    if (!/^https:\/\//i.test(link)) {
        throw new AioaError("No dashboard link was found for " + domain + ".")
    }
    return link
}

/* =======================================================================
 * Accessibility Score (paid plans)
 * ===================================================================== */

/**
 * Scan results of a website, trimmed to what the score card shows, with
 * Alt Text Remediated from check-website's alt_count.
 *   not scanned yet  {"Data": [], "status": 404, ...}
 *   scan running     {"Data": {...partial...}, "status": 201, ...}
 */
export async function getScanDetails(domain: string): Promise<ScoreSummary | NoScan> {
    if (!isValidDomain(domain)) {
        throw new AioaError("Enter a valid domain, for example example.com or localhost")
    }
    const res = await post(AIOA_SCAN_API, { lang_code: AIOA_SCAN_LANG, website: base64(domain) })
    if (res === null) {
        throw new AioaError("Unable to load the accessibility score right now. Please try again.")
    }

    const data = res.Data
    const inProgress = toInt(res.status) === 201
    if (inProgress || isEmpty(data) || !isObject(data)) {
        return { no_scan: true, in_progress: inProgress, message: toStr(res.msg) }
    }

    const site = await post(AIOA_CHECK_WEBSITE_API, { domain })
    return scoreSummary(data, site ? site.alt_count : null)
}

/**
 * Score card values from the scanner's "Data":
 *   score       success_percentage, rounded, 0 - 99 (100 is shown as 99)
 *   violations  fixed / total violations (summary)
 *   alt_text    images from check-website's alt_count
 *   pages       scanned / selected pages
 */
function scoreSummary(data: JsonObject, altCount: unknown): ScoreSummary {
    const score = Math.max(0, Math.min(99, phpRound(toFloat(data.success_percentage))))

    let level = AIOA_SCORE_LEVELS[AIOA_SCORE_LEVELS.length - 1]
    for (const candidate of AIOA_SCORE_LEVELS) {
        if (score >= candidate[0]) {
            level = candidate
            break
        }
    }

    // Every check: fixed by the widget, or still waiting for a manual fix (API spelling)
    const groups = isObject(data.acessibility_voilation) ? data.acessibility_voilation : {}
    const checks = [...asList(groups.voilation_remediated), ...asList(groups.require_manual_action)]

    let fixed = 0
    let total = 0
    for (const check of checks) {
        if (!isObject(check)) continue
        const checkFixed = toInt(check.total_fixed)
        fixed += checkFixed
        total += checkFixed + toInt(check.total_error)
    }

    // The summary wins when the API sends it
    const summary = data.summary
    if (isObject(summary) && summary.total_violations != null && summary.total_fixed != null) {
        fixed = toInt(summary.total_fixed)
        total = toInt(summary.total_violations)
    }

    const reportUrl = toStr(data.pdf_report_url)

    return {
        domain: toStr(data.domain),
        score,
        level: level[1],
        status: level[2],
        violations: ratio(fixed, total),
        alt_text: altText(altCount),
        pages: {
            scanned: toInt(data.total_scan_pages),
            total: toInt(data.total_selected_pages ?? data.total_pages ?? 0),
        },
        last_scan: toStr(data.last_scan),
        report_url: /^https:\/\//i.test(reportUrl) ? reportUrl : "",
    }
}

/**
 * Alt Text Remediated from check-website's alt_count. Only images with a missing alt tag
 * still need work: fixed = decorative + update alt text + other, total = fixed + missing.
 */
function altText(altCount: unknown): Ratio {
    const count = isObject(altCount) ? altCount : {}
    const images = (key: string) => Math.max(0, toInt(count[key]))
    const fixed = images("total_decorative_images") + images("total_update_alt_text") + images("total_other_images")
    return ratio(fixed, fixed + images("total_missing_alt_tag"))
}

function ratio(fixed: number, total: number): Ratio {
    return { fixed, total, percentage: total > 0 ? phpRound((fixed / total) * 100, 2) : 0 }
}

/* =======================================================================
 * Save
 * ===================================================================== */

/** "Save Changes": send the settings to widget-setting-update-platform. Rejects on a failed request. */
export async function saveSettings(params: Record<string, string | number | null>): Promise<void> {
    const body = new URLSearchParams()
    for (const [key, value] of Object.entries(params)) {
        body.append(key, value === null || value === undefined ? "" : String(value))
    }
    const res = await fetch(AIOA_UPDATE_API, { method: "POST", body, signal: timeoutSignal(AIOA_HTTP_TIMEOUT * 1000) })
    await res.text()
    if (!res.ok) {
        throw new Error("Request failed (" + res.status + ")")
    }
}

/* =======================================================================
 * HTTP
 * ===================================================================== */

/**
 * POST form fields to a URL and decode the JSON answer: the decoded object (also for
 * 4xx answers with a JSON body), or null on a network / JSON error or a timeout.
 */
async function post(url: string, fields: Record<string, string>): Promise<JsonObject | null> {
    try {
        const response = await fetch(url, {
            method: "POST",
            headers: { Accept: "application/json" },
            body: new URLSearchParams(fields),
            signal: timeoutSignal(AIOA_HTTP_TIMEOUT * 1000),
        })
        const decoded: unknown = JSON.parse(await response.text())
        return isObject(decoded) ? decoded : null
    } catch {
        return null
    }
}

/** AbortSignal that fires after ms (AbortSignal.timeout where available) */
function timeoutSignal(ms: number): AbortSignal {
    if (typeof AbortSignal.timeout === "function") {
        return AbortSignal.timeout(ms)
    }
    const controller = new AbortController()
    setTimeout(() => controller.abort(), ms)
    return controller.signal
}
