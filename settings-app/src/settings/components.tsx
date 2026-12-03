/**
 * ---------------------------------------------------------------------------
 * All in One Accessibility - shared pieces of the settings page (Gatsby plugin)
 * ---------------------------------------------------------------------------
 * Spinner, PositionGrid (desktop and mobile position), NumberField (px fields),
 * LockOverlay (free plan), Toasts and ScoreCard. Same markup and classes as the
 * partials of the PHP / TypeScript versions, so settings.css applies unchanged.
 */

import { type ReactNode, type Ref, useContext, useEffect, useRef } from "react"
import { AIOA_POSITIONS } from "./config"
import { UpgradeUrlContext } from "./upgrade"
import { blockNonDigitKeys, cssVars, slug, wholeNumberText } from "./util"

/* ---------- Spinner ---------- */

export function Spinner() {
    return <span className="aioa-spinner" aria-hidden="true" />
}

/* ---------- Icons ---------- */

export function LockIcon() {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <rect x="5" y="11" width="14" height="10" rx="2" />
            <path d="M8 11V8a4 4 0 0 1 8 0v3" />
        </svg>
    )
}

/* ---------- Position grid ---------- */

interface PositionGridProps {
    id: string
    name: string
    idPrefix: string
    legend: string
    miniLabel: string
    value: string
    onChange: (value: string) => void
    iconSrc: string
    phone?: boolean
    hidden?: boolean
}

/**
 * 3 x 3 grid of preset positions (AIOA_POSITIONS). The center cell is a mini website
 * whose icon moves to the selected position.
 */
export function PositionGrid({ id, name, idPrefix, legend, miniLabel, value, onChange, iconSrc, phone, hidden }: PositionGridProps) {
    const selected = AIOA_POSITIONS.find(p => p !== null && p[0] === value)
    const gx = selected ? selected[2] : 1
    const gy = selected ? selected[3] : 1

    return (
        <fieldset className="aioa-fieldset widget-position" id={id} hidden={hidden}>
            <legend className="visually-hidden">{legend}</legend>
            <div className="aioa-pos-grid">
                {AIOA_POSITIONS.map(pos => {
                    if (pos === null) {
                        return (
                            <div className="aioa-pos-center" aria-hidden="true" key="center">
                                <span className="aioa-mini-label">{miniLabel}</span>
                                <span className="aioa-mini-widget" style={cssVars({ "--gx": gx, "--gy": gy })}>
                                    <img className="iconimg" src={iconSrc} alt="" />
                                </span>
                            </div>
                        )
                    }
                    const [posValue, label, x, y] = pos
                    const inputId = `${idPrefix}-${slug(posValue)}`
                    return (
                        <div className="aioa-pos-option" key={posValue}>
                            <input
                                type="radio"
                                className="aioa-radio"
                                id={inputId}
                                name={name}
                                value={posValue}
                                checked={value === posValue}
                                onChange={() => onChange(posValue)}
                            />
                            <label htmlFor={inputId} className="aioa-pos-label">
                                <span className={phone ? "aioa-glyph is-phone" : "aioa-glyph"} style={cssVars({ "--gx": x, "--gy": y })} aria-hidden="true">
                                    <i />
                                </span>
                                {label}
                            </label>
                        </div>
                    )
                })}
            </div>
        </fieldset>
    )
}

/* ---------- Whole-number px field ---------- */

interface NumberFieldProps {
    id: string
    value: string
    onChange: (value: string) => void
    min: number
    max: number
    clampWhileTyping?: boolean
    invalid?: boolean
    describedBy?: string
    className?: string
    inputRef?: Ref<HTMLInputElement>
}

/**
 * Number input with a "px" suffix. Whole pixels only: ".", ",", "e", "+" and "-" can't be
 * typed and a pasted "0.500" becomes "0". With clampWhileTyping the value stays within 0 - max.
 */
export function NumberField({ id, value, onChange, min, max, clampWhileTyping, invalid, describedBy, className, inputRef }: NumberFieldProps) {
    return (
        <div className={["aioa-affix", className, invalid ? "is-invalid" : ""].filter(Boolean).join(" ")} data-for={id}>
            <input
                ref={inputRef}
                type="number"
                id={id}
                min={min}
                max={max}
                step={1}
                inputMode="numeric"
                value={value}
                aria-invalid={invalid ? "true" : "false"}
                aria-describedby={describedBy}
                onKeyDown={blockNonDigitKeys}
                onChange={e => onChange(wholeNumberText(e.target.value, clampWhileTyping ? max : undefined))}
            />
            <span className="aioa-affix-text" aria-hidden="true">
                px
            </span>
        </div>
    )
}

/* ---------- Free plan lock ---------- */

/** Centered upgrade card over a blurred paid tab (the "lock" partial) */
export function LockOverlay({ textId, center }: { textId: string; center?: boolean }) {
    const upgradeHref = useContext(UpgradeUrlContext)
    return (
        <div className={center ? "aioa-lock is-center" : "aioa-lock"}>
            <div className="aioa-lock-card" role="group" aria-labelledby={textId}>
                <span className="aioa-lock-icon" aria-hidden="true">
                    <LockIcon />
                </span>
                <p className="aioa-lock-text" id={textId}>
                    Try a 10-day free trial to view all 90+ features.
                </p>
                <a href={upgradeHref} target="_blank" rel="noopener" className="aioa-btn aioa-btn-primary">
                    Upgrade to Paid Plan
                    <span className="visually-hidden">(opens in a new tab)</span>
                </a>
            </div>
        </div>
    )
}

/**
 * A paid tab's content: blurred and inert (not focusable, not read out) with the
 * upgrade card on top while the plan is free.
 */
export function Lockable({ locked, lockId, center, children }: { locked: boolean; lockId: string; center?: boolean; children: ReactNode }) {
    return (
        <div className={locked ? "aioa-lockable is-locked" : "aioa-lockable"}>
            {children}
            {locked && <LockOverlay textId={lockId + "-text"} center={center} />}
        </div>
    )
}

/** The blurred part of a Lockable: inert while locked */
export function LockContent({ locked, className, children, ...rest }: { locked: boolean; className?: string; children: ReactNode; id?: string; "aria-hidden"?: boolean }) {
    const ref = useRef<HTMLDivElement>(null)
    useEffect(() => {
        if (ref.current) ref.current.inert = locked
    }, [locked])
    return (
        <div ref={ref} className={["aioa-lock-content", className].filter(Boolean).join(" ")} {...rest}>
            {children}
        </div>
    )
}

/* ---------- Toasts ---------- */

export interface Toast {
    id: number
    type: "success" | "error"
    title: string
    message: string
    action?: { href: string; label: string }
    leaving?: boolean
}

export function Toasts({ toasts, onClose }: { toasts: Toast[]; onClose: (id: number) => void }) {
    return (
        <div className="aioa-toasts" aria-live="polite">
            {toasts.map(t => (
                <div key={t.id} className={`aioa-toast is-${t.type}${t.leaving ? " is-leaving" : ""}`} role={t.type === "error" ? "alert" : undefined}>
                    <span className="aioa-toast-ic" aria-hidden="true">
                        {t.type === "success" ? (
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M5 12.5l4.5 4.5L19 7.5" />
                            </svg>
                        ) : (
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
                                <path d="M12 7v6M12 17v.5" />
                            </svg>
                        )}
                    </span>
                    <div className="aioa-toast-body">
                        <strong>{t.title}</strong>
                        <p>{t.message}</p>
                        {t.action && (
                            <a href={t.action.href} target="_blank" rel="noopener">
                                {t.action.label}
                            </a>
                        )}
                    </div>
                    <button type="button" className="aioa-toast-close" aria-label="Dismiss notification" onClick={() => onClose(t.id)}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
                            <path d="M6 6l12 12M18 6L6 18" />
                        </svg>
                    </button>
                </div>
            ))}
        </div>
    )
}

/* ---------- Score card ---------- */

export interface ScoreCardValues {
    level: "compliant" | "semi" | "not"
    status: string
    score: number
    violationsPct: string
    violationsCount: string
    altPct: string
    altCount: string
    pages: string
    pagesCount: string
    lastScan?: string
    reportUrl?: string
}

/** Accessibility Score card: status, score ring and three figures (the "score/card" partial) */
export function ScoreCard({ values, sample }: { values: ScoreCardValues; sample?: boolean }) {
    const stats: [string, string, string][] = [
        [values.violationsPct, values.violationsCount, "Violations Remediated"],
        [values.altPct, values.altCount, "Alt Text Remediated"],
        [values.pages, values.pagesCount, "Web Pages Scanned"],
    ]
    const label = "Accessibility score " + values.score + "%" + (!sample && values.status ? ", " + values.status : "")

    return (
        <section className="aioa-card aioa-score" data-level={values.level} aria-labelledby={sample ? undefined : "score-title"}>
            <div className="aioa-score-head">
                <h2 id={sample ? undefined : "score-title"}>Accessibility Score</h2>
                <p className="aioa-score-status">{values.status}</p>
            </div>

            <div className="aioa-score-body">
                {/* Score ring: --p is the score in percent */}
                <div className="aioa-donut" style={cssVars({ "--p": values.score })} role="img" aria-label={label}>
                    <svg viewBox="0 0 120 120" aria-hidden="true">
                        <circle className="aioa-donut-track" cx="60" cy="60" r="52" />
                        <circle className="aioa-donut-bar" cx="60" cy="60" r="52" pathLength={100} />
                    </svg>
                    <span className="aioa-donut-value" aria-hidden="true">
                        <b>{values.score}</b>
                        <small>%</small>
                    </span>
                </div>

                <div className="aioa-score-stats">
                    {stats.map(([value, count, statLabel]) => (
                        <div className="aioa-stat" key={statLabel}>
                            <p className="aioa-stat-value">{value}</p>
                            <p className="aioa-stat-label">{statLabel}</p>
                            <p className="aioa-stat-count">{count}</p>
                        </div>
                    ))}
                </div>
            </div>

            {!sample && (
                <p className="aioa-score-foot">
                    <span>{values.lastScan ? "Last scan: " + values.lastScan : ""}</span>
                    {values.reportUrl && (
                        <a href={values.reportUrl} target="_blank" rel="noopener">
                            Download PDF report<span className="visually-hidden"> (opens in a new tab)</span>
                        </a>
                    )}
                </p>
            )}
        </section>
    )
}
