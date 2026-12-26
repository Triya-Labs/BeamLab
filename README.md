# Beam Lab

A beam calculator that runs in the browser. Place supports and loads, and see reactions, shear, moment, deflection, moving loads, code checks and worked hand calculations update as you edit. It installs like an app and works offline.

![Beam Lab](public/help/overview.webp)

## Run it

Needs Node 22 or later.

```sh
npm install
npm run dev
```

| Command              | What it does                                                                                            |
| -------------------- | ------------------------------------------------------------------------------------------------------- |
| `npm run build`      | Type check, then build into `dist`                                                                      |
| `npm test`           | Unit tests for the calculations and edits                                                               |
| `npm run test:e2e`   | Browser tests against the build (run `npm run build` first, and `npx playwright install chromium` once) |
| `npm run format`     | Format the code                                                                                         |
| `npm run icons`      | Redraw the PNG icons from `public/icons/icon.svg`                                                       |
| `npm run help:shots` | Retake the help page screenshots from the build                                                         |
| `npm run cf:dev`     | Serve the build locally the way Cloudflare does                                                         |
| `npm run cf:check`   | Build and check the Cloudflare configuration without uploading                                          |

## Deploy to Cloudflare

The app is a static site served by Cloudflare Workers. `wrangler.jsonc` names the Worker `beamlab` and builds the app before each deploy, and `public/_headers` sets the caching and security headers. There are no secrets or server code.

**From your computer**

```sh
npx wrangler login
npm run deploy
```

**On every push**

1. In the Cloudflare dashboard open **Workers & Pages** and create an application from this repository.
2. Name it `beamlab`, the same as in `wrangler.jsonc`. Cloudflare refuses to build when the names differ.
3. Keep the deploy command `npx wrangler deploy`. The build command can stay empty.

To use your own domain, add it under the Worker's **Settings**, **Domains & Routes**.

## How the code is organised

| Folder       | Contents                                                                                                                 |
| ------------ | ------------------------------------------------------------------------------------------------------------------------ |
| `src/engine` | Calculations with no access to the page: solver, moving loads, sections, checks, hand calculations, units, project files |
| `src/render` | Draws the beam, diagrams and sections as SVG, for the screen and the report                                              |
| `src/report` | Lays out the PDF report                                                                                                  |
| `src/ui`     | The page: state, editing, tabs, dialogs, theme, offline updates                                                          |
| `help`       | Help page                                                                                                                |
| `public`     | Section catalogue, fonts, icons, screenshots, headers                                                                    |

Everything inside the engine is in N, mm, MPa, tonne and °C. Units are converted only when a value is typed or shown. Downward loads, upward reactions and sagging moments are positive.

`app.m` in `src/ui/state.ts` is the project. `app.live` is the same project with the load train standing where it is shown, and `app.R` is its result. Checks use `app.checked`, which also holds the governing train positions.

## Limits

Linear elastic theory, small deflections, one plane. Not covered: torsion, bending about two axes, second-order effects, plastic redistribution, the IS 800 moment reduction under high shear, web stiffeners, connections and fatigue. See [the catalogue notes](docs/catalogue.md) for which sections were checked against a current standard.

Beam Lab is a design aid. A qualified engineer must review the results before use.

## License

[MIT](LICENSE)
