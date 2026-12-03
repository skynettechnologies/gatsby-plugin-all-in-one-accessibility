/**
 * ---------------------------------------------------------------------------
 * All in One Accessibility - settings page (Gatsby plugin)
 * ---------------------------------------------------------------------------
 * The All in One Accessibility settings page of the PHP / TypeScript versions,
 * served by `gatsby develop` at /__aioa/ for the live site's domain (config.json).
 *
 *   0. Nothing is sent before the admin agrees: the first visit shows the domain,
 *      what will be sent and to whom, and an "Enable" button (view "consent").
 *   1. Loads the website's widget settings. A website that is not registered yet
 *      is registered for the free widget first, only after "Enable", and only once
 *      (see api.ts). Later visits only load; a website that turns out to have no
 *      account goes back to "consent".
 *   2. Shows the plan banner, the tabs for the plan (Appearance Design, Paid Features,
 *      Accessibility Score) and the saved settings.
 *   3. "Save Changes" validates the form and sends it to widget-setting-update-platform.
 *
 * Browser storage (localStorage, every access wrapped in try/catch):
 *   aioa-theme                 light / dark choice of the header toggle
 *   aioa-tab-picked            the tab the admin last picked
 *   aioa-enabled:<website>     the admin pressed "Enable" for this website
 *   aioa-registered:<website>  blocks a second registration for 10 minutes (api.ts)
 */

import { type KeyboardEvent, type RefObject, useCallback, useContext, useEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { AppearanceTab, type FormApi } from "./AppearanceTab"
import { AioaError, forgetRegistration, getDashboardLink, loadWebsite, saveSettings, type WidgetSettings } from "./api"
import type { AioaConfig } from "./appConfig"
import { LockIcon, Spinner, type Toast, Toasts } from "./components"
import { AIOA_LOGO_PATH } from "./config"
import {
    buildParams,
    formFrom,
    type FormState,
    INITIAL_FORM,
    isValidIconSize,
    isValidLink,
    LINK_FIELDS,
    LINK_NAMES,
    LINK_PLACEHOLDERS,
    type LinkField,
    SIZE_MESSAGE,
    withScheme,
} from "./form"
import { PaidFeaturesTab } from "./PaidFeaturesTab"
import { ScoreTab } from "./ScoreTab"
import { cssVars, isValidDomain, normalizeDomain, parseHex, storage } from "./util"
import { UpgradeUrlContext, upgradeUrl } from "./upgrade"
import "./settings.css"

type TabName = "appearance" | "paid" | "score"
type Theme = "light" | "dark"

const TAB_KEY = "aioa-tab-picked"
const THEME_KEY = "aioa-theme"
const ENABLED_KEY = "aioa-enabled:"

const REGION_LABELS: Record<AioaConfig["region"], string> = {
    global: "Global (outside the EU)",
    eu: "European Union (EU server)",
}

const STRATEGY_LABELS: Record<AioaConfig["loadStrategy"], string> = {
    idle: "after the page is interactive (idle)",
    delay: "after a delay",
    head: "from every page's <head> (deferred)",
}

const API_HOST = "ada.skynettechnologies.us"

// Tab order per plan: a paid plan starts with Accessibility Score
const ORDER: Record<"paid" | "free", TabName[]> = {
    paid: ["score", "paid", "appearance"],
    free: ["appearance", "paid", "score"],
}
const TAB_LABELS: Record<TabName, string> = {
    appearance: "Appearance Design",
    paid: "Paid Features",
    score: "Accessibility Score",
}

const NO_LINK_ERRORS: Record<LinkField, string> = { statement_link: "", report_problem_link: "" }

let toastCounter = 0

/** Theme of the operating system / browser */
function systemTheme(): Theme {
    return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light"
}

/**
 * Whether the browser still lets the page open a tab for a click made at `clickedAt`.
 * Uses the browser's own answer where it gives one; otherwise assumes one second,
 * the shortest window browsers allow.
 */
function stillInClick(clickedAt: number): boolean {
    const activation = (navigator as Partial<Navigator>).userActivation
    return activation ? activation.isActive : Date.now() - clickedAt < 1000
}

/** A field that needs a fix before saving: where it is, and what the toast says when it is the only one */
interface Problem {
    ref: RefObject<HTMLInputElement>
    tab: TabName
    name: string
    title: string
    text: string
}

/** "A", "A and B", "A, B and C" */
function joinNames(names: string[]): string {
    return names.length > 1 ? names.slice(0, -1).join(", ") + " and " + names[names.length - 1] : names[0]
}

function isTabName(value: string): value is TabName {
    return value === "appearance" || value === "paid" || value === "score"
}

interface SettingsPageProps {
    /** The Gatsby site's domain and plugin options (config.json) */
    config: AioaConfig
}

export function SettingsPage({ config }: SettingsPageProps) {
    // Website: the live site's host from gatsby-config (a domain, never an IP address)
    const normalized = normalizeDomain(config.website)
    const activeDomain = isValidDomain(normalized) ? normalized : ""
    const region = config.region

    /**
     * Registration creates an account, so it is only allowed once the admin pressed
     * "Enable" (remembered per website). Until then, nothing is sent.
     */
    const [view, setView] = useState<"setup" | "consent" | "load" | "error" | "settings">(() =>
        !activeDomain ? "setup" : storage.get(ENABLED_KEY + activeDomain) ? "load" : "consent"
    )
    const [loadError, setLoadError] = useState({ title: "", message: "" })
    const [form, setForm] = useState<FormState>(INITIAL_FORM)
    const [isPaid, setIsPaid] = useState(false)
    const [tab, setTab] = useState<TabName>("appearance")
    const [dirty, setDirty] = useState(false)
    const [saving, setSaving] = useState(false)
    const [dashboardLink, setDashboardLink] = useState("")
    const [dashboardBusy, setDashboardBusy] = useState(false)
    const [toasts, setToasts] = useState<Toast[]>([])

    // Validation state
    const [colorError, setColorError] = useState(false)
    const [positionCheck, setPositionCheck] = useState(false)
    const [sizeCheck, setSizeCheck] = useState(false)
    const [mobileCheck, setMobileCheck] = useState(false)
    const [linkErrors, setLinkErrors] = useState(NO_LINK_ERRORS)

    // Theme: the toggle's choice, otherwise the system setting
    const [savedTheme, setSavedTheme] = useState(() => storage.get(THEME_KEY))
    const [osTheme, setOsTheme] = useState<Theme>(systemTheme)
    const theme: Theme = savedTheme === "light" || savedTheme === "dark" ? savedTheme : osTheme

    const mounted = useRef(true)
    const tabRefs = useRef<Partial<Record<TabName, HTMLButtonElement | null>>>({})
    const dashboardRequest = useRef<Promise<string> | null>(null)

    const refs = {
        colorcode: useRef<HTMLInputElement>(null),
        iconSizeCustom: useRef<HTMLInputElement>(null),
        xValue: useRef<HTMLInputElement>(null),
        yValue: useRef<HTMLInputElement>(null),
        statement_link: useRef<HTMLInputElement>(null),
        report_problem_link: useRef<HTMLInputElement>(null),
        mobileXValue: useRef<HTMLInputElement>(null),
        mobileYValue: useRef<HTMLInputElement>(null),
    }

    useEffect(() => {
        mounted.current = true
        return () => {
            mounted.current = false
        }
    }, [])

    // Follow the system setting until the admin picks a theme
    useEffect(() => {
        const sync = () => setOsTheme(systemTheme())
        const query = window.matchMedia?.("(prefers-color-scheme: dark)")
        query?.addEventListener?.("change", sync)
        return () => query?.removeEventListener?.("change", sync)
    }, [])

    // The page background follows the theme (the page is the whole document)
    useEffect(() => {
        document.documentElement.dataset.theme = theme
    }, [theme])

    /* =========================================================================
     * Toasts
     * ======================================================================= */

    const closeToast = useCallback((id: number) => {
        setToasts(list => list.map(t => (t.id === id ? { ...t, leaving: true } : t)))
        setTimeout(() => setToasts(list => list.filter(t => t.id !== id)), 200)
    }, [])

    const toast = useCallback(
        (type: Toast["type"], title: string, message: string, action?: Toast["action"]) => {
            const id = ++toastCounter
            setToasts(list => [...list, { id, type, title, message, action }])
            // Links stay longer so there is time to click them
            setTimeout(() => closeToast(id), action ? 15000 : type === "error" ? 8000 : 5000)
        },
        [closeToast]
    )

    /* =========================================================================
     * Dashboard (paid plans)
     * ======================================================================= */

    /**
     * Load the dashboard sign-in link as soon as the plan is known to be paid, so the
     * Dashboard button is a plain link by the time it is clicked. A failed load is
     * forgotten, so the next click tries again.
     */
    const loadDashboard = useCallback((): Promise<string> | null => {
        if (!activeDomain) return null
        if (!dashboardRequest.current) {
            const request = getDashboardLink(activeDomain)
            dashboardRequest.current = request
            request.then(
                link => {
                    if (mounted.current && dashboardRequest.current === request) setDashboardLink(link)
                },
                () => {
                    if (dashboardRequest.current === request) dashboardRequest.current = null
                }
            )
        }
        return dashboardRequest.current
    }, [activeDomain])

    const dashboardError = (err: unknown) => {
        const reason = err instanceof TypeError ? "Please check your connection." : (err instanceof Error && err.message) || ""
        toast("error", "Could not open the dashboard", (reason ? reason + " " : "") + "Please try again.")
    }

    /**
     * Dashboard clicked before its link arrived (or after it failed to load).
     *
     * The tab is opened with the link itself (noopener, so it has no reference back to
     * this page) once the request finishes, while the browser still counts it as part
     * of the click.
     */
    const openDashboard = () => {
        const request = loadDashboard()
        if (!request) return
        const clickedAt = Date.now()
        setDashboardBusy(true)
        request
            .then(url => {
                if (stillInClick(clickedAt)) {
                    window.open(url, "_blank", "noopener,noreferrer")
                } else {
                    // Too long after the click: the browser would block the tab
                    toast("success", "Your dashboard is ready", "It took a moment to load, so open it from here.", {
                        href: url,
                        label: "Open dashboard",
                    })
                }
            })
            .catch(dashboardError)
            .finally(() => {
                if (mounted.current) setDashboardBusy(false)
            })
    }

    /* =========================================================================
     * Load
     * ======================================================================= */

    /** Show the saved settings, the plan (banner, tab order and locks) and the site line */
    const applyResult = useCallback(
        (result: WidgetSettings) => {
            forgetRegistration(activeDomain)

            const paid = parseInt(String(result.is_free_widget), 10) !== 1
            const stored = storage.get(TAB_KEY)

            setForm(formFrom(result))
            setColorError(false)
            setPositionCheck(false)
            setSizeCheck(false)
            setMobileCheck(false)
            setLinkErrors(NO_LINK_ERRORS)
            setIsPaid(paid)
            setTab(isTabName(stored) ? stored : ORDER[paid ? "paid" : "free"][0])
            setDirty(false)
            setView("settings")

            // Paid plan: load the Dashboard link now, so the button opens it without waiting
            if (paid) loadDashboard()
        },
        [activeDomain, loadDashboard]
    )

    const showError = useCallback((message: string, title?: string) => {
        setLoadError({ title: title || "We couldn't load your widget settings", message })
        setView("error")
    }, [])

    /** True once the admin pressed "Enable" on this visit: only then may a load register the website */
    const [consented, setConsented] = useState(false)

    /** Load the settings; with allowRegistration, a website without an account is registered first */
    const loadSettings = useCallback(
        (allowRegistration: boolean) => {
            if (!activeDomain) {
                setView("setup")
                return
            }

            setView("load")
            loadWebsite(activeDomain, { allowRegistration, region })
                .then(result => {
                    if (mounted.current) applyResult(result)
                })
                .catch((err: unknown) => {
                    console.error("Error:", err)
                    if (!mounted.current) return
                    if (err instanceof AioaError && err.notEnabled) {
                        // No account (any more): ask again before anything is registered
                        storage.remove(ENABLED_KEY + activeDomain)
                        setView("consent")
                    } else if (err instanceof AioaError && err.pending) {
                        showError(err.message, "Your widget is being set up")
                    } else {
                        showError(err instanceof TypeError ? "Please check your connection and try again." : (err instanceof Error && err.message) || "Please try again.")
                    }
                })
        },
        [activeDomain, region, applyResult, showError]
    )

    // A website enabled on an earlier visit loads straight away (without registering);
    // the first visit waits for "Enable"
    useEffect(() => {
        if (activeDomain && storage.get(ENABLED_KEY + activeDomain)) loadSettings(false)
    }, [activeDomain, loadSettings])

    /** "Enable": the admin agreed to send the domain, and to create a free account if it has none */
    const enable = () => {
        storage.set(ENABLED_KEY + activeDomain, "1")
        setConsented(true)
        loadSettings(true)
    }

    /* =========================================================================
     * Tabs
     * ======================================================================= */

    const order = ORDER[isPaid ? "paid" : "free"]

    /** Show a tab chosen by the admin, and remember it for the next visit */
    const selectTab = (name: TabName, focus?: boolean) => {
        setTab(name)
        storage.set(TAB_KEY, name)
        if (focus) tabRefs.current[name]?.focus()
    }

    /** Show a tab right away (before focusing a field in it) */
    const selectTabNow = (name: TabName) => {
        flushSync(() => setTab(name))
        storage.set(TAB_KEY, name)
    }

    const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, name: TabName) => {
        const index = order.indexOf(name)
        const target = ({ ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: order.length - 1 } as Record<string, number>)[event.key]
        if (target === undefined) return
        event.preventDefault()
        selectTab(order[(target + order.length) % order.length], true)
    }

    /* =========================================================================
     * Form
     * ======================================================================= */

    const update = useCallback((patch: Partial<FormState>) => {
        setForm(current => ({ ...current, ...patch }))
        // Turning an exact position or size off clears its marks
        if (patch.customPosition === false) setPositionCheck(false)
        if (patch.customSize === false) setSizeCheck(false)
        if (patch.isMobilePosition === false || patch.customPositionMobile === false) setMobileCheck(false)
    }, [])

    const markDirty = useCallback(() => setDirty(true), [])

    const api: FormApi = { form, update, markDirty }

    /** Show an error under an invalid link (the scheme is already added); true when valid */
    const checkLink = (name: LinkField, value: string): boolean => {
        const valid = isValidLink(value)
        setLinkErrors(errors => ({
            ...errors,
            [name]: valid ? "" : "Enter a full link that starts with https://, for example " + LINK_PLACEHOLDERS[name],
        }))
        return valid
    }

    const linkPatch = (name: LinkField, value: string): Partial<FormState> =>
        name === "statement_link" ? { statement_link: value } : { report_problem_link: value }

    const onLinkBlur = (name: LinkField) => {
        const fixed = withScheme(form[name])
        if (fixed !== form[name]) update(linkPatch(name, fixed))
        checkLink(name, fixed)
    }

    const onLinkInput = (name: LinkField, value: string) => {
        update(linkPatch(name, value))
        setLinkErrors(errors => ({ ...errors, [name]: "" }))
    }

    /* =========================================================================
     * Save
     * ======================================================================= */

    const focus = (ref: RefObject<HTMLInputElement>) => ref.current?.focus()

    /**
     * Check every field before saving. Every invalid field is marked in red with its
     * message at the same time, not only the first one. Returns the problems in page
     * order (Appearance Design first), and the form with the fixes that apply anyway
     * (the hex color as 6 digits, https:// added to links).
     */
    const validate = (): { problems: Problem[]; next: FormState } => {
        const problems: Problem[] = []
        const next: FormState = { ...form }

        // Color
        const hex = parseHex(form.colorText)
        if (hex) {
            next.color = hex
            next.colorText = hex
        } else {
            setColorError(true)
            problems.push({
                ref: refs.colorcode,
                tab: "appearance",
                name: "Widget color",
                title: "Invalid color",
                text: "Enter a valid hex color code, for example FF5733.",
            })
        }

        // Exact position: an empty field is never saved as 0
        if (form.customPosition && (form.xValue.trim() === "" || form.yValue.trim() === "")) {
            setPositionCheck(true)
            problems.push({
                ref: form.xValue.trim() === "" ? refs.xValue : refs.yValue,
                tab: "appearance",
                name: "Widget position",
                title: "Position missing",
                text: 'Enter the exact position (0 - 250 px), or turn off "Set an exact position in pixels".',
            })
        }

        // Exact icon size: whole pixels, 20 - 150
        if (form.customSize && !isValidIconSize(form.iconSizeCustom)) {
            setSizeCheck(true)
            problems.push({
                ref: refs.iconSizeCustom,
                tab: "appearance",
                name: "Icon size for desktop",
                title: "Invalid icon size",
                text: SIZE_MESSAGE,
            })
        }

        // Paid Features: paid plans only
        if (isPaid) {
            const mobileExact = form.isMobilePosition && form.customPositionMobile
            if (mobileExact && (form.mobileXValue.trim() === "" || form.mobileYValue.trim() === "")) {
                setMobileCheck(true)
                problems.push({
                    ref: form.mobileXValue.trim() === "" ? refs.mobileXValue : refs.mobileYValue,
                    tab: "paid",
                    name: "Widget position for mobile (Paid Features)",
                    title: "Mobile position missing",
                    text: "Enter the exact mobile position (0 - 250 px) on the Paid Features tab.",
                })
            }

            for (const name of LINK_FIELDS) {
                next[name] = withScheme(form[name])
                if (!checkLink(name, next[name])) {
                    problems.push({
                        ref: refs[name],
                        tab: "paid",
                        name: LINK_NAMES[name] + " (Paid Features)",
                        title: "Invalid link",
                        text: "Check the links on the Paid Features tab.",
                    })
                }
            }
        }

        return { problems, next }
    }

    /** Point the admin at what needs a fix: the first problem's tab and field, and one toast for all of them */
    const report = (problems: Problem[]) => {
        const first = problems[0]
        selectTabNow(first.tab)
        focus(first.ref)
        if (problems.length === 1) {
            toast("error", first.title, first.text)
        } else {
            toast("error", "Check the fields marked in red", joinNames(problems.map(p => p.name)) + " need a fix before you can save.")
        }
    }

    const save = () => {
        const { problems, next } = validate()
        setForm(next)
        if (problems.length) {
            report(problems)
            return
        }

        setPositionCheck(false)
        setSizeCheck(false)
        setMobileCheck(false)
        setSaving(true)

        saveSettings(buildParams(next, activeDomain, isPaid))
            .then(() => {
                if (mounted.current) setDirty(false)
                toast("success", "Settings saved successfully!", "It may take a few seconds for changes to appear on your website.")
            })
            .catch((err: unknown) => {
                console.error("AJAX error:", err)
                toast("error", "Something went wrong.", "Your settings were not saved. Please try again.")
            })
            .finally(() => {
                if (mounted.current) setSaving(false)
            })
    }

    /* =========================================================================
     * Theme
     * ======================================================================= */

    const toggleTheme = () => {
        const next: Theme = theme === "dark" ? "light" : "dark"
        storage.set(THEME_KEY, next)
        setSavedTheme(next)
    }
    const themeLabel = theme === "dark" ? "Switch to light mode" : "Switch to dark mode"

    /* =========================================================================
     * Render
     * ======================================================================= */

    const showSaveBar = tab === "appearance" || (tab === "paid" && isPaid)

    return (
        <UpgradeUrlContext.Provider value={upgradeUrl({ website: activeDomain })}>
            <div id="aioa-settings" data-theme={theme} style={cssVars({ "--widget-color": "#" + form.color })}>
                <div className="aioa-page">
                    {/* Header: logo, title, theme toggle, close */}
                    <header className="aioa-header">
                        <div className="aioa-brand">
                            <svg className="aioa-logo" viewBox="0 0 81.296 81.296" aria-hidden="true" focusable="false">
                                <circle className="aioa-logo-circle" cx="40.648" cy="40.648" r="40.648" />
                                <path fill="#fff" transform="translate(6.249 6.244)" d={AIOA_LOGO_PATH} />
                            </svg>
                            <div>
                                <h1>
                                    All in One Accessibility<sup>&reg;</sup>
                                </h1>
                                <p>Powered by Skynet Technologies</p>
                            </div>
                        </div>

                        <div className="aioa-header-actions">
                            <button
                                type="button"
                                className="aioa-btn aioa-btn-icon aioa-theme-toggle"
                                data-mode={theme}
                                aria-label={themeLabel}
                                title={themeLabel}
                                onClick={toggleTheme}
                            >
                                <svg className="i-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                    <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
                                </svg>
                                <svg className="i-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                    <circle cx="12" cy="12" r="4.5" />
                                    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
                                </svg>
                            </button>
                        </div>
                    </header>

                    <main>
                        {/* gatsby-config options the plugin could not use */}
                        {config.ignoredOptions.length > 0 && (
                            <section className="aioa-card aioa-warn" aria-labelledby="ignored-title">
                                <h2 id="ignored-title">Some plugin options were ignored</h2>
                                <ul>
                                    {config.ignoredOptions.map(o => (
                                        <li key={o.name}>
                                            <code>{o.name}</code> &ldquo;{o.value}&rdquo;: {o.reason}.
                                        </li>
                                    ))}
                                </ul>
                                <p className="aioa-hint">Fix them in gatsby-config, then restart gatsby develop.</p>
                            </section>
                        )}

                        {/* No domain: how to set it */}
                        {view === "setup" && <SetupCard config={config} />}

                        {/* First visit: what "Enable" sends, and to whom */}
                        {view === "consent" && <ConsentCard config={config} domain={activeDomain} onEnable={enable} />}

                        {/* Loading */}
                        {view === "load" && (
                            <div className="aioa-loading" role="status">
                                <Spinner />
                                <span>Loading your widget settings…</span>
                            </div>
                        )}

                        {/* Error: the settings could not be loaded */}
                        {view === "error" && (
                            <section className="aioa-card aioa-error-card">
                                <h2>{loadError.title}</h2>
                                <p>{loadError.message}</p>
                                {activeDomain && (
                                    <button type="button" className="aioa-btn aioa-btn-primary" onClick={() => loadSettings(consented)}>
                                        Try again
                                    </button>
                                )}
                            </section>
                        )}

                        {/* Settings */}
                        {view === "settings" && (
                            <div id="settings_block">
                                {!isPaid && <UpgradeBanner />}

                                {isPaid && (
                                    <section className="aioa-notice" aria-labelledby="paid-title">
                                        <div className="aioa-notice-body">
                                            <p className="aioa-tag is-success">Paid plan active</p>
                                            <h2 id="paid-title">All pro features are unlocked</h2>
                                            <p>Manage features, accessibility reports and widget analytics from your dashboard.</p>
                                        </div>
                                        <div className="aioa-notice-action">
                                            {dashboardLink ? (
                                                // A real link: the browser opens the dashboard straight from the click
                                                <a href={dashboardLink} target="_blank" rel="noopener noreferrer" className="aioa-btn aioa-btn-primary">
                                                    Dashboard
                                                    <span className="visually-hidden">(opens in a new tab)</span>
                                                </a>
                                            ) : (
                                                <button
                                                    type="button"
                                                    className="aioa-btn aioa-btn-primary"
                                                    disabled={dashboardBusy}
                                                    aria-busy={dashboardBusy || undefined}
                                                    onClick={openDashboard}
                                                >
                                                    {dashboardBusy ? (
                                                        <>
                                                            <Spinner />
                                                            <span>Opening…</span>
                                                        </>
                                                    ) : (
                                                        <>
                                                            Dashboard
                                                            <span className="visually-hidden">(opens in a new tab)</span>
                                                        </>
                                                    )}
                                                </button>
                                            )}
                                        </div>
                                    </section>
                                )}

                                {/* Site line */}
                                <p className="aioa-site">
                                    <span className="aioa-site-dot" aria-hidden="true" />
                                    <span id="site-text">
                                        Widget installed on <strong>{activeDomain}</strong>
                                    </span>
                                </p>

                                {/* Tabs */}
                                <div className="aioa-tabs" role="tablist" aria-label="Settings">
                                    {order.map(name => (
                                        <button
                                            key={name}
                                            ref={el => {
                                                tabRefs.current[name] = el
                                            }}
                                            type="button"
                                            role="tab"
                                            className="aioa-tab"
                                            id={"tab-" + name}
                                            aria-controls={"panel-" + name}
                                            aria-selected={tab === name}
                                            tabIndex={tab === name ? 0 : -1}
                                            onClick={() => selectTab(name)}
                                            onKeyDown={e => onTabKeyDown(e, name)}
                                        >
                                            <span className="aioa-tab-label">{TAB_LABELS[name]}</span>
                                            {name !== "appearance" && !isPaid && (
                                                <span className="aioa-tab-lock">
                                                    <LockIcon />
                                                    <span className="visually-hidden">(paid plan)</span>
                                                </span>
                                            )}
                                        </button>
                                    ))}
                                </div>

                                <form
                                    id="widget-form"
                                    name="widget-form"
                                    className="aioa-form"
                                    noValidate
                                    onChange={markDirty}
                                    onInput={markDirty}
                                    onSubmit={e => e.preventDefault()}
                                >
                                    <div className="aioa-tabpanel" role="tabpanel" id="panel-appearance" aria-labelledby="tab-appearance" tabIndex={0} hidden={tab !== "appearance"}>
                                        <AppearanceTab api={api} colorError={colorError} setColorError={setColorError} positionCheck={positionCheck} sizeCheck={sizeCheck} refs={refs} />
                                    </div>

                                    <div className="aioa-tabpanel" role="tabpanel" id="panel-paid" aria-labelledby="tab-paid" tabIndex={0} hidden={tab !== "paid"}>
                                        <PaidFeaturesTab
                                            api={api}
                                            locked={!isPaid}
                                            linkErrors={linkErrors}
                                            onLinkBlur={onLinkBlur}
                                            onLinkInput={onLinkInput}
                                            mobileCheck={mobileCheck}
                                            refs={refs}
                                        />
                                    </div>

                                    <div className="aioa-tabpanel" role="tabpanel" id="panel-score" aria-labelledby="tab-score" tabIndex={0} hidden={tab !== "score"}>
                                        <ScoreTab domain={activeDomain} active={tab === "score"} locked={!isPaid} />
                                    </div>

                                    {/* Save bar (Appearance Design, and Paid Features on a paid plan) */}
                                    <div id="save-area" hidden={!showSaveBar}>
                                        <div className={dirty ? "aioa-savebar is-dirty" : "aioa-savebar"}>
                                            <p className="aioa-save-state">
                                                <i aria-hidden="true" />
                                                <span>{dirty ? "You have unsaved changes" : "All changes saved"}</span>
                                            </p>
                                            <button
                                                type="button"
                                                className="aioa-btn aioa-btn-primary"
                                                disabled={saving}
                                                aria-busy={saving || undefined}
                                                // Keep the focus in the field on mousedown: a blur check that shows an
                                                // error line would move this button before the click lands
                                                onMouseDown={e => e.preventDefault()}
                                                onClick={save}
                                            >
                                                {saving ? (
                                                    <>
                                                        <Spinner />
                                                        <span>Saving…</span>
                                                    </>
                                                ) : (
                                                    "Save Changes"
                                                )}
                                            </button>
                                        </div>
                                        <p className="aioa-after-note">
                                            It may take a few seconds for changes to appear on your website. If you don't see them, clear your browser cache or check in a
                                            private window.
                                        </p>
                                    </div>
                                </form>
                            </div>
                        )}
                    </main>
                </div>

                <Toasts toasts={toasts} onClose={closeToast} />
            </div>
        </UpgradeUrlContext.Provider>
    )
}

/** Free plan: purple "Upgrade to Paid Plan" banner */
function UpgradeBanner() {
    const upgradeHref = useContext(UpgradeUrlContext)
    return (
        <section className="aioa-upgrade" aria-labelledby="upgrade-title">
            {/* Large faded accessibility figure in the top right corner */}
            <svg className="aioa-upgrade-watermark" viewBox="0 0 69 69" fill="#fff" aria-hidden="true" focusable="false">
                <path d={AIOA_LOGO_PATH} />
            </svg>

            <div className="aioa-upgrade-head">
                <div className="aioa-upgrade-intro">
                    <p className="aioa-upgrade-tag">
                        <i aria-hidden="true" />
                        Free plan active
                    </p>
                    <h2 id="upgrade-title">With 24 Features</h2>
                    <p>
                        Upgrade to unlock <strong>90+ Premium Accessibility Features</strong> and make your website even more inclusive.
                    </p>
                    <ul className="aioa-upgrade-points">
                        <li>190+ Supported languages</li>
                        <li>12 Accessibility Profiles</li>
                    </ul>
                </div>
                <div className="aioa-upgrade-cta">
                    <a href={upgradeHref} target="_blank" rel="noopener" className="aioa-btn-white">
                        Upgrade to Paid Plan
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M5 12h14M13 6l6 6-6 6" />
                        </svg>
                        <span className="visually-hidden">(opens in a new tab)</span>
                    </a>
                    <small>10-day free trial &middot; Cancel anytime</small>
                </div>
            </div>

            <p className="aioa-upgrade-note">
                <b>NOTE:</b> Currently, All in One Accessibility is dedicated to enhancing accessibility specifically for websites and online stores.
            </p>
        </section>
    )
}

/** Account email used for a new free widget account (see api.ts register) */
function accountEmail(domain: string): string {
    return "no-reply@" + domain.replace(/^www\./, "")
}

/** First visit: the domain, what "Enable" sends and to whom. Nothing is sent before the click. */
function ConsentCard({ config, domain, onEnable }: { config: AioaConfig; domain: string; onEnable: () => void }) {
    const source = config.websiteSource === "websiteUrl" ? "the plugin's websiteUrl option" : "siteMetadata.siteUrl"
    const timing = STRATEGY_LABELS[config.loadStrategy] + (config.loadStrategy === "delay" ? ` of ${config.delay} ms` : "")
    return (
        <section className="aioa-card aioa-consent" aria-labelledby="consent-title">
            <h2 id="consent-title">Enable All in One Accessibility</h2>
            <p className="aioa-desc">
                All in One Accessibility works per domain. Enabling links your live site&rsquo;s domain to its All in One Accessibility account, so you can
                manage the widget from this page.
            </p>

            <dl className="aioa-facts">
                <div>
                    <dt>Website</dt>
                    <dd>
                        <strong>{domain}</strong>
                        <span className="aioa-hint">From {source} in gatsby-config.</span>
                    </dd>
                </div>
                <div>
                    <dt>Data region</dt>
                    <dd>
                        {REGION_LABELS[config.region]}
                        <span className="aioa-hint">The plugin&rsquo;s region option. It decides which server the widget is served from.</span>
                    </dd>
                </div>
                <div>
                    <dt>Widget script</dt>
                    <dd>
                        <code className="aioa-code">{config.scriptSrc}</code>
                        <span className="aioa-hint">Added to your site by the plugin, loaded {timing}.</span>
                    </dd>
                </div>
            </dl>

            <p>
                <strong>Enable</strong> does one thing:
            </p>
            <ul className="aioa-list">
                <li>
                    It sends <strong>{domain}</strong> to <code>{API_HOST}</code> to look up its All in One Accessibility account, and creates a free widget
                    account only if the domain has none (name: <code>{domain}</code>, email: <code>{accountEmail(domain)}</code>). No page content, visitor
                    data or other project data is sent.
                </li>
            </ul>
            <p className="aioa-hint">It changes nothing in your Gatsby project.</p>

            <div className="aioa-actions">
                <button type="button" className="aioa-btn aioa-btn-primary" onClick={onEnable}>
                    Enable
                </button>
            </div>

            <p className="aioa-hint">
                Not your live site&rsquo;s domain? Set <code>siteMetadata.siteUrl</code> or the plugin&rsquo;s <code>websiteUrl</code> option in gatsby-config,
                restart <code>gatsby develop</code> and reload this page.
            </p>
        </section>
    )
}

const SETUP_SNIPPET = `// gatsby-config.js
module.exports = {
  siteMetadata: {
    siteUrl: "https://www.example.com",
  },
  plugins: [
    {
      resolve: "gatsby-plugin-all-in-one-accessibility",
      options: {
        // Only needed when siteUrl is not your live domain
        // websiteUrl: "www.example.com",
      },
    },
  ],
}`

/** No usable domain in gatsby-config: what is wrong and how to fix it */
function SetupCard({ config }: { config: AioaConfig }) {
    const ignoredWebsite = config.ignoredOptions.some(o => o.name === "websiteUrl")
    let problem = "gatsby-config has no siteMetadata.siteUrl, and the plugin's websiteUrl option is not set."
    if (config.websiteProblem === "not-public") {
        problem = `siteMetadata.siteUrl is "${config.siteUrl}", which is not a public domain (localhost and IP addresses can't be used).`
    }
    if (ignoredWebsite) {
        problem = "The plugin's websiteUrl option is not a public domain. " + problem
    }
    return (
        <section className="aioa-card aioa-setup" aria-labelledby="setup-title">
            <h2 id="setup-title">Your live site&rsquo;s domain is needed</h2>
            <p className="aioa-desc">
                All in One Accessibility works per domain, and these settings are for your live site, not this development server. {problem}
            </p>
            <pre className="aioa-pre">
                <code>{SETUP_SNIPPET}</code>
            </pre>
            <p className="aioa-hint">
                Then restart <code>gatsby develop</code> and reload this page. Nothing has been sent anywhere.
            </p>
        </section>
    )
}
