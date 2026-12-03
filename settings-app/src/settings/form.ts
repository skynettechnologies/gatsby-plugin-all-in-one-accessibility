/**
 * ---------------------------------------------------------------------------
 * All in One Accessibility - settings form model (Gatsby plugin)
 * ---------------------------------------------------------------------------
 * The form of the settings page as one state object, and the conversions:
 *   formFrom(result)                  saved settings -> form (settingsFrom + fill, paid fill)
 *   buildParams(form, domain, paid)   form -> widget-setting-update-platform fields (collect)
 * Validation, focus and toasts live in SettingsPage.tsx.
 */

import { AIOA_DEFAULT_COLOR, AIOA_DEFAULTS, AIOA_ICON_SIZES, AIOA_POSITIONS } from "./config"
import { isIconType, parseHex, positionValue, wholeNumber } from "./util"

export type XDirection = "cust-pos-to-the-right" | "cust-pos-to-the-left"
export type YDirection = "cust-pos-to-the-lower" | "cust-pos-to-the-upper"
export type MobileXDirection = "left" | "right" | "center"
export type MobileYDirection = "top" | "bottom"

export const OFFSET_MAX = 250
export const SIZE_MIN = 20
export const SIZE_MAX = 150
export const SIZE_MESSAGE = `Enter an exact icon size from ${SIZE_MIN} to ${SIZE_MAX} px.`
export const POSITION_MESSAGE = "Enter a horizontal and a vertical position from 0 to 250 px."

export const LINK_FIELDS = ["statement_link", "report_problem_link"] as const
export type LinkField = (typeof LINK_FIELDS)[number]
export const LINK_PLACEHOLDERS: Record<LinkField, string> = {
    statement_link: "https://www.yourwebsite.com/accessibility-statement",
    report_problem_link: "https://www.yourwebsite.com/report-a-problem",
}
export const LINK_NAMES: Record<LinkField, string> = {
    statement_link: "Accessibility statement link",
    report_problem_link: "Report a problem link",
}

/** Exact icon size: a whole number from 20 to 150 px */
export function isValidIconSize(value: string): boolean {
    const size = wholeNumber(value, null)
    return size !== null && size >= SIZE_MIN && size <= SIZE_MAX
}

export interface FormState {
    /* Appearance Design */
    colorText: string // hex field as typed (no "#")
    color: string // applied color: 6 hex digits, upper case
    widgetSize: string // "0" regular, "1" oversize
    position: string
    customPosition: boolean
    xValue: string
    xDirection: XDirection
    yValue: string
    yDirection: YDirection
    iconType: string
    iconSize: string
    customSize: boolean
    iconSizeCustom: string

    /* Paid Features */
    statement_link: string
    report_problem_link: string
    widgetLeavePage: boolean
    isSoundDisabled: boolean
    isMobilePosition: boolean
    customPositionMobile: boolean
    positionMobile: string
    mobileXValue: string
    mobileXDirection: MobileXDirection
    mobileYValue: string
    mobileYDirection: MobileYDirection
}

export const INITIAL_FORM: FormState = {
    colorText: AIOA_DEFAULT_COLOR,
    color: AIOA_DEFAULT_COLOR,
    widgetSize: AIOA_DEFAULTS.widget_size,
    position: AIOA_DEFAULTS.widget_position,
    customPosition: false,
    xValue: "0",
    xDirection: "cust-pos-to-the-right",
    yValue: "0",
    yDirection: "cust-pos-to-the-lower",
    iconType: AIOA_DEFAULTS.widget_icon_type,
    iconSize: AIOA_DEFAULTS.widget_icon_size,
    customSize: false,
    iconSizeCustom: "",

    statement_link: "",
    report_problem_link: "",
    widgetLeavePage: false,
    isSoundDisabled: false,
    isMobilePosition: false,
    customPositionMobile: false,
    positionMobile: "bottom_right",
    mobileXValue: "0",
    mobileXDirection: "right",
    mobileYValue: "0",
    mobileYDirection: "bottom",
}

const POSITION_VALUES = AIOA_POSITIONS.filter(p => p !== null).map(p => p[0])
const ICON_SIZE_VALUES = AIOA_ICON_SIZES.map(s => s[0])

const isSet = (value: unknown) => value !== null && value !== undefined && value !== ""
const isOn = (value: unknown) => Number(value) === 1
const num = (value: unknown) => wholeNumber(value, 0)
const clampOffset = (value: unknown) => String(Math.min(Math.max(num(value), 0), OFFSET_MAX))

/** Grid value of a saved position, or the fallback when it is not one of the 8 positions */
export function gridPosition(value: unknown, fallback: string): string {
    const position = positionValue(value)
    return POSITION_VALUES.includes(position) ? position : fallback
}

/** Saved settings (widget-settings "Data") -> form. Anything missing falls back to the defaults. */
export function formFrom(result: Record<string, unknown>): FormState {
    const r = result || {}
    const color = parseHex(r.widget_color_code || AIOA_DEFAULTS.widget_color_code) || AIOA_DEFAULT_COLOR
    const iconType = String(r.widget_icon_type || AIOA_DEFAULTS.widget_icon_type)
    const iconSize = String(r.widget_icon_size || AIOA_DEFAULTS.widget_icon_size)
    const widgetSize = String(r.widget_size || AIOA_DEFAULTS.widget_size)

    // Exact horizontal offset: right wins over left; vertical: bottom wins over top
    const right = num(r.widget_position_right)
    const left = num(r.widget_position_left)
    const bottom = num(r.widget_position_bottom)
    const top = num(r.widget_position_top)

    const form: FormState = {
        ...INITIAL_FORM,
        colorText: color,
        color,
        widgetSize: widgetSize === "1" ? "1" : "0",
        position: gridPosition(r.widget_position, AIOA_DEFAULTS.widget_position),
        customPosition: isOn(r.is_widget_custom_position),
        xValue: String(right > 0 ? right : left > 0 ? left : 0),
        xDirection: right > 0 || !(left > 0) ? "cust-pos-to-the-right" : "cust-pos-to-the-left",
        yValue: String(bottom > 0 ? bottom : top > 0 ? top : 0),
        yDirection: bottom > 0 || !(top > 0) ? "cust-pos-to-the-lower" : "cust-pos-to-the-upper",
        iconType: isIconType(iconType) ? iconType : AIOA_DEFAULTS.widget_icon_type,
        iconSize: ICON_SIZE_VALUES.includes(iconSize) ? iconSize : AIOA_DEFAULTS.widget_icon_size,
        customSize: isOn(r.is_widget_custom_size),
        iconSizeCustom: String(wholeNumber(r.widget_icon_size_custom, "") || ""),

        statement_link: typeof r.statement_link === "string" ? r.statement_link : "",
        report_problem_link: typeof r.report_problem_link === "string" ? r.report_problem_link : "",
        widgetLeavePage: isOn(r.widget_leave_page),
        isSoundDisabled: isOn(r.is_sound_disabled),
        isMobilePosition: isOn(r.is_mobile_position),
        customPositionMobile: isOn(r.is_widget_custom_position_mobile),
        positionMobile: gridPosition(r.widget_position_mobile, "bottom_right"),
    }

    // Mobile horizontal: center offset first, then right wins over left
    if (isSet(r.widget_position_horizontal_center_offset_mobile)) {
        form.mobileXDirection = "center"
        form.mobileXValue = clampOffset(r.widget_position_horizontal_center_offset_mobile)
    } else if (num(r.widget_position_left_mobile) > 0 && !(num(r.widget_position_right_mobile) > 0)) {
        form.mobileXDirection = "left"
        form.mobileXValue = clampOffset(r.widget_position_left_mobile)
    } else {
        form.mobileXDirection = "right"
        form.mobileXValue = clampOffset(r.widget_position_right_mobile)
    }

    // Mobile vertical: bottom wins over top
    if (num(r.widget_position_top_mobile) > 0 && !(num(r.widget_position_bottom_mobile) > 0)) {
        form.mobileYDirection = "top"
        form.mobileYValue = clampOffset(r.widget_position_top_mobile)
    } else {
        form.mobileYDirection = "bottom"
        form.mobileYValue = clampOffset(r.widget_position_bottom_mobile)
    }

    return form
}

/** Fields of widget-setting-update-platform. Only the chosen direction of each axis is sent. */
export function buildParams(form: FormState, domain: string, isPaid: boolean): Record<string, string | number | null> {
    const x = wholeNumber(form.xValue, 0)
    const y = wholeNumber(form.yValue, 0)

    const params: Record<string, string | number | null> = {
        u: domain,
        widget_position: form.position,
        is_widget_custom_position: form.customPosition ? 1 : 0,
        is_widget_custom_size: form.customSize ? 1 : 0,
        widget_color_code: "#" + form.color,
        widget_icon_type: form.iconType,
        widget_icon_size: form.iconSize,
        widget_size: form.widgetSize,
        widget_icon_size_custom: String(wholeNumber(form.iconSizeCustom, "")),
        widget_position_right: form.xDirection === "cust-pos-to-the-right" ? x : null,
        widget_position_left: form.xDirection === "cust-pos-to-the-left" ? x : null,
        widget_position_top: form.yDirection === "cust-pos-to-the-upper" ? y : null,
        widget_position_bottom: form.yDirection === "cust-pos-to-the-lower" ? y : null,
    }

    // Paid Features: paid plans only
    if (isPaid) {
        const mx = wholeNumber(form.mobileXValue, 0)
        const my = wholeNumber(form.mobileYValue, 0)
        Object.assign(params, {
            statement_link: form.statement_link,
            report_problem_link: form.report_problem_link,
            widget_leave_page: form.widgetLeavePage ? 1 : 0,
            is_sound_disabled: form.isSoundDisabled ? 1 : 0,
            is_mobile_position: form.isMobilePosition ? 1 : 0,
            is_widget_custom_position_mobile: form.customPositionMobile ? 1 : 0,
            widget_position_mobile: form.positionMobile,
            widget_position_right_mobile: form.mobileXDirection === "right" ? mx : "",
            widget_position_left_mobile: form.mobileXDirection === "left" ? mx : "",
            widget_position_horizontal_center_offset_mobile: form.mobileXDirection === "center" ? mx : "",
            widget_position_bottom_mobile: form.mobileYDirection === "bottom" ? my : "",
            widget_position_top_mobile: form.mobileYDirection === "top" ? my : "",
            widget_position_vertical_center_offset_mobile: "", // no vertical center option: always cleared
        })
    }

    return params
}

/* ---------- Links (Paid Features) ---------- */

/** "www.example.com/page" -> "https://www.example.com/page" (links typed without a scheme) */
export function withScheme(value: string): string {
    const text = String(value || "").trim()
    if (text && !/^[a-z][a-z0-9+.-]*:/i.test(text) && /^[^\s/]+\.[^\s/]+/.test(text)) {
        return "https://" + text
    }
    return text
}

/** Empty, or an http(s) link to a real domain */
export function isValidLink(value: string): boolean {
    if (!value) return true
    try {
        const url = new URL(value)
        return (url.protocol === "https:" || url.protocol === "http:") && url.hostname.includes(".")
    } catch {
        return false
    }
}
