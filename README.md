# Atlas

A general-purpose admin dashboard: users and roles, access control, audit log,
products, billing, deals, reports, and an account and auth set. Built with
Next.js 16 (App Router), React 19, Tailwind CSS v4 and ReUI. Frontend only: it
ships a typed mock data layer, so it runs with no database, no API keys and no
third-party services.

## Requirements

- Node.js 20.9 or later. Next.js 16 declares `node >=20.9.0`.
- pnpm 9 or later. The lockfile is `lockfileVersion: '9.0'`.

The lockfile is pnpm's. npm and yarn work, but you resolve your own tree.

## Quick start

```bash
pnpm install
pnpm dev
```

Open http://localhost:3100. No `.env` file is required to run the template.

The sign-in screen at `/login` is prefilled with `demo@reui.io` / `demo1234`. It
does not authenticate: any submit, and every OAuth button, sends you straight to
the dashboard. No route is guarded, so `/` and every inner page load without
signing in. Wire your own auth provider before shipping.

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm dev` | Dev server on port 3100 |
| `pnpm build` | Production build into `.next/` |
| `pnpm start` | Serve the production build |
| `pnpm lint` | ESLint |
| `pnpm typecheck` | TypeScript, no emit |
| `pnpm format` | Prettier, write |
| `pnpm format:check` | Prettier, check only |

## What is inside

| Page | Route | What it does |
| --- | --- | --- |
| Dashboard | `/` | Security telemetry panels, KPI tiles, area and bar charts, weekly timesheet grid |
| All Users | `/users` | Members and invitations directory, search, column settings, member sheet, invite dialog |
| Roles & Permissions | `/users/roles` | Permission matrix with per-scope toggles across permission groups |
| Access Control | `/users/access-control` | Access request queue with filters, bulk selection, detail sheet, approve and deny |
| Audit Log | `/users/audit` | Filterable event report, stat cards, empty state, detail sheet with an activity trail |
| Products | `/products` | Asset-value KPI header, stock-health bar, filterable product grid, product sheet |
| Billing | `/billing` | Subscription KPI tiles, plan mix, expiring list, lifecycle grid with status tabs |
| Deals | `/deals` | Six-stage kanban with drag-and-drop cards, editable stages, risk signals, deal sheet |
| Reports | `/reports` | KPI and revenue overview plus a saved-report catalog with filters and a detail sheet |
| Team | `/team` | Card roster of the people you work with |
| Help & Support | `/help` | Contact channel cards and a collapsible FAQ |
| Notifications | `/notifications` | Feed with all and unread filtering, mark all as read |
| Profile | `/account/profile` | Profile fields and avatar upload |
| Security | `/account/security` | Password, two-factor, passkeys, sign-in alerts and active sessions |
| Preferences | `/account/preferences` | General and display preferences, including the color theme control |
| Log in | `/login` | Split-screen sign-in with OAuth buttons and prefilled demo credentials |
| Sign up | `/signup` | Name, email and password, lands on the dashboard |
| Forgot password | `/forgot-password` | Email step with a "check your inbox" success state |

`/account` redirects to `/account/profile`.

## Project structure

```
app/
  (app)/        signed-in routes; the shell layout mounts once here
  (auth)/       login, signup, forgot password; no shell
  globals.css   Tailwind v4 design tokens, light and dark
components/
  ui/           shadcn primitives, including brand svgs
  reui/         data grid, kanban, timeline, frame, badge, rating
  shell/        app shell, sidebar, nav, breadcrumbs, header action slot
features/       one folder per domain: view, components, columns, data
hooks/          media query, mobile, mount guard
lib/            utilities
```

Route files stay thin: a `page.tsx` sets metadata and renders a feature
component, and the UI lives in `features/<feature>/`.

## The data layer

All data is mock data. Most of it sits in a `data.ts` or `data.tsx` module
inside its feature folder, so the views stay free of fixtures:

| File | Holds |
| --- | --- |
| `features/dashboard/components/data.tsx` | Dashboard panels and chart series |
| `features/dashboard/components/timesheet/data.tsx` | Weekly timesheet rows |
| `features/users/directory/data.tsx` | Members and pending invitations |
| `features/users/roles/data.tsx` | Roles, permission groups and scopes |
| `features/users/access-control/data.tsx` | Access requests |
| `features/users/audit/data.tsx` | Audit events |
| `features/products/data.ts` | Products and stock levels |
| `features/billing/data.tsx` | Subscriptions and plans |
| `features/deals/data.tsx` | Pipeline stages and deals |
| `features/reports/catalog/data.tsx` | Saved reports |
| `features/account/data.ts` | Account, security and preference settings |
| `features/auth/data.tsx` | OAuth provider and trust logos |

Four screens keep their fixtures at the top of the view file instead, because
there is no grid behind them: `features/team/team-view.tsx`,
`features/help/help-view.tsx`, `features/notifications/notifications-view.tsx`
and `features/reports/overview/reports-overview.tsx`.

## Connecting your backend

Replace the contents of the modules above with your own data. The exported types
and names stay the same, so no column definition, sheet, form or page changes.

Each feature view holds its own table state (search, filters, sorting, row
selection, pagination) in `useState` with TanStack Table and derives the
filtered rows during render. There is no shared client cache and no fetching
layer to unpick, which leaves you two clean routes to a real backend:

- Fetch in the route's Server Component and pass the rows into the client view
  as props.
- Or export async functions from each `data` module that `await` your API, and
  call them from the page.

**Authentication.** There is none. `features/auth/` renders the screens and
routes you to `/` on submit; nothing is validated and no route is guarded. Add
your provider, then guard the `app/(app)/` layout.

## Theming and dark mode

Colors, radii and spacing are Tailwind v4 tokens in `app/globals.css`. Light
values sit under `:root`, dark under `.dark`, and `@theme inline` maps them onto
Tailwind utilities, so one token edit updates every page. Dark mode runs on
next-themes with a system default, configured in `app/layout.tsx`. To rebrand,
edit the tokens, then the workspace name and logo in `components/shell/`.

The global font is Inter, self-hosted through `next/font/google` in
`app/layout.tsx` and mapped onto the `--font-sans` token.

## Adding more ReUI components

The template already contains every component it uses; the source is vendored
into `components/`. You only need a ReUI license key to install **new** premium
blocks:

```bash
cp .env.example .env.local   # add your key from https://reui.io/account
pnpm dlx shadcn@latest add @reui/<item>
```

The key is read by the shadcn CLI at install time only. It is never read at
runtime, never needed to build, and never set on your host.

## Environment variables

One, and it is optional. `.env.example` documents `REUI_LICENSE_KEY`, used only
by the shadcn CLI when installing new ReUI registry items. The app reads no
environment variables at runtime, so the template runs and builds with no `.env`
file at all.

## Deploying

Any host that runs Next.js 16. On Vercel, import the repository and accept the
defaults. Elsewhere, `pnpm build` then `pnpm start` behind your process manager.
`next.config.ts` carries no custom options, so there is no output mode, static
export or rewrite to configure.

## Support

Support runs through your ReUI account at https://reui.io/account.

## License

See LICENSE.md.
