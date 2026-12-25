# 🚀 Currency Converter

A multi-currency converter application, built using **Vite 8**, **React 19**, and **Tailwind CSS 4**.

The application focuses on a clean, dynamic, and type-safe approach to handling financial data conversions with a mobile-first PWA experience.

---

## ✨ Key Features

* **Real-time Conversion:** Instantly converts all currency lines based on a single base currency (EUR). Updating any line recalculates the entire list based on live exchange rates.
* **Smart API & Filtering Strategy:**
  * **Primary API:** Fetches high-precision exchange rates and currency names from the **Fawazahmed0 API**.
  * **ISO FIAT Filtering:** To ensure a clean financial tool, the app automatically filters out cryptocurrencies (coins) and obsolete tokens, displaying only official **ISO 4217 Fiat currencies**.
  * **Caching & Manual Refresh:** Data is cached in **IndexedDB** for 24 hours for instant availability and offline persistence (especially on iOS PWAs). The UI displays the relative cache age and provides a manual **Refresh** button with graceful offline error handling.
* **Interactive List Management:**
  * **Drag & Drop Reordering:** Powered by `@dnd-kit`, users can reorder their currency list with intuitive touch gestures (long-press) or mouse drags.
  * **Pinned Base:** The EUR base line remains pinned at the top for consistent reference.
  * **Dynamic Lines:** Easily add or remove currencies. The UI prevents the removal of the last remaining currency or the base line.
* **Enhanced UX & UI:**
  * **Reference Rates & 30-Day Trend:** Displays a discreet `1€ = X.XXXX` conversion rate inside each currency block alongside a lightweight inline SVG 30-day sparkline fetched in batch from **Frankfurter** (cached 24h in IndexedDB and gracefully omitted for non-ECB currencies).
  * **Flag Integration:** Uses the `flag-icons` library for instant visual identification of currencies.
  * **Refined Inputs:** Features right-aligned numeric inputs, "Clear" (X) buttons, and responsive layouts for mobile use.
  * **Responsive Footer:** Streamlined footer with semantic `Personal Page · Portfolio` navigation links, theme toggle, and mobile safe-area inset support.
* **PWA Ready & Accessible Zoom:** Configured with `vite-plugin-pwa` for installation on iOS and Android with offline data support. Keeps page pinch-to-zoom enabled for accessibility while preventing iOS input auto-zoom (numeric inputs ≥ 16px with `touch-action: manipulation`).
* **Dark Mode Support:** Full dark/light mode synchronization via React Context and Tailwind CSS 4.

---

## ⚙️ Technologies

* **Build Tool:** Vite 8 (Rolldown)
* **UI Library:** React 19
* **Styling:** Tailwind CSS 4 (`@tailwindcss/vite`)
* **Drag & Drop:** `@dnd-kit/core` & `@dnd-kit/sortable`
* **Language:** TypeScript
* **State Management:** React Context API
* **Persistence:** IndexedDB (`idb`)
* **Data Sources:** Fawazahmed0 Currency API (with Frankfurter API fallback support)
* **Icons:** `lucide-react` & `flag-icons`
* **Hosting Target:** Cloudflare Pages

---

## 🛠️ Logic & Architecture

### ISO Filtering
The application maintains a whitelist of valid ISO 4217 codes. During the fetch cycle, the incoming API data is compared against this `Set` to prevent the UI from being cluttered with thousands of crypto-tokens (like SUI, BTC, or PEPE).

### Mobile Drag & Drop
To maintain compatibility with PWA scrolling, the Drag & Drop functionality utilizes a **Touch Sensor** with a 250ms activation delay. This prevents accidental drags while scrolling through the list on mobile devices.

### IndexedDB Storage
Exchange rates and custom currency lists are stored using IndexedDB via `idb` (`src/lib/currencyDB.ts`). This avoids WebKit's aggressive `localStorage` eviction on iOS home-screen PWAs and keeps user order and values safe across app restarts.

### Accessible Input Zoom Handling
To preserve pinch-to-zoom accessibility while preventing accidental auto-zoom when focusing inputs on mobile:
* **Accessible Viewport:** `index.html` omits `user-scalable=no` and `maximum-scale=1.0`, keeping native page zoom enabled.
* **Numeric Input Touch Action:** `input[type='number']` uses `touch-action: manipulation` in `src/index.css` to suppress double-tap zoom only on numeric inputs.
* **Input Sizing:** Inputs are styled with at least 16px font-size (`text-base` / `text-lg`) to prevent iOS Safari auto-zooming on focus.

---

## ☁️ Deployment to Cloudflare Pages

The application builds as a static bundle into the `dist/` directory.

### Method 1: Git Integration (Cloudflare Pages Dashboard)

1. In the [Cloudflare Dashboard](https://dash.cloudflare.com/), navigate to **Compute (Workers & Pages)** > **Pages** > **Connect to Git**.
2. Select your repository (`currency-converter`).
3. Configure build settings:
   * **Framework preset:** `Vite`
   * **Root directory:** `/` *(leave empty)*
   * **Build command:** `npm run build`
   * **Build output directory:** `dist`
4. Node version is automatically detected from `.node-version` (`24`).

### Method 2: Direct Upload via Wrangler CLI

Build and deploy directly with Wrangler:

```bash
npm run build
npx wrangler pages deploy dist --project-name=currency-converter
```

### Static Headers & PWA Caching

Custom headers are defined in `public/_headers` and automatically copied to `dist/_headers`. Cloudflare Pages applies them directly:
* Disables caching for `sw.js` and Workbox runtime scripts so PWA service worker updates are picked up immediately.
* Sets long-term immutable caching (`Cache-Control: max-age=31536000, immutable`) for hashed Vite assets under `/assets/`.

---

## ✅ Quality Checks & Development

### Development Server

```bash
npm run dev
```

### Type Checking & Linting

Before committing, validate types and linting:

```bash
npx tsc --noEmit
npm run lint
```

### Security & Dependency Audit

To inspect dependency vulnerabilities:

```bash
npm audit
```

> [!NOTE]
> Safe dependency overrides (such as `minimatch`) are maintained in `package.json` when needed for upstream linting tooling.

### Production Build

```bash
npm run build
```

### End-to-End Tests (Playwright)

Build the production bundle first, then run the Playwright E2E suite against `dist/`:

```bash
npm run build
npm run test:e2e
```

### Generating PWA Icons

All favicon and logo assets (SVG master, `.ico`, Apple touch icon, manifest and maskable PNGs) are generated from a single vector design in `scripts/generate-icons.mjs`:

```bash
npm run icons
```

Run this after any brand/design change, then commit the regenerated `public/` assets.