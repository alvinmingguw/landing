# Alvin Mingguw · Studio Mingguw

Personal portfolio and product directory for [alvinmingguw.biz.id](https://alvinmingguw.biz.id).
Open `index.html` directly or run `python3 -m http.server 3000` and visit
`http://localhost:3000/`. Source can run directly with no external font dependency. Production deployment runs `bun install --frozen-lockfile --ignore-scripts` and `bun scripts/build.mjs`, then serves only `dist/` (minified HTML, CSS, and JS; no source maps). Minification is a performance optimization, not security. Editable sources stay unchanged. The portfolio's large static stylesheet, script and existing WOFF2 font bytes are emitted as same-origin content-fingerprinted files, with OFL notices alongside them. A tiny early theme bootstrap remains inline to avoid a flash of incorrect theme; the SEO markup stays in the page. Audio and booking keep their existing behavior.
The SVG illustrations, styles, scripts, Latin subsets of Bricolage Grotesque
and DM Sans (with SIL OFL licenses), and optimized product screenshots under
`assets/screenshots/` are self-hosted in this repository.

## Features

- Indonesian and English, light and dark themes, skip link, and reduced-motion support.
  Language, theme, and analytics preferences persist in `localStorage` when available.
- **Stable releases**: SlatePurr (`v1.0.29`), PayBridge, Barengan, Studio Mingguw Audio,
  and GKI Presenter (`v0.1.12`).
- **Previews & Studio Lab** (clearly separated from stable): PointerSmith (`v1.0.1`),
  OrchestraVision (`Web + 2.0.4 Preview`), LoudnessAlert (`Web Sim + 0.7 Preview`),
  AeroCrash Insight (`Web + 0.5.1 Preview`), and Stagebox Manager (`v0.1.1 Read-Only`).
- **Client & community work**: Jolie Dame, TemuStories, and GKI Perumnas Connect
  (with on-demand service status fetching `https://connect.gkiperumnas.org/api/integrations/health`
  only while its dialog is open).
- **Consultation self-booking**: Interactive booking dialog (`booking/booking.css`,
  `booking/booking.js`) backed by a free Cloudflare Worker + D1 database at
  `https://booking.alvinmingguw.biz.id` (`workers/booking/`). Supports topic selection,
  WIB slot picker (with automatic local timezone display), double-booking prevention,
  instant Google Calendar invite links, `.ics` download, WhatsApp confirmation, and
  self-service cancellation. Optional host Google Calendar busy-time sync is supported via
  Worker secret `GOOGLE_CALENDAR_ICS_URL`; host subscription feed is at
  `/api/host/feed.ics?key=<HOST_FEED_KEY>`.
- **Cookie-free aggregate analytics & consent**: No tracking cookies are set.
  Optional cookie-free Cloudflare Web Analytics respects Global Privacy Control (GPC)
  and Do Not Track (DNT) signals for client-side beacon loading, with a compact consent
  notice and a footer **Privacy & Analytics** dialog.

## Validation

Run all automated tests (Node 22.7+):

```sh
node --test tests/*.test.mjs
```

## Deployment

- **GitHub Pages**: [`.github/workflows/pages.yml`](.github/workflows/pages.yml) runs on pushes to `main` or manual dispatch.
- **Dokploy / Nginx**: [`Dockerfile`](Dockerfile) builds and copies `dist/` into `/usr/share/nginx/html/`.
- **Legacy systemd**: [`deploy.sh`](deploy.sh) syncs the same files to `/app/alvin-landing/`.

## Studio Mingguw Audio

The catalog is at `/audio/`. Edit `audio/inventory.js` to publish one confirmed preorder listing.
Price and inventory stay in Tokopedia; the website takes no payment, signup, or personal information.
