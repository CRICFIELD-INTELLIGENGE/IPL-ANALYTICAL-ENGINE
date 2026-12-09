import { PUBLIC_PAGES, SITE_ORIGIN } from "./src/lib/site-seo";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import fs from "fs";
import type { Plugin } from "vite";
// Generate verification files from the same public configuration as the client.
// Configuration proves neither ownership nor AdSense approval.
function adsenseConfiguration(): Plugin {
  let client = "";
  return {
    name: "cricfield-adsense-configuration",
    configResolved(config) {
      const raw = String(config.env.VITE_ADSENSE_CLIENT || "")
        .trim()
        .replace(/^(ca-)?pub-/, "");
      client = /^\d{16}$/.test(raw) ? raw : "";
    },
    transformIndexHtml() {
      return client
        ? [
            {
              tag: "meta",
              attrs: {
                name: "google-adsense-account",
                content: `ca-pub-${client}`,
              },
              injectTo: "head",
            },
          ]
        : [];
    },
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "ads.txt",
        source: client
          ? `google.com, pub-${client}, DIRECT, f08c47fec0942fa0\n`
          : "# AdSense publisher not configured.\n",
      });
    },
    configureServer(server) {
      server.middlewares.use("/ads.txt", (_req, res) => {
        res.setHeader("Content-Type", "text/plain");
        res.end(
          client
            ? `google.com, pub-${client}, DIRECT, f08c47fec0942fa0\n`
            : "# AdSense publisher not configured.\n",
        );
      });
    },
  };
}
import { filterManifestForRelease } from "./src/data/editorial-images/release-filter";
import { fetchEditorialCmsAll } from "./src/lib/editorial-cms-config";
import { articleHtml, escapeHtml, playerHtml, type CareerBatting, type CareerBowling, type CrawlArticle } from "./src/lib/crawl-html";
import { buildPlayerDisplayNames } from "./src/lib/player-display-names";
import net from "node:net";
import { spawn, execSync, type ChildProcess } from "node:child_process";

// Dev only: the site proxies /api to the api-server, so start it with the site when nothing
// is listening there yet. Set CRICFIELD_API_AUTOSTART=0 to run the API yourself.
function apiAutostart(): Plugin {
  const g = globalThis as {
    __cricfieldApi?: ChildProcess | null;
    __cricfieldApiPort?: number;
  };
  const configured = Number(process.env.VITE_BACKEND_PORT ?? "5000");
  const listening = (port: number) =>
    new Promise<boolean>((resolve) => {
      const socket = net.connect(port, "127.0.0.1");
      socket.setTimeout(700);
      socket.once("connect", () => {
        socket.destroy();
        resolve(true);
      });
      socket.once("error", () => resolve(false));
      socket.once("timeout", () => {
        socket.destroy();
        resolve(false);
      });
    });
  const compatible = async (port: number) => {
    try {
      const r = await fetch(
        `http://127.0.0.1:${port}/api/arcade/capabilities`,
        { signal: AbortSignal.timeout(1500) },
      );
      const value = await r.json();
      if (!r.ok || value.arcadeVersion !== "rooms-v3") return false;
      if (process.env.CRICFIELD_API_AUTOSTART === "0") return true;
      const desk = await fetch(
        `http://127.0.0.1:${port}/api/auction-2027`,
        { signal: AbortSignal.timeout(1500) },
      );
      const result = await desk.json();
      const release = JSON.parse(fs.readFileSync(
        path.resolve(import.meta.dirname, "../api-server/data/retention/official-2027.json"),
        "utf8",
      ));
      return desk.ok && result.retentionVersion === release.version;
    } catch {
      return false;
    }
  };
  const stop = () => {
    const child = g.__cricfieldApi;
    if (child && child.exitCode === null) {
      if (process.platform === "win32" && child.pid) {
        try {
          execSync(`taskkill /pid ${child.pid} /t /f`, { stdio: "ignore" });
        } catch {
          child.kill();
        }
      } else {
        child.kill();
      }
    }
    g.__cricfieldApi = null;
  };
  return {
    name: "cricfield-api-autostart",
    apply: "serve",
    async configureServer(server) {
      server.middlewares.use("/__cricfield/dev-api", (_req, res) => {
        res.setHeader("Content-Type", "application/json");
        res.end(
          JSON.stringify({
            configuredPort: configured,
            managedPort: g.__cricfieldApiPort ?? null,
            autostart: process.env.CRICFIELD_API_AUTOSTART !== "0",
            expectedArcadeVersion: "rooms-v3",
          }),
        );
      });
      const arcadeOnly = process.env.CRICFIELD_API_AUTOSTART === "0";
      if (arcadeOnly && process.env.CRICFIELD_ARCADE_AUTOSTART === "0") return;
      let port = g.__cricfieldApiPort ?? configured;
      if (!(await compatible(port))) {
        // Never reuse an unrelated or stale listener merely because its port is occupied.
        if (g.__cricfieldApi && g.__cricfieldApi.exitCode === null) stop();
        port = configured;
        while (await listening(port)) port++;
        server.config.logger.info(
          `[api-autostart] starting current API on :${port}`,
        );
        let child: ChildProcess | null = null;
        try {
          const isWindows = process.platform === "win32";
          const execCmd = isWindows ? `"${process.execPath}"` : process.execPath;
          const watchArgs = isWindows ? [] : ["--watch"];
          child = spawn(
            execCmd,
            [
              ...watchArgs,
              "--import",
              "tsx",
              arcadeOnly ? "src/arcade-dev.ts" : "src/index.ts",
            ],
            {
              cwd: path.resolve(import.meta.dirname, "..", "api-server"),
              stdio: "inherit",
              shell: isWindows,
              env: {
                ...process.env,
                PORT: String(port),
                CRICFIELD_DB_READONLY: process.env.CRICFIELD_DB_READONLY ?? "1",
              },
            },
          );
        } catch (error) {
          server.config.logger.error(
            `[api-autostart] failed to spawn API process: ${(error as Error).message}`,
          );
        }
        if (child) {
          g.__cricfieldApi = child;
          g.__cricfieldApiPort = port;
          child.once("error", (error) =>
            server.config.logger.error(`[api-autostart] ${error.message}`),
          );
          child.once("exit", (code) => {
            if (g.__cricfieldApi === child) g.__cricfieldApi = null;
            server.config.logger.warn(`[api-autostart] API stopped (${code})`);
          });
          const until = Date.now() + 30000;
          while (Date.now() < until && !(await compatible(port))) {
            if (child.exitCode !== null) break;
            await new Promise((resolve) => setTimeout(resolve, 250));
          }
          if (!(await compatible(port)))
            server.config.logger.error(
              "[api-autostart] API is not ready. See its startup error above.",
            );
          process.once("exit", stop);
        }
      }
      for (const key of arcadeOnly
        ? ["/api/arcade"]
        : ["/api/arcade", "/api"]) {
        const proxy = server.config.server.proxy?.[key];
        if (proxy && typeof proxy !== "string")
          proxy.target = `http://127.0.0.1:${port}`;
      }
      server.config.logger.info(
        `[api-autostart] /api -> http://127.0.0.1:${port}`,
      );
    },
  };
}
// Disabled in this project run: it can crash in non-Replit/browser environments
// import runtimeErrorOverlay from "@replit/vite-plugin-runtime-error-modal";

// Public builds ship only approved editorial images. Internal builds
// (VITE_ENABLE_ADMIN_PAGES=true) keep candidates for the review panel.
function editorialImageRelease(): Plugin {
  return {
    name: "cricfield-editorial-image-release",
    apply: "build",
    enforce: "pre", // see the raw JSON before vite:json turns it into a module
    transform(code, id) {
      if (!/editorial-images[\\/]manifest\.json$/.test(id)) return null;
      if (process.env.VITE_ENABLE_ADMIN_PAGES === "true") {
        this.warn(
          "internal build: editorial image candidates are included (do not deploy publicly)",
        );
        return null;
      }
      const { json, kept, stripped } = filterManifestForRelease(code);
      this.info?.(
        `editorial images: ${kept} approved shipped, ${stripped} unlicensed candidates stripped`,
      );
      return { code: json, map: null };
    },
  };
}

/** Write route-specific heads using the built entry, preserving Vite's hashed assets.
 * Page content continues to render in React; this is metadata generation, not SSR.
 */
function searchMetadataPages(): Plugin {
  return {
    name: "cricfield-search-metadata",
    apply: "build",
    async closeBundle() {
      const output = path.resolve(import.meta.dirname, "dist/public");
      // closeBundle also runs after a failed build; skip so the real error is reported.
      if (!fs.existsSync(path.join(output, "index.html"))) return;
      const entry = fs.readFileSync(path.join(output, "index.html"), "utf8");
      const escape = (value: string) => value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      const write = (route: string, rawTitle: string, rawDescription: string, file: string, robots?: string, bodyHtml?: string) => {
        const url = SITE_ORIGIN + route;
        const title = escape(rawTitle + " | CricField");
        const description = escape(rawDescription);
        let html = entry.replace(/<title>[\s\S]*?<\/title>/, "<title>" + title + "</title>");
        if (robots) html = html.replace(/<meta name="robots" content="[^"]*"\s*\/?>/, '<meta name="robots" content="' + robots + '" />');
        for (const [attribute, key, content] of [
          ["name", "description", description],
          ["property", "og:title", title],
          ["property", "og:description", description],
          ["name", "twitter:title", title],
          ["name", "twitter:description", description],
        ]) {
          html = html.replace(new RegExp('<meta ' + attribute + '="' + key + '" content="[^"]*"\\s*/?>'), '<meta ' + attribute + '="' + key + '" content="' + content + '" />');
        }
        // One canonical only: drop the template's homepage canonical before adding this page's own.
        html = html.replace(/<link rel="canonical" href="[^"]*"\s*\/?>\s*/, "");
        html = html.replace("</head>", '<link rel="canonical" href="' + url + '" /><meta property="og:url" content="' + url + '" /></head>');
        // Do not repeat the homepage fallback on unrelated pages.
        // Real page text for crawlers that do not run JavaScript; it sits below the full-height loader and React replaces it.
        html = html.replace(/<noscript>[\s\S]*?<\/noscript>/, bodyHtml
          ? '<section id="crawl-content" style="max-width:780px;margin:0 auto;padding:32px 20px;font-family:sans-serif;line-height:1.6;color:#cbd5e1">' + bodyHtml + '</section>'
          : '<noscript><main><h1>' + title + '</h1><p>' + description + '</p><p>Enable JavaScript to use the interactive cricket analytics tools.</p><a href="/home">CricField home</a></main></noscript>');
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, html);
      };
      const data = (name: string) => JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, "public/data", name), "utf8"));
      const slug = (name: string) => name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

      // Player pages: one per player with an IPL career record, at the URL the site's own squad links use
      // (the slug of the scorecard name), named the way people know them.
      const career = data("player-career-stats.json") as { batters: (CareerBatting & { player: string })[]; bowlers: (CareerBowling & { player: string })[] };
      const displayNames = buildPlayerDisplayNames(data("squads-by-season.json"));
      const bios = data("player-bio.json") as Record<string, unknown>;
      const bowlingBy = new Map(career.bowlers.map((b) => [b.player, b]));
      const battingBy = new Map(career.batters.map((b) => [b.player, b]));
      const playerUrls: string[] = [];
      for (const scorecard of new Set([...battingBy.keys(), ...bowlingBy.keys()])) {
        const s = slug(scorecard);
        // Only players the profile page opens directly (a bio under this slug); others would render "not found".
        if (!s || !bios[s]) continue;
        const name = displayNames.get(scorecard) ?? scorecard;
        const bat = battingBy.get(scorecard), bowl = bowlingBy.get(scorecard);
        const summary = [bat && bat.runs + " IPL runs at a strike rate of " + bat.sr, bowl && bowl.wickets + " IPL wickets at an economy of " + bowl.econ].filter(Boolean).join(" and ");
        write("/players/" + s, name + ": IPL Stats & Career Record", name + ": " + summary + ". Career batting and bowling record, phase splits and form on CricField.",
          path.join(output, "players", s, "index.html"), undefined, playerHtml(name, bat, bowl));
        playerUrls.push("/players/" + s);
      }
      fs.writeFileSync(path.join(output, "sitemap-players.xml"),
        '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
        playerUrls.map((u) => "  <url><loc>" + SITE_ORIGIN + u + "</loc></url>").join("\n") + "\n</urlset>\n");
      const link = (href: string, text: string) => '<a href="' + href + '">' + escapeHtml(text) + "</a>";
      const topList = (rows: { player: string }[], line: (r: any) => string) =>
        "<ol>" + rows.slice(0, 10).map((r) => "<li>" + link("/players/" + slug(r.player), displayNames.get(r.player) ?? r.player) + ": " + line(r) + "</li>").join("") + "</ol>";
      const topBatters = [...career.batters].sort((a, b) => b.runs - a.runs);
      const topBowlers = [...career.bowlers].sort((a, b) => b.wickets - a.wickets);
      const leaders = "<h2>Most IPL runs</h2>" + topList(topBatters, (r) => r.runs + " runs, strike rate " + r.sr) +
        "<h2>Most IPL wickets</h2>" + topList(topBowlers, (r) => r.wickets + " wickets, economy " + r.econ);

      // The CMS serves published articles only; if it is unreachable the build continues without article pages.
      type PublishedEntry = { id: string; slug: string; title: string; dek?: string; status?: string; publishedDate?: string };
      const published: PublishedEntry[] = await fetchEditorialCmsAll<PublishedEntry>("editorial_index?select=id,slug,title,dek,status,publishedDate")
        .catch((error) => { console.warn("Dugout article pages skipped:", error instanceof Error ? error.message : error); return []; });
      const bodies = new Map((await fetchEditorialCmsAll<{ id: string; article: CrawlArticle; evidence: { metrics: Record<string, { display?: string }> } }>("editorial_article?select=id,article,evidence", 100)
        .catch(() => [])).map((r) => [r.id, r]));
      // Article sitemap from the CMS (replaces the hand-kept public/sitemap-dugout.xml in the build output).
      if (published.length) fs.writeFileSync(path.join(output, "sitemap-dugout.xml"),
        '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
        published.filter((a) => /^[a-z0-9-]+$/.test(a.slug)).map((a) => "  <url><loc>" + SITE_ORIGIN + "/dugout/articles/" + a.slug + "</loc>" + (a.publishedDate ? "<lastmod>" + a.publishedDate + "</lastmod>" : "") + "</url>").join("\n") + "\n</urlset>\n");
      const latest = [...published].sort((a, b) => (b.publishedDate ?? "").localeCompare(a.publishedDate ?? "")).slice(0, 30);
      const articleLinks = "<h2>Latest analysis</h2><ul>" + latest.map((a) => "<li>" + link("/dugout/articles/" + a.slug, a.title) + "</li>").join("") + "</ul>";

      const hubBody: Record<string, string> = {
        "/home": leaders + articleLinks,
        "/stats": leaders,
        "/editorials": articleLinks,
        "/dugout": articleLinks,
      };
      for (const [route, metadata] of Object.entries(PUBLIC_PAGES)) {
        const body = hubBody[route] && "<h1>" + escapeHtml(metadata.title) + "</h1><p>" + escapeHtml(metadata.description) + "</p>" + hubBody[route];
        write(route, metadata.title, metadata.description, path.join(output, "seo", route.slice(1).replace(/\//g, "-") + ".html"), undefined, body);
      }
      // Dugout articles: a directory index per slug, which static serving picks before the SPA fallback,
      // so each article URL gets its own title and canonical instead of the homepage head.
      for (const a of published) {
        if (!/^[a-z0-9-]+$/.test(a.slug)) continue;
        const route = "/dugout/articles/" + a.slug;
        // Matches article-v2-view: only published articles are indexable.
        write(route, a.title, a.dek || a.title, path.join(output, "dugout", "articles", a.slug, "index.html"),
          a.status === "published" ? undefined : "noindex, nofollow",
          bodies.has(a.id) ? articleHtml(bodies.get(a.id)!.article, bodies.get(a.id)!.evidence.metrics ?? {}) : undefined);
      }
    },
  };
}

const rawPort = process.env.PORT ?? "3000";
const port = Number(rawPort);

const basePath = process.env.BASE_PATH ?? "/";

export default defineConfig({
  base: basePath,
  plugins: [
    apiAutostart(),
    adsenseConfiguration(),
    searchMetadataPages(),
    editorialImageRelease(),
    react(),
    tailwindcss(),
    // runtimeErrorOverlay(),

    ...(process.env.NODE_ENV !== "production" &&
    process.env.REPL_ID !== undefined
      ? [
          await import("@replit/vite-plugin-cartographer").then((m) =>
            m.cartographer({
              root: path.resolve(import.meta.dirname, ".."),
            }),
          ),
          await import("@replit/vite-plugin-dev-banner").then((m) =>
            m.devBanner(),
          ),
        ]
      : []),
  ],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      "@assets": path.resolve(
        import.meta.dirname,
        "..",
        "..",
        "attached_assets",
      ),
    },
    dedupe: ["react", "react-dom"],
  },
  root: path.resolve(import.meta.dirname),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return undefined;
          if (id.includes("recharts") || id.includes("d3-")) return "vendor-charts";
          if (id.includes("framer-motion")) return "vendor-motion";
          if (id.includes("lucide-react")) return "vendor-icons";
          if (id.includes("@radix-ui")) return "vendor-ui";
          if (id.includes("@tanstack")) return "vendor-query";
          if (id.includes("react-dom") || id.includes("/react/") || id.includes("\\react\\")) return "vendor-react";
          return undefined;
        },
      },
    },
  },
  server: {
    port,
    strictPort: true,
    host: "0.0.0.0",
    allowedHosts: true,
    proxy: {
      "/api/arcade": {
        target: `http://127.0.0.1:${process.env.VITE_BACKEND_PORT ?? "5000"}`,
        changeOrigin: true,
      },
      "/api": {
        target: `http://localhost:${process.env.VITE_BACKEND_PORT ?? "5000"}`,
        changeOrigin: true,
      },
    },
    fs: {
      strict: true,
    },
  },
  preview: {
    port,
    host: "0.0.0.0",
    allowedHosts: true,
  },
});
