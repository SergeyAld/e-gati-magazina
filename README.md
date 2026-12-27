# E-GATI MAGAZINA

Bulgarian-first retail application with an English storefront and EUR checkout. This local demonstration records orders and decrements stock. Use fictional customer information only. No shipment, payment or email is sent.

## Run locally

Use Node.js 24.19 or later in the 24 series. Run these commands from the repository root in PowerShell.

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd start
```

Open [the store](http://localhost:4173). The server binds to IPv4 loopback and checks the exact browser origin. Use localhost in the URL. Rebuild after UI changes and restart after server changes. The first launch initializes shop.db. Keep the database and its SQLite sidecar files outside dist and public.

Try Nova X5 with the sample code `GATI10`. The cart uses integer cents and applies free shipping at €75 after discounts. Smaller baskets use simulated office and home fees of €3.50 and €5.50. Select a courier, enter a fictional office number or address and confirm the demo. Account orders appear under Profile.

## Local administration

1. On a private local instance with ADMIN_EMAIL unset, register the intended operator and verify the account by signing in.
2. Stop the process. Copy .env.example to .env if it doesn't exist. Set ADMIN_EMAIL to that account's lowercase email. Keep .env private.
3. Restart, open Profile and choose Admin. The configured address is reserved against new registration. Never promote an unverified preexisting account.

Product prices are cents. An old price higher than the selling price displays a discount. Category IDs start at 1. Image IDs select one of 16 bundled image pairs. Variants are comma-separated options sharing one stock count. Campaign end is a Unix timestamp in milliseconds. Use stock zero to disable purchase. Admin access allows customer data access.

## Implementation

- React, TypeScript and Vite use the available offline toolchain. CSS uses system fonts, a 1320px maximum width, 8px spacing increments with compact intermediate steps, violet actions, lime campaign accents and dark ink. Replace the logo JSX in main.tsx and preserve its CSS footprint.
- main.tsx manages navigation, discovery and product screens. ui.tsx holds shared controls and account and operator views. checkout.tsx drives cart, delivery and confirmation.
- server.ts serves dist and a same-origin JSON endpoint. summary.ts emits public HTML for initial catalog and /p/1 style product links. React replaces the summary on startup. The remaining app uses hash navigation.
- Node SQLite in WAL mode provides local persistence without infrastructure. Users, sessions, newsletter registrations, reviews and orders are separate tables. Catalog and promotion data are JSON records seeded once from seed.ts. One server process owns the database. Move stock and variant rows into PostgreSQL with conditional writes before scaling.
- Passwords use salted scrypt. Session secrets are random, hashed at rest and carried in HttpOnly cookies. Origin checks, server-side role checks, validation, basic throttling and server-calculated totals are enforced. For a future TLS proxy set PUBLIC_ORIGIN to its exact HTTPS origin without a trailing slash.
- Artwork comprises generated sample products and a campaign photograph. Replace with merchant-approved photography and real specifications before sale.

## Verification

Run `npm.cmd run build` then `npm.cmd test` with Google Chrome installed. Playwright routes browser requests through the same Node handler with an isolated in-memory database. This avoids dependence on a loopback connection in restricted environments. Check live HTTP, HTTPS cookies and proxy settings separately. Test screenshots are written to test-*.png and ignored by Git.

## Reference observations

The [Ozone storefront](https://www.ozone.bg/) uses campaign-led navigation. Its [gaming department](https://www.ozone.bg/gaming/) exposes a deep assortment with delivery windows and searchable filters. A [product listing](https://www.ozone.bg/product/detska-kolichka-22-kg-pocket-platina-chipolino/) explains limited stock, price protection and final delivery calculation at checkout. These informed a compact category menu, visible stock, searchable suggestions and an earlier shipping estimate. The public page inspection did not validate interactive checkout or mobile behavior. The design and generated media are original.

## Publish privately

Install GitHub CLI if missing with `winget install --id GitHub.cli -e`, reopen PowerShell and run from this directory.

```powershell
gh auth login --hostname github.com --git-protocol https --web
gh auth status
gh repo create e-gati-magazina --private --source=. --remote=origin --push
gh repo view --json visibility,url
```

Confirm the intended owner during authentication. See [PROJECT_STATUS.md](PROJECT_STATUS.md) before considering deployment.