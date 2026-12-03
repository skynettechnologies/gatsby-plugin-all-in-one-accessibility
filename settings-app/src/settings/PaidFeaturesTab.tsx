/**
 * ---------------------------------------------------------------------------
 * Paid Features tab (Gatsby plugin)
 * ---------------------------------------------------------------------------
 * Widget position for mobile, the two custom links and the two switches
 * (views/partials/paid-features + paid/* in the PHP / TypeScript versions).
 * Free plan: blurred and inert under the upgrade card.
 */

import type { ReactNode, RefObject } from "react"
import type { FormApi } from "./AppearanceTab"
import { Lockable, LockContent, NumberField, PositionGrid } from "./components"
import { LINK_PLACEHOLDERS, type LinkField, type MobileXDirection, type MobileYDirection, OFFSET_MAX, POSITION_MESSAGE } from "./form"
import { iconUrl } from "./util"

interface PaidFeaturesTabProps {
    api: FormApi
    locked: boolean
    linkErrors: Record<LinkField, string>
    onLinkBlur: (name: LinkField) => void
    onLinkInput: (name: LinkField, value: string) => void
    mobileCheck: boolean
    refs: {
        statement_link: RefObject<HTMLInputElement>
        report_problem_link: RefObject<HTMLInputElement>
        mobileXValue: RefObject<HTMLInputElement>
        mobileYValue: RefObject<HTMLInputElement>
    }
}

// [field name, title, icon]
const LINKS: [LinkField, string, ReactNode][] = [
    [
        "statement_link",
        "Enter custom accessibility statement link",
        <>
            <path d="M9 7h8M9 12h8M9 17h8" />
            <circle cx="5.5" cy="7" r=".6" fill="currentColor" />
            <circle cx="5.5" cy="12" r=".6" fill="currentColor" />
            <circle cx="5.5" cy="17" r=".6" fill="currentColor" />
        </>,
    ],
    [
        "report_problem_link",
        "Enter custom report a problem link",
        <>
            <path d="M12 4l9 16H3z" />
            <path d="M12 10v4M12 17v.5" />
        </>,
    ],
]

export function PaidFeaturesTab({ api, locked, linkErrors, onLinkBlur, onLinkInput, mobileCheck, refs }: PaidFeaturesTabProps) {
    const { form, update } = api

    const mobileExact = form.isMobilePosition && form.customPositionMobile
    const xEmpty = mobileCheck && mobileExact && form.mobileXValue.trim() === ""
    const yEmpty = mobileCheck && mobileExact && form.mobileYValue.trim() === ""
    const mobileError = xEmpty || yEmpty ? POSITION_MESSAGE : ""

    return (
        <Lockable locked={locked} lockId="paid-lock">
            <LockContent locked={locked} className="aioa-stack">
                {/* Widget position for mobile */}
                <section className="aioa-card" aria-labelledby="mobile-position-title">
                    <div className="aioa-switch-head">
                        <input
                            type="checkbox"
                            role="switch"
                            className="aioa-switch"
                            id="is_mobile_position"
                            name="is_mobile_position"
                            value="1"
                            aria-controls="mobile-position-body"
                            checked={form.isMobilePosition}
                            onChange={e => update({ isMobilePosition: e.target.checked })}
                        />
                        <h2 id="mobile-position-title">
                            <label htmlFor="is_mobile_position">Widget position for mobile</label>
                        </h2>
                    </div>

                    <div id="mobile-position-body" hidden={!form.isMobilePosition}>
                        <label className="aioa-check">
                            <input
                                type="checkbox"
                                id="custom-position-mobile-switcher"
                                aria-controls="mobile-custom mobile-preset"
                                checked={form.customPositionMobile}
                                onChange={e => update({ customPositionMobile: e.target.checked })}
                            />
                            Set an exact position in pixels
                        </label>

                        <PositionGrid
                            id="mobile-preset"
                            name="position_mobile"
                            idPrefix="mobile-position"
                            legend="Widget icon position on mobile"
                            miniLabel="Mobile view"
                            value={form.positionMobile}
                            onChange={positionMobile => update({ positionMobile })}
                            iconSrc={iconUrl(form.iconType)}
                            phone
                            hidden={form.customPositionMobile}
                        />

                        <div className="aioa-subpanel" id="mobile-custom" hidden={!form.customPositionMobile}>
                            <div className="aioa-offset-row">
                                <label className="aioa-label" htmlFor="mobile_x_value">
                                    Horizontal
                                </label>
                                <NumberField
                                    id="mobile_x_value"
                                    inputRef={refs.mobileXValue}
                                    value={form.mobileXValue}
                                    onChange={mobileXValue => update({ mobileXValue })}
                                    min={0}
                                    max={OFFSET_MAX}
                                    clampWhileTyping
                                    invalid={xEmpty}
                                    describedBy="mobile-range-hint mobile-pos-error"
                                />
                                <select
                                    className="aioa-select"
                                    id="mobile_x_dir"
                                    aria-label="Horizontal direction (mobile)"
                                    value={form.mobileXDirection}
                                    onChange={e => update({ mobileXDirection: e.target.value as MobileXDirection })}
                                >
                                    <option value="left">To the left</option>
                                    <option value="right">To the right</option>
                                    <option value="center">Center</option>
                                </select>
                            </div>
                            <div className="aioa-offset-row">
                                <label className="aioa-label" htmlFor="mobile_y_value">
                                    Vertical
                                </label>
                                <NumberField
                                    id="mobile_y_value"
                                    inputRef={refs.mobileYValue}
                                    value={form.mobileYValue}
                                    onChange={mobileYValue => update({ mobileYValue })}
                                    min={0}
                                    max={OFFSET_MAX}
                                    clampWhileTyping
                                    invalid={yEmpty}
                                    describedBy="mobile-range-hint mobile-pos-error"
                                />
                                <select
                                    className="aioa-select"
                                    id="mobile_y_dir"
                                    aria-label="Vertical direction (mobile)"
                                    value={form.mobileYDirection}
                                    onChange={e => update({ mobileYDirection: e.target.value as MobileYDirection })}
                                >
                                    <option value="top">To the top</option>
                                    <option value="bottom">To the bottom</option>
                                </select>
                            </div>
                            <p className="aioa-hint" id="mobile-range-hint">
                                0 - 250px are permitted values
                            </p>
                            <p className="aioa-error" id="mobile-pos-error" hidden={!mobileError}>
                                {mobileError}
                            </p>
                        </div>
                    </div>
                </section>

                {/* Custom links shown in the widget: empty, or a full http(s) link */}
                {LINKS.map(([name, title, iconPaths]) => (
                    <section className="aioa-card" aria-labelledby={name + "-title"} key={name}>
                        <h2 className="aioa-feature-title" id={name + "-title"}>
                            <span className="aioa-feature-icon" aria-hidden="true">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                    {iconPaths}
                                </svg>
                            </span>
                            <label htmlFor={name}>{title}</label>
                        </h2>
                        <div className={linkErrors[name] ? "aioa-affix aioa-link-input is-invalid" : "aioa-affix aioa-link-input"} data-for={name}>
                            <span className="aioa-affix-icon" aria-hidden="true">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
                                    <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
                                </svg>
                            </span>
                            <input
                                ref={refs[name]}
                                type="url"
                                id={name}
                                name={name}
                                inputMode="url"
                                autoComplete="off"
                                spellCheck={false}
                                placeholder={LINK_PLACEHOLDERS[name]}
                                aria-describedby={name + "-error"}
                                aria-invalid={linkErrors[name] ? "true" : "false"}
                                value={form[name]}
                                onChange={e => onLinkInput(name, e.target.value)}
                                onBlur={() => onLinkBlur(name)}
                            />
                        </div>
                        <p className="aioa-error" id={name + "-error"} hidden={!linkErrors[name]}>
                            {linkErrors[name]}
                        </p>
                    </section>
                ))}

                {/* Widget behavior switches (sent as 1 / 0) */}
                <div className="aioa-pair">
                    <label className="aioa-card aioa-toggle-card" htmlFor="widget_leave_page">
                        <input
                            type="checkbox"
                            role="switch"
                            className="aioa-switch"
                            id="widget_leave_page"
                            name="widget_leave_page"
                            value="1"
                            checked={form.widgetLeavePage}
                            onChange={e => update({ widgetLeavePage: e.target.checked })}
                        />
                        <span>Enable External Link Navigation On Widget</span>
                    </label>
                    <label className="aioa-card aioa-toggle-card" htmlFor="is_sound_disabled">
                        <input
                            type="checkbox"
                            role="switch"
                            className="aioa-switch"
                            id="is_sound_disabled"
                            name="is_sound_disabled"
                            value="1"
                            checked={form.isSoundDisabled}
                            onChange={e => update({ isSoundDisabled: e.target.checked })}
                        />
                        <span>Disable Open Close sound on Widget</span>
                    </label>
                </div>
            </LockContent>
        </Lockable>
    )
}
