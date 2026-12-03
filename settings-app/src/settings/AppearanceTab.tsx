/**
 * ---------------------------------------------------------------------------
 * Appearance Design tab (Gatsby plugin)
 * ---------------------------------------------------------------------------
 * Widget color, widget size, widget position, icon type and icon size
 * (views/partials/settings/* in the PHP / TypeScript versions).
 */

import type { RefObject } from "react"
import { AIOA_DEFAULT_COLOR, AIOA_ICON_SIZES, AIOA_ICON_TYPE_COUNT, AIOA_PRESET_COLORS } from "./config"
import { NumberField, PositionGrid } from "./components"
import { type FormState, isValidIconSize, OFFSET_MAX, POSITION_MESSAGE, SIZE_MAX, SIZE_MESSAGE, SIZE_MIN, type XDirection, type YDirection } from "./form"
import { cssVars, iconUrl, parseHex, slug } from "./util"

export interface FormApi {
    form: FormState
    update: (patch: Partial<FormState>) => void
    markDirty: () => void
}

interface AppearanceTabProps {
    api: FormApi
    colorError: boolean
    setColorError: (show: boolean) => void
    positionCheck: boolean
    sizeCheck: boolean
    refs: {
        colorcode: RefObject<HTMLInputElement>
        iconSizeCustom: RefObject<HTMLInputElement>
        xValue: RefObject<HTMLInputElement>
        yValue: RefObject<HTMLInputElement>
    }
}

// [value, id, label, css modifier, number of feature tiles in the outline]
const WIDGET_SIZES = [
    ["0", "edit-widget-size-regularsize", "Regular Size", "is-regular", 6],
    ["1", "edit-widget-size-oversize", "Oversize", "is-over", 9],
] as const

export function AppearanceTab({ api, colorError, setColorError, positionCheck, sizeCheck, refs }: AppearanceTabProps) {
    const { form, update, markDirty } = api
    const icon = iconUrl(form.iconType)

    /** Apply a color to the picker, the hex field, the presets and the previews */
    const setColor = (value: string) => {
        const hex = parseHex(value) || AIOA_DEFAULT_COLOR
        update({ color: hex, colorText: hex })
        setColorError(false)
    }

    // Shown after a save found a problem; then they follow what the admin types
    const xEmpty = positionCheck && form.xValue.trim() === ""
    const yEmpty = positionCheck && form.yValue.trim() === ""
    const positionError = xEmpty || yEmpty ? POSITION_MESSAGE : ""
    const sizeInvalid = sizeCheck && !isValidIconSize(form.iconSizeCustom)

    return (
        <>
            <div className="aioa-columns">
                {/* Widget color */}
                <section className="aioa-card" aria-labelledby="color-title">
                    <div className="aioa-card-head">
                        <div>
                            <h2 id="color-title">Widget color</h2>
                            <p className="aioa-desc">Pick a color or enter a hex code.</p>
                        </div>
                        {/* Live preview: the widget button in the chosen color and icon type */}
                        <div className="aioa-live" aria-hidden="true">
                            <span className="aioa-live-icon">
                                <img className="iconimg" src={icon} alt="" />
                            </span>
                            <span className="aioa-live-text">
                                Live
                                <br />
                                preview
                            </span>
                        </div>
                    </div>

                    <div className="aioa-color-row">
                        <input
                            type="color"
                            className="aioa-swatch"
                            id="colorpicker"
                            value={"#" + form.color.toLowerCase()}
                            aria-label="Open color picker"
                            onChange={e => setColor(e.target.value)}
                        />
                        <div className={colorError ? "aioa-affix aioa-hex is-invalid" : "aioa-affix aioa-hex"} data-for="colorcode">
                            <span className="aioa-affix-text" aria-hidden="true">
                                #
                            </span>
                            <input
                                ref={refs.colorcode}
                                type="text"
                                name="colorcode"
                                id="colorcode"
                                value={form.colorText}
                                maxLength={7}
                                spellCheck={false}
                                autoComplete="off"
                                aria-label="Hex color code"
                                aria-describedby="colorcode-hint colorcode-error"
                                aria-invalid={colorError ? "true" : "false"}
                                onChange={e => {
                                    // Only 0-9 A-F; the color applies at 6 digits
                                    const clean = e.target.value.replace(/[^0-9a-f]/gi, "").slice(0, 6).toUpperCase()
                                    if (clean.length === 6) {
                                        update({ colorText: clean, color: clean })
                                        setColorError(false)
                                    } else {
                                        update({ colorText: clean })
                                    }
                                }}
                                onBlur={() => {
                                    const hex = parseHex(form.colorText)
                                    if (hex) setColor(hex)
                                    else setColorError(true)
                                }}
                            />
                        </div>
                        <button
                            type="button"
                            className="aioa-btn"
                            onClick={() => {
                                setColor(AIOA_DEFAULT_COLOR)
                                markDirty()
                            }}
                        >
                            Reset
                        </button>
                    </div>
                    <p className="aioa-hint" id="colorcode-hint">
                        For example: FF5733
                    </p>
                    <p className="aioa-error" id="colorcode-error" hidden={!colorError}>
                        Enter a valid hex color code, for example FF5733.
                    </p>

                    <div className="aioa-presets" role="group" aria-label="Preset colors">
                        {AIOA_PRESET_COLORS.map(([hex, name]) => (
                            <button
                                key={hex}
                                type="button"
                                className="aioa-preset"
                                style={cssVars({ "--c": "#" + hex })}
                                aria-pressed={form.color === hex}
                                aria-label={name + " #" + hex}
                                title={name}
                                onClick={() => {
                                    setColor(hex)
                                    markDirty()
                                }}
                            />
                        ))}
                    </div>
                </section>

                {/* Widget size */}
                <section className="aioa-card" aria-labelledby="widget-size-title">
                    <h2 id="widget-size-title">Widget size</h2>
                    <p className="aioa-desc">Size of the panel that opens on your website.</p>

                    <fieldset className="aioa-fieldset">
                        <legend className="visually-hidden">Select widget size</legend>
                        <div className="aioa-size-options">
                            {WIDGET_SIZES.map(([value, id, label, modifier, tiles]) => (
                                <label className="aioa-choice aioa-size-choice" htmlFor={id} key={value}>
                                    {/* Outline of the open widget panel: header, feature tiles */}
                                    <span className={"aioa-panel " + modifier} aria-hidden="true">
                                        <span className="aioa-panel-head" />
                                        <span className="aioa-panel-grid">
                                            {Array.from({ length: tiles }, (_, i) => (
                                                <i key={i} />
                                            ))}
                                        </span>
                                    </span>
                                    <span className="aioa-choice-text">
                                        <input
                                            type="radio"
                                            id={id}
                                            name="widget_size"
                                            value={value}
                                            checked={form.widgetSize === value}
                                            aria-describedby={value === "1" ? "widget-size-note" : undefined}
                                            onChange={() => update({ widgetSize: value })}
                                        />
                                        {label}
                                    </span>
                                </label>
                            ))}
                        </div>
                    </fieldset>
                    <p className="aioa-hint" id="widget-size-note">
                        Oversize only works on desktop view.
                    </p>
                </section>
            </div>

            {/* Widget position */}
            <section className="aioa-card" aria-labelledby="position-title">
                <h2 id="position-title">Widget position</h2>
                <p className="aioa-desc">Where the accessibility icon appears on your website.</p>

                <label className="aioa-check">
                    <input
                        type="checkbox"
                        id="custom-position-switcher"
                        aria-controls="custom-position-controls position_html"
                        checked={form.customPosition}
                        onChange={e => update({ customPosition: e.target.checked })}
                    />
                    Set an exact position in pixels
                </label>

                <PositionGrid
                    id="position_html"
                    name="position"
                    idPrefix="edit-position"
                    legend="Widget icon position"
                    miniLabel="Your website"
                    value={form.position}
                    onChange={position => update({ position })}
                    iconSrc={icon}
                    hidden={form.customPosition}
                />

                <div className="aioa-subpanel custom-position-controls" id="custom-position-controls" hidden={!form.customPosition}>
                    <div className="aioa-offset-row">
                        <label className="aioa-label" htmlFor="custom_position_x_value">
                            Horizontal
                        </label>
                        <NumberField
                            id="custom_position_x_value"
                            inputRef={refs.xValue}
                            value={form.xValue}
                            onChange={xValue => update({ xValue })}
                            min={0}
                            max={OFFSET_MAX}
                            clampWhileTyping
                            invalid={xEmpty}
                            describedBy="pos-range-hint pos-error"
                        />
                        <select
                            className="aioa-select"
                            id="custom_position_x_dir"
                            aria-label="Horizontal direction"
                            value={form.xDirection}
                            onChange={e => update({ xDirection: e.target.value as XDirection })}
                        >
                            <option value="cust-pos-to-the-right">To the right</option>
                            <option value="cust-pos-to-the-left">To the left</option>
                        </select>
                    </div>
                    <div className="aioa-offset-row">
                        <label className="aioa-label" htmlFor="custom_position_y_value">
                            Vertical
                        </label>
                        <NumberField
                            id="custom_position_y_value"
                            inputRef={refs.yValue}
                            value={form.yValue}
                            onChange={yValue => update({ yValue })}
                            min={0}
                            max={OFFSET_MAX}
                            clampWhileTyping
                            invalid={yEmpty}
                            describedBy="pos-range-hint pos-error"
                        />
                        <select
                            className="aioa-select"
                            id="custom_position_y_dir"
                            aria-label="Vertical direction"
                            value={form.yDirection}
                            onChange={e => update({ yDirection: e.target.value as YDirection })}
                        >
                            <option value="cust-pos-to-the-lower">To the bottom</option>
                            <option value="cust-pos-to-the-upper">To the top</option>
                        </select>
                    </div>
                    <p className="aioa-hint" id="pos-range-hint">
                        0 - 250px are permitted values
                    </p>
                    <p className="aioa-error" id="pos-error" hidden={!positionError}>
                        {positionError}
                    </p>
                </div>
            </section>

            {/* Icon type */}
            <section className="aioa-card" aria-labelledby="icon-type-title">
                <h2 id="icon-type-title">Icon type</h2>
                <p className="aioa-desc">The icon visitors click to open the widget.</p>

                <fieldset className="aioa-fieldset">
                    <legend className="visually-hidden">Select icon type</legend>
                    <div className="aioa-icon-grid">
                        {Array.from({ length: AIOA_ICON_TYPE_COUNT }, (_, i) => {
                            const type = `aioa-icon-type-${i + 1}`
                            return (
                                <div className="aioa-icon-option" key={type}>
                                    <input
                                        type="radio"
                                        className="aioa-radio"
                                        id={`edit-type-${i + 1}`}
                                        name="aioa_icon_type"
                                        value={type}
                                        checked={form.iconType === type}
                                        onChange={() => update({ iconType: type })}
                                    />
                                    <label htmlFor={`edit-type-${i + 1}`} className="aioa-icon-label">
                                        <span className="aioa-icon">
                                            <img src={iconUrl(type)} alt="" width="32" height="32" loading="lazy" />
                                        </span>
                                        <span className="visually-hidden">Type {i + 1}</span>
                                    </label>
                                </div>
                            )
                        })}
                    </div>
                </fieldset>
            </section>

            {/* Icon size for desktop */}
            <section className="aioa-card" aria-labelledby="icon-size-title">
                <h2 id="icon-size-title">Icon size for desktop</h2>
                <p className="aioa-desc">Pick a preset size or set an exact size in pixels.</p>

                <label className="aioa-check">
                    <input
                        type="checkbox"
                        id="custom-size-switcher"
                        aria-controls="custom-size-controls select_icon_size"
                        checked={form.customSize}
                        onChange={e => update({ customSize: e.target.checked })}
                    />
                    Set an exact size in pixels
                </label>

                <fieldset className="aioa-fieldset widget-icon" id="select_icon_size" hidden={form.customSize}>
                    <legend className="visually-hidden">Select icon size for desktop</legend>
                    <div className="aioa-size-row">
                        {AIOA_ICON_SIZES.map(([value, label, diameter]) => (
                            <div className="aioa-icon-option" key={value}>
                                <input
                                    type="radio"
                                    className="aioa-radio"
                                    id={`edit-size-${slug(value)}`}
                                    name="aioa_icon_size"
                                    value={value}
                                    checked={form.iconSize === value}
                                    onChange={() => update({ iconSize: value })}
                                />
                                <label htmlFor={`edit-size-${slug(value)}`} className="aioa-icon-label">
                                    <span className="aioa-icon" style={cssVars({ "--d": Math.trunc(diameter) + "px" })}>
                                        <img src={icon} className="iconimg" alt="" />
                                    </span>
                                    <span className="aioa-icon-caption">{label}</span>
                                </label>
                            </div>
                        ))}
                    </div>
                </fieldset>

                <div className="aioa-subpanel custom-size-controls" id="custom-size-controls" hidden={!form.customSize}>
                    <label className="aioa-label" htmlFor="widget_icon_size_custom">
                        Exact icon size
                    </label>
                    <NumberField
                        id="widget_icon_size_custom"
                        inputRef={refs.iconSizeCustom}
                        className="aioa-size-input"
                        value={form.iconSizeCustom}
                        onChange={iconSizeCustom => update({ iconSizeCustom })}
                        min={SIZE_MIN}
                        max={SIZE_MAX}
                        invalid={sizeInvalid}
                        describedBy="size-range-hint size-error"
                    />
                    <p className="aioa-hint" id="size-range-hint">
                        {SIZE_MIN} - {SIZE_MAX}px are permitted values
                    </p>
                    <p className="aioa-error" id="size-error" hidden={!sizeInvalid}>
                        {sizeInvalid ? SIZE_MESSAGE : ""}
                    </p>
                </div>
            </section>
        </>
    )
}
