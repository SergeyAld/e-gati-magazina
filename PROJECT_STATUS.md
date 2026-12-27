# Project status

## Implemented and checked

- Original BG/EN storefront, 10 editable departments plus promotions, 16 samples with two views each, search suggestions, filters, sorting, variants, stock, reviews, wishlist, history and recommendations.
- Campaign carousel, countdown, order-ranked bestsellers, new items, seasonal link, brands, local newsletter subscription and removal.
- Guest and account checkout, promotional code, delivery estimate, stock transaction, confirmation, account profiles, addresses and order history with current status.
- Admin catalog creation and editing, inventory, customer blocking, order statuses, single campaign and code management, delivered revenue.
- Clean offline npm ci, type check, production build and Chrome tests passed. Home measured at 320, 390, 820 and 1440 px. Shopping and operator flow exercised at 320 px. Playwright intercepted HTTP because the sandbox denied local network access. No live transport test.
- Local Git main. GitHub publication pending authentication and network access.

## Decisions and limits

Cached React/Vite, custom CSS and Node SQLite support one local process. Next.js and PostgreSQL were unavailable locally. Public HTML summaries cover catalog and product URLs. Admin is English. Demo rates, office input and cash on delivery are simulated. Card checkout is disabled. Order tracking shows the current manually selected state. Gallery views are synthetic and may differ in detail.

## Before commercial launch

1. Connect Econt and Speedy office directories, rates, waybills and tracking. Integrate hosted payments, signed callbacks, refunds and transactional email with merchant credentials.
2. Replace legal drafts and sample contact information. Obtain Bulgarian legal and privacy review, implement retention, verified consent, access and deletion workflows. Test support and returns.
3. Add verified email, password recovery, staff MFA, audit logs, stronger abuse controls and a security review. Add idempotency, cancellation restocking and per-variant inventory. Move to normalized storage with migrations, concurrency tests and backups.
4. Replace sample data, add media uploads, archiving, multiple campaigns and price scheduling. The current countdown governs homepage visibility only. Expand reporting and paginate catalog, reviews and orders.
5. Verify live HTTP/TLS, accessibility, mobile browsers, search indexing and performance. Publish privately using README instructions.