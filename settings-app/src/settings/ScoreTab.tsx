/**
 * ---------------------------------------------------------------------------
 * Accessibility Score tab (Gatsby plugin)
 * ---------------------------------------------------------------------------
 * Paid plan: the scan results load the first time the tab opens and show as
 * loading, error, "Scanning in progress" (no results yet) or the score card.
 * Free plan: a sample card, blurred, under the upgrade card. Nothing is requested.
 * (views/partials/accessibility-score + assets/js/score.js in the PHP / TypeScript versions)
 */

import { useCallback, useEffect, useRef, useState } from "react"
import { getScanDetails, type ScoreSummary } from "./api"
import { Lockable, LockContent, ScoreCard, type ScoreCardValues, Spinner } from "./components"

type View = { kind: "idle" } | { kind: "loading" } | { kind: "error"; message: string } | { kind: "empty" } | { kind: "card"; values: ScoreCardValues }

const LEVELS = ["compliant", "semi", "not"] as const

// Example values behind the free plan blur
const SAMPLE_SCORE: ScoreCardValues = {
    level: "compliant",
    status: "Compliant",
    score: 98,
    violationsPct: "86.36%",
    violationsCount: "38 / 44",
    altPct: "0%",
    altCount: "0 / 0",
    pages: "13",
    pagesCount: "13 / 13",
}

/** 96.15 -> "96.15%", 100 -> "100%" */
function percent(value: unknown): string {
    return Math.round((Number(value) || 0) * 100) / 100 + "%"
}

/** "2026-06-27 05:24:30" (UTC) -> "Jun 27, 2026" */
function formatDate(value: string): string {
    const date = new Date(String(value).replace(" ", "T") + "Z")
    return isNaN(date.getTime()) ? "" : date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })
}

function num(value: unknown): number {
    return Number(value) || 0
}

/** fetchScanDetails summary -> score card values */
function cardValues(summary: ScoreSummary): ScoreCardValues {
    const score = Math.max(0, Math.min(99, Math.round(Number(summary.score) || 0)))
    const violations = summary.violations || {}
    const altText = summary.alt_text || {}
    const pages = summary.pages || {}
    return {
        level: LEVELS.includes(summary.level) ? summary.level : "not",
        status: summary.status || "",
        score,
        violationsPct: percent(violations.percentage),
        violationsCount: num(violations.fixed) + " / " + num(violations.total),
        altPct: percent(altText.percentage),
        altCount: num(altText.fixed) + " / " + num(altText.total),
        pages: String(num(pages.scanned)),
        pagesCount: num(pages.scanned) + " / " + num(pages.total),
        lastScan: formatDate(summary.last_scan),
        reportUrl: /^https:\/\//i.test(summary.report_url || "") ? summary.report_url : "",
    }
}

export function ScoreTab({ domain, active, locked }: { domain: string; active: boolean; locked: boolean }) {
    const [view, setView] = useState<View>({ kind: "idle" })
    const loaded = useRef(false) // the score is shown or loading
    const mounted = useRef(true)

    useEffect(() => {
        mounted.current = true
        return () => {
            mounted.current = false
        }
    }, [])

    /** Load the score (once, unless forced by Try again) */
    const load = useCallback(
        (force: boolean) => {
            if (locked || (loaded.current && !force)) return
            loaded.current = true
            setView({ kind: "loading" })

            getScanDetails(domain)
                .then(result => {
                    if (!mounted.current) return
                    if ("no_scan" in result) {
                        setView({ kind: "empty" }) // not scanned yet, or the scan is still running
                    } else {
                        setView({ kind: "card", values: cardValues(result) })
                    }
                })
                .catch((err: unknown) => {
                    loaded.current = false // try again the next time the tab opens
                    if (!mounted.current) return
                    const message =
                        err instanceof TypeError ? "Please check your connection and try again." : (err instanceof Error && err.message) || "Please try again."
                    setView({ kind: "error", message })
                })
        },
        [domain, locked]
    )

    useEffect(() => {
        if (active) load(false)
    }, [active, load])

    return (
        <Lockable locked={locked} lockId="score-lock" center>
            {locked ? (
                /* Free plan: example card behind the blur */
                <LockContent locked aria-hidden>
                    <ScoreCard values={SAMPLE_SCORE} sample />
                </LockContent>
            ) : (
                <div id="score-live">
                    {view.kind === "loading" && (
                        <div className="aioa-loading aioa-card" role="status">
                            <Spinner />
                            <span>Loading your accessibility score…</span>
                        </div>
                    )}

                    {view.kind === "error" && (
                        <section className="aioa-card aioa-error-card">
                            <h2>We couldn't load your accessibility score</h2>
                            <p>{view.message}</p>
                            <button type="button" className="aioa-btn aioa-btn-primary" onClick={() => load(true)}>
                                Try again
                            </button>
                        </section>
                    )}

                    {view.kind === "empty" && (
                        <section className="aioa-card aioa-error-card">
                            <h2>Scanning in progress</h2>
                            <p>
                                Website scanning is in progress. It may take a few days, depending on the number of web pages and other factors. Once it is
                                complete, the system will send a confirmation to your registered email.
                            </p>
                        </section>
                    )}

                    {view.kind === "card" && <ScoreCard values={view.values} />}
                </div>
            )}
        </Lockable>
    )
}
