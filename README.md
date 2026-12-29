# AiViQo RestaurantOS

A responsive, multi-tenant restaurant management web application built with **React 19**, **Vite 8**, **TypeScript**, **Tailwind CSS v4**, and **Firebase** (Authentication + Cloud Firestore), configured for deployment via **GitHub + Cloudflare**.

## Architecture Overview

- **Frontend**: React 19 SPA compiled with Vite 8 (`dist/` static bundle)
- **Backend / Database**: Firebase project **`launchsite-e4971`**
  - Firebase Authentication (Email/Password, Google Sign-In, Password Reset, Email Verification)
  - Cloud Firestore (`(default)` database) with strict multi-tenant security rules (`firestore.rules`)
- **Hosting**: **Cloudflare Workers Static Assets** or **Cloudflare Pages** (`wrangler.jsonc` with `"not_found_handling": "single-page-application"`, plus `public/_headers`)
- **CI / CD**: GitHub Actions (`.github/workflows/ci-deploy.yml`) running typecheck, production build, and optional secret-gated Cloudflare deployment
- **Server-side code**: None. This application is a pure client-side SPA talking directly to Firebase client SDKs—no Firebase Admin private keys or Express server are required.

## Core Modules

- Multi-tenant authentication & role-based access (`super_admin`, `owner`, `manager`, `cashier`, `kitchen`)
- Operations dashboard with live sales gauge, channel breakdown, revenue trend chart, and date stepper
- Point of Sale (POS) with variants, add-ons, table assignment, discounts, loyalty redemption, tax calculation, printable receipts, and WhatsApp order summary links
- Real-time Kitchen Display System (KDS)
- Menu & recipe manager with EN/UR labels and nutrition/macro previews
- Digital QR Menu with table-specific links and online guest ordering
- Ingredient inventory tracking with automatic recipe stock deductions & immutable movement logs
- Expenses, sales reports, reservations with overlap protection, customer CRM, loyalty ledger, staff roles, settings, and Super Admin workspace

---

## Prerequisites

- **Node.js 22+** and **npm 10+** (or **Bun 1.x**)
- **Git** and a **GitHub** account
- **Cloudflare** account (free tier works)
- **Firebase** project **`launchsite-e4971`**

---

## Local Development Setup

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Configure environment variables**

   ```bash
   cp .env.example .env.local
   ```

   Fill in your Firebase Web App values for project **`launchsite-e4971`** from:
   **Firebase Console → Project Settings → General → Your apps → Web app (`</>`)**.

   | Variable | Required | Description |
   | --- | --- | --- |
   | `VITE_FIREBASE_API_KEY` | Yes | Firebase Web API key |
   | `VITE_FIREBASE_AUTH_DOMAIN` | Yes | `launchsite-e4971.firebaseapp.com` |
   | `VITE_FIREBASE_PROJECT_ID` | Yes | `launchsite-e4971` |
   | `VITE_FIREBASE_STORAGE_BUCKET` | Yes | `launchsite-e4971.firebasestorage.app` |
   | `VITE_FIREBASE_MESSAGING_SENDER_ID` | Yes | Numeric sender ID |
   | `VITE_FIREBASE_APP_ID` | Yes | Web App ID (`1:...:web:...`) |
   | `VITE_FIREBASE_DATABASE_ID` | Optional | Defaults to `(default)` |
   | `VITE_FIREBASE_MEASUREMENT_ID` | Optional | Analytics measurement ID (`G-...`) |

   > **Note**: Never add Firebase Admin SDK private keys, service account JSON files, or Cloudflare API tokens to `VITE_*` variables. They would be bundled into client JavaScript.

3. **Run locally**

   ```bash
   npm run dev
   ```

   Open `http://localhost:3000`.

4. **Typecheck & production build**

   ```bash
   npm run lint
   npm run build
   npm run preview
   ```

---

## Firebase Configuration (`launchsite-e4971`)

Verify these items in the Firebase Console for **`launchsite-e4971`**:

1. **Authentication → Sign-in method**:
   - Enable **Email/Password**.
   - Enable **Google** (optional secondary sign-in method).
2. **Authentication → Settings → Authorized domains**:
   - Add `localhost`, your Cloudflare `*.pages.dev` / `*.workers.dev` domain, and any custom domain you connect.
3. **Build → Firestore Database**:
   - Ensure the **`(default)`** database is created.
4. **Deploy Security Rules (`firestore.rules`)**:

   ```bash
   npx firebase-tools login
   npx firebase-tools deploy --only firestore:rules --project launchsite-e4971
   ```

   *(Or paste `firestore.rules` into Firebase Console → Firestore Database → Rules → Publish.)*

---

## GitHub Repository Setup

```bash
# 1. Initialize Git and check what will be committed
git status
# Verify .env, .env.local, firebase-applet-config.json, and node_modules are NOT listed

# 2. Stage and commit
git add .
git commit -m "Initial commit: AiViQo RestaurantOS ready for Cloudflare"

# 3. Create a new empty repository on GitHub (no README/.gitignore), then link and push
git branch -M main
git remote add origin https://github.com/<YOUR_USERNAME>/<YOUR_REPO_NAME>.git
git push -u origin main
```

---

## Deploying to Cloudflare (Recommended: Cloudflare Pages via GitHub)

### Option A — Cloudflare Pages (Git Integration, simplest)

1. Open the [Cloudflare Dashboard](https://dash.cloudflare.com) → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
2. Select your GitHub repository (`main` branch).
3. Configure build settings:
   - **Framework preset**: `Vite`
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
   - **Node version** (env var): `NODE_VERSION` = `22`
4. Add **Environment Variables** (Production & Preview) for all `VITE_FIREBASE_*` keys listed above.
5. Click **Save and Deploy**.

`wrangler.jsonc` handles SPA fallback routing natively via `"not_found_handling": "single-page-application"`, and `public/_headers` applies security headers and immutable caching for `/assets/*`.

### Option B — Cloudflare Workers Static Assets (`wrangler.jsonc`)

```bash
# Local Cloudflare runtime preview
npm run build
npm run cf:preview

# Direct deploy from your machine
npx wrangler login
npm run cf:deploy
```

### Option C — Automated GitHub Actions Deploy

`.github/workflows/ci-deploy.yml` runs typecheck and production build on every push and pull request to `main`.

To enable automatic deployment on push to `main`:
1. In GitHub → **Settings → Secrets and variables → Actions**, add:
   - Variables (or Secrets): all `VITE_FIREBASE_*` values.
   - Secrets:
     - `CLOUDFLARE_API_TOKEN` (token with Workers/Pages Edit permission)
     - `CLOUDFLARE_ACCOUNT_ID`
2. Push to `main`. The `deploy-cloudflare` job will run automatically. If the Cloudflare secrets are not added, that job safely skips instead of failing.

---

## Custom Domain, Logs & Ongoing Updates

- **Connect a Custom Domain**: Cloudflare Dashboard → **Workers & Pages** → select **`aiviqo-restaurant-os`** → **Custom domains** → **Set up a custom domain**, then add the domain to **Firebase Console → Authentication → Settings → Authorized domains**.
- **Check Deployment Logs**: Cloudflare Dashboard → **Workers & Pages** → project → **Deployments** → click any deployment → **View build log** / **Real-time logs** (or **GitHub → Actions** for CI logs).
- **Update After Future Changes**:

  ```bash
  git add .
  git commit -m "Describe your update"
  git push origin main
  ```

  Cloudflare automatically rebuilds and redeploys on every push to `main`.

---

## Troubleshooting

- **`Firebase configuration is missing`**: Ensure all required `VITE_FIREBASE_*` variables are set in `.env.local` (local) or Cloudflare Environment Variables (production) and redeploy.
- **`auth/operation-not-allowed`**: Enable **Email/Password** in Firebase Console → Authentication → Sign-in method for `launchsite-e4971`.
- **`auth/unauthorized-domain`**: Add your live Cloudflare domain in Firebase Console → Authentication → Settings → Authorized domains.
- **`Missing or insufficient permissions`**: Confirm `firestore.rules` is published to `launchsite-e4971`'s `(default)` database.
