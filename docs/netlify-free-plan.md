# Medora on Netlify Free — realistic playbook

Medora is a **full Node EMR** (Better Auth, argon2, Drizzle, Neon pool, large Paraglide). Netlify **Free** can host it for **demos and light use**, but you are fighting **cold starts**, a **~10s function timeout**, and **US/EU compute vs Neon in ap-southeast**. This doc is the best-effort checklist without paying for Pro or moving to Fly/VPS.

## Hard limits (Free)

| Limit | Effect on Medora |
|--------|------------------|
| **~10s function timeout** | Heavy SSR + several DB round trips can fail; **never** run ICD reseed / long imports via the site |
| **Cold starts** | First click after idle is slow; one bundled function loads the whole app |
| **125k function invocations / month** | Many users + auto-refresh can burn quota |
| **Build minutes** | Paraglide + Vite need RAM; use GitHub Actions deploy (`netlify-build.yml`) if Netlify OOMs |

You **cannot** fully “fix” cold starts on Free; you can **reduce** work per request and keep the function warm occasionally.

## Netlify UI (required)

Set in **Site configuration → Environment variables** (then redeploy):

- `DATABASE_URL` — Neon **pooler** host (`…-pooler.…`)
- `BETTER_AUTH_SECRET`, `BETTER_AUTH_BASE_URL`, `BETTER_AUTH_URL` = your site origin
- `BETTER_AUTH_TRUSTED_ORIGINS` = same origin(s)
- Tigris + SMTP vars as in `.env.example`

Missing vars → “function has crashed” on login.

### Environment variable scope (secrets scanning)

Netlify runs a **post-build secrets scan**: any env var stored with **secret** scope whose exact value appears in the repo or in `build/` output fails the deploy (exit 2) even when Vite already succeeded.

**Mark as secret (sensitive)** — values must never be committed:

- `DATABASE_URL`, `BETTER_AUTH_SECRET`, `SMTP_PASS`, `TIGRIS_STORAGE_SECRET_ACCESS_KEY`, `TIGRIS_STORAGE_ACCESS_KEY_ID`, `UPSTASH_REDIS_REST_TOKEN`, `NODE_AUTH_TOKEN`, `WHO_ICD_CLIENT_SECRET`, `OPENAI_API_KEY`, `SEED_ADMIN_PASSWORD`, etc.

**Do not mark as secret** — public by design (links, CORS, prerender):

- `BETTER_AUTH_URL`, `BETTER_AUTH_BASE_URL`, `BETTER_AUTH_TRUSTED_ORIGINS`, `PUBLIC_APP_URL` (if set), `LOG_LEVEL`, `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` (not the password).

In **Site configuration → Environment variables**, edit each public origin and clear **Contains secret values** / use a non-secret context. Redeploy after changes.

**Repo / CI audit (common scanner hits on Medora):**

| Key | Where the same string tends to appear |
|-----|----------------------------------------|
| `BETTER_AUTH_*` / `PUBLIC_APP_URL` | Formerly `.github/workflows/netlify-build.yml` production host — now `https://ci.example.test` for CI-only prerender |
| `DATABASE_URL` | Only allowed as placeholders in `.env.example` / README (`postgresql://...@...-pooler...`) — never the live Neon URL |
| `TIGRIS_STORAGE_BUCKET` | Keep bucket name in Netlify UI only; do not paste into `.gitignore` or docs |
| `NODE_AUTH_TOKEN` | Netlify UI + `npm ci` only — never in `netlify.toml` |

Keep [`.env.example`](../.env.example) placeholder-only. If a real credential was ever committed, rotate it in the provider and update Netlify UI.

**In-repo scan overrides** ([`netlify.toml`](../netlify.toml) `[build.environment]`):

- `SECRETS_SCAN_OMIT_KEYS` — public origin keys listed above (not `BETTER_AUTH_SECRET` or `DATABASE_URL`).
- `SECRETS_SCAN_OMIT_PATHS` — `.env.example`, `README.md`, `.github/workflows/**`, `docs/**`.

Do not set `SECRETS_SCAN_ENABLED=false` except as a short-lived emergency. Docs: [configure secrets scanning](https://ntl.fyi/configure-secrets-scanning).

## Code optimizations (in repo)

1. **`netlify.toml`** — `external_node_modules` for `argon2` and `ws` (when present).
2. **Prerendered marketing/docs** (`/`, `/pricing`, `/docs/*`) — served as **static files**, no function (good).

## Ops tricks (Free)

1. **Deploy via GitHub Actions** when builds OOM on Netlify — run **Actions → Netlify production build** manually on branch **`main`** (`/.github/workflows/netlify-build.yml`; no auto-run on push).
2. **Optional warm ping** — External uptime monitor hitting `https://yoursite.netlify.app/` every 5–10 minutes reduces cold starts but **uses invocation quota**.
3. **Keep Neon close** — Use **ap-southeast** Neon; latency from Netlify US functions is unavoidable on Free (no region pick).
4. **CLI for heavy jobs** — `pnpm db:import:icd`, seeds: run locally with `--env-file=.env`, not admin UI in production.

## When Free is not enough

- Frequent **“function has crashed”** after env is correct → check **Functions → Logs** (OOM vs timeout).
- Hospital **production** staff daily use → **Fly/Railway/VPS (2 vCPU / 4 GB)** + same Neon/Tigris is the intended path (`adapter-node`).

## What not to expect on Free

- Netlify Free will not feel like `pnpm run dev`.
- Pro raises timeout/memory but **does not** remove cold starts or DB distance.
