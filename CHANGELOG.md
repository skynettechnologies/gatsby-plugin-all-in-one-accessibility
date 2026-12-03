# Changelog

All notable changes to the All in One Accessibility® Gatsby plugin (`gatsby-plugin-all-in-one-accessibility`).

## [1.1.0]

A rewrite. Sites using 1.0.x options keep working without changes (see **Compatibility** below).

### Added

- **Widget settings page on `gatsby develop`.** Open `http://localhost:8000/__aioa/` while `gatsby develop` runs. It is the same settings page as the Framer plugin and the PHP / TypeScript versions, with the same three tabs: **Appearance Design** (color, widget size, position, icon type, icon size), **Paid Features** (mobile position, custom links, widget behavior switches) and **Accessibility Score** (scan results), the free and paid plan banners, validation, the Dashboard button and a light / dark theme. It is a prebuilt static app that calls the Skynet Technologies API from the browser; the plugin's Node code only serves its files and the site's domain. Nothing is added to `gatsby build` output. Turn it off with `settingsPage: false`.
- **Explicit consent before anything is sent.** The first visit to the settings page shows the site's domain, where it came from in gatsby-config, the data region and the widget script, and states what **Enable** sends and to whom. A free widget account (`add-user-domain`) is created only after **Enable**, only when `widget-settings` has no record of the domain, and only once per 10 minutes. Later visits load the settings without registering.
- **`websiteUrl` option**, defaulting to `siteMetadata.siteUrl`: the live site's domain the settings page manages. URLs are reduced to their hostname; `localhost` and IP addresses are refused.
- **`region` option** (`"global"` or `"eu"`): serves the widget from `www.skynettechnologies.com` or `eu.skynettechnologies.com`, and is the data region of a new account (`no_required_eu`). No geolocation service is used.
- **`loadStrategy` option**: `"idle"` (default) adds the widget after Gatsby's first render, when the browser is idle; `"delay"` adds it `delay` ms later (default 5000); `"head"` writes a deferred tag into every page's `<head>` at build time.
- **`includeInDevelopment` option** to keep the widget off `gatsby develop`.
- **Option validation** with `pluginOptionsSchema`. Values of the 1.0.x options that cannot be used are ignored with a warning at startup, and listed on the settings page, instead of being written into the page.
- Unit tests for the script URL and option handling (`npm test`).

### Changed

- **The widget is added with a `<script id="aioa-adawidget" src="…">` tag**, found by its id so it is never added twice and survives client-side navigation. 1.0.x wrote an inline script into every page that built the URL by string concatenation, so option values ended up in executable code.
- **The widget loads after hydration by default** (`loadStrategy: "idle"`), so it no longer competes with the page's own scripts or changes the page before React hydrates it. Use `loadStrategy: "head"` for the earliest load.
- Default widget color and position in the script URL are `#420083` and `bottom_right`, as in the other platform plugins (1.0.x: `#cba123`, `bottom_right`, big icon type 1).
- `main` is `index.js`; the package ships only the plugin files, the built settings page and this changelog.
- README rewritten for Gatsby (it referred to an admin panel that Gatsby does not have).

### Removed

- `gatsby-browsers.js` (misspelled, so Gatsby never loaded it) and the CHANGELOG entries, both left over from `gatsby-plugin-segment-js`.

### Compatibility

- `licenseKey`, `colorcode`, `position`, `iconType`, `iconSize` and `host` from 1.0.x are still accepted and passed to the widget script in the 1.0.x format (`?colorcode=#<hex>&token=<licenseKey>&position=<position>.<iconType>.<iconSize>`). `host` takes precedence over `region`; prefer `region`.
- Gatsby 2 to 5 stay in the peer range. Tested on Gatsby 5.
