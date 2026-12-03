/**
 * ---------------------------------------------------------------------------
 * All in One Accessibility - "Upgrade to Paid Plan" link (Gatsby plugin)
 * ---------------------------------------------------------------------------
 * The trial form at AIOA_UPGRADE_URL fills itself in from the link, for example
 *   …/trial-subscription?website=example.com&first_name=Jane&last_name=Doe
 * (upgradeLinks in assets/js/plan.js of the PHP / TypeScript versions).
 *
 *   website     the website the settings are for
 *   first_name  the first word of the admin's name
 *   last_name   the rest of the name
 *
 * Empty values are left out. A Gatsby site has no admin account, so the Gatsby
 * settings page sends only the website; the trial form asks for the rest.
 */

import { createContext } from "react"
import { AIOA_UPGRADE_URL } from "./config"

export interface UpgradeDetails {
    website?: string
    name?: string
}

export function upgradeUrl({ website = "", name = "" }: UpgradeDetails): string {
    const words = name.trim().split(/\s+/).filter(Boolean)
    const query = [
        ["website", website.trim()],
        ["first_name", words[0] || ""],
        ["last_name", words.slice(1).join(" ")],
    ]
        .filter(([, value]) => value !== "")
        .map(([key, value]) => key + "=" + encodeURIComponent(value))
        .join("&")
    return query ? AIOA_UPGRADE_URL + (AIOA_UPGRADE_URL.includes("?") ? "&" : "?") + query : AIOA_UPGRADE_URL
}

/** The settings page's upgrade link, for the banner and the lock cards on the paid tabs */
export const UpgradeUrlContext = createContext(AIOA_UPGRADE_URL)
