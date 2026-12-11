# Alvin Mingguw · Studio Mingguw

Personal portfolio for [alvinmingguw.biz.id](https://alvinmingguw.biz.id).
Open `index.html` directly or run `python3 -m http.server 3000` and visit
`http://localhost:3000/`. There is no build step or external asset dependency.
The SVG illustrations, styles, scripts, and Latin subsets of Bricolage Grotesque
and DM Sans are embedded in the page with the font licenses.

## Features

- Indonesian and English, light and dark themes, and reduced-motion support.
  Language and theme choices persist in local storage when available.
- Selected work, a filterable directory, music channels and electric guitar
  routing, service pricing, contact links, and studio policies.
- Open **Ekosistem → GKI Perumnas Connect** for on-demand service status.
  The dialog fetches `https://connect.gkiperumnas.org/api/integrations/health`
  immediately and every 60 seconds while open. Closing it stops refreshes and
  aborts any pending request. Failed checks display an unavailable state.

## Preview checks

1. At desktop and mobile widths, follow the work, directory, and contact links.
   Switch language and theme, reload, and check that both choices persist.
2. Filter the directory. Open project and policy dialogs and close them with
   Escape, the close button, or the backdrop.
3. In the Network panel, verify that loading the page makes no health request.
   Check the dialog behavior above, including a failed request and reopening.

## Deployment

The existing [GitHub Pages workflow](.github/workflows/pages.yml) runs on
pushes to `main` or manual dispatch. Keep design reviews on preview branches.
The existing container and service deployment scripts also use `index.html`.
