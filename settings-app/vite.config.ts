import { createRequire } from "node:module"
import { fileURLToPath } from "node:url"
import react from "@vitejs/plugin-react-swc"
import { defineConfig, type Plugin } from "vite"

// The plugin's own option handling, so `npm run dev` shows the same script URL as gatsby develop
const require = createRequire(import.meta.url)
const widget = require("../lib/widget.js") as {
    normalizeOptions: (raw: unknown) => Record<string, unknown> & { ignored: unknown[]; region: string; loadStrategy: string; delay: number }
    scriptSrc: (options: unknown) => string
    effectiveRegion: (options: unknown) => string
}

/**
 * Serves config.json on `npm run dev`, as gatsby-node.js does on `gatsby develop`:
 *   AIOA_WEBSITE=www.example.com AIOA_REGION=eu npm run dev
 * Without AIOA_WEBSITE the page shows its "domain needed" card.
 */
function devConfig(): Plugin {
    return {
        name: "aioa-dev-config",
        apply: "serve",
        configureServer(server) {
            server.middlewares.use("/config.json", (_req, res) => {
                const options = widget.normalizeOptions({ websiteUrl: process.env.AIOA_WEBSITE, region: process.env.AIOA_REGION })
                const website = typeof options.websiteUrl === "string" ? options.websiteUrl : ""
                res.setHeader("Content-Type", "application/json")
                res.setHeader("Cache-Control", "no-store")
                res.end(
                    JSON.stringify({
                        platform: "Gatsby",
                        pluginVersion: "dev",
                        website,
                        websiteSource: website ? "websiteUrl" : "",
                        websiteProblem: website ? "" : "missing",
                        siteUrl: "",
                        region: widget.effectiveRegion(options),
                        loadStrategy: options.loadStrategy,
                        delay: options.delay,
                        scriptSrc: widget.scriptSrc(options),
                        widgetInDevelopment: true,
                        legacyOptions: [],
                        ignoredOptions: options.ignored,
                    })
                )
            })
        },
    }
}

export default defineConfig({
    // Relative asset URLs: the page is served at /__aioa/ by gatsby-node.js
    base: "./",
    plugins: [react(), devConfig()],
    build: {
        outDir: fileURLToPath(new URL("../settings", import.meta.url)),
        emptyOutDir: true,
        target: "es2022",
    },
})
