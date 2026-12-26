# NusaRaya Design Direction (`DESIGN.md`)

> Design data for NusaRaya Marketplace UMKM Nusantara. Treats visual identity, palette, typography, spacing, and dials as a consistent system across all 8 pages.

## Identity & Aesthetic Stance

- **Aesthetic Name:** Editorial Nusantara Market
- **Character:** Grounded, trustworthy Indonesian regional craft and agricultural marketplace. Warm paper-stone canvas, deep forest emerald anchor, restrained terracotta-rempah accent for urgency and focus. Built for daily utility on low-end mobile networks as well as desktop commerce and merchant operations.
- **Differentiation Anchor:** Warm alabaster surfaces (`#FAF8F4`) paired with high-contrast forest emerald (`#065F46`) and editorial serif display headings (`Fraunces`) over crisp humanist UI typography (`Plus Jakarta Sans`) and tabular monospace figures (`IBM Plex Mono`). Zero generic rainbow portal gradients, zero decorative emoji chrome, zero floating blur-everywhere slop.
- **Dial:** `ENERGY 2 / RHYTHM 2 / MOTION 1`
  - **ENERGY 2 (Balanced):** Clear hierarchy and confident Nusantara brand presence without loud promo banners or pulsing animations.
  - **RHYTHM 2 (Consistent with purposeful breaks):** Editorial hero + scannable service strip + structured catalog grid + distinct utilitarian layouts on Seller/Mitra/Admin operational workspaces.
  - **MOTION 1 (Calm):** Crisp `150ms-200ms` state and hover transitions only; zero endless pulse/bounce loops; full `prefers-reduced-motion: reduce` support.

## Typography Pairing (`next/font/google`)

- **Display (`--font-display`):** `Fraunces` (weights 600, 700) for hero headlines, section titles, and brand wordmark. Gives warm, crafted Nusantara editorial authority instead of generic SaaS sans-serif.
- **UI & Body (`--font-sans`):** `Plus Jakarta Sans` (weights 400, 500, 600, 700) for navigation, cards, forms, and Indonesian prose. Body size `>= 16px` (`1rem`), line-height `1.55`, reading measure `60ch-70ch`.
- **Tabular Data & Codes (`--font-mono`):** `IBM Plex Mono` (weights 400, 500, 600) with `font-variant-numeric: tabular-nums` for Rupiah prices, order codes (`NR-2026-...`), 8-digit cash-in codes, voucher codes, and PPOB tokens.

## Verified Semantic Color Tokens (WCAG 2.1 AA Checked via `contrast-check.py`)

Core palette: Forest Emerald (`#047857` / `#065F46`), Warm Alabaster/Stone Neutral (`#FAF8F4` / `#11231E`), plus 1 deliberate Terracotta Rempah accent (`#B45309` / `#C2410C`). Every text/surface pair verified >= 4.5:1 normal text:

```css
:root {
  --bg-primary: #faf8f4;
  --bg-subtle: #f2eee6;
  --surface-card: #ffffff;
  --surface-elevated: #ffffff;
  --text-primary: #11231e;      /* 15.43:1 on #faf8f4 */
  --text-secondary: #3f544d;    /* 7.65:1 on #faf8f4 */
  --text-muted: #526860;        /* 5.99:1 on #ffffff */
  --border-subtle: #e2ddd2;
  --border-strong: #c7bfb0;
  --brand-primary: #047857;     /* 5.48:1 with #ffffff */
  --brand-strong: #065f46;      /* 7.68:1 with #ffffff */
  --brand-soft: #e6f4ee;
  --accent-rempah: #b45309;     /* 5.02:1 with #ffffff */
  --accent-alert: #c2410c;      /* 5.18:1 with #ffffff */
  --status-danger: #b91c1c;     /* 6.47:1 with #ffffff */
  --focus-ring: #c2410c;
  --radius-sm: 8px;
  --radius-md: 12px;
  --radius-lg: 18px;
}

.dark {
  --bg-primary: #0b1412;
  --bg-subtle: #101c19;
  --surface-card: #121e1b;
  --surface-elevated: #172723;
  --text-primary: #ecfdf5;      /* 17.75:1 on #0b1412 */
  --text-secondary: #b7ccc4;    /* 10.14:1 on #121e1b */
  --text-muted: #8ea89f;        /* 6.72:1 on #121e1b */
  --border-subtle: #243832;
  --border-strong: #355249;
  --brand-primary: #047857;     /* 5.48:1 with #ffffff */
  --brand-strong: #34d399;      /* 9.73:1 with #0b1412 */
  --brand-soft: #132d25;
  --accent-rempah: #d97706;
  --accent-alert: #ea580c;
  --status-danger: #dc2626;
  --focus-ring: #f59e0b;
}
```

## Non-Negotiable UI & Copy Guardrails

1. **Zero em dashes** in UI text, labels, metadata, and docs (R-02).
2. **Zero decorative emojis** in UI headings, buttons, tabs, badges, or dropdown options (R-04). Use clean `lucide-react` SVGs with `aria-hidden="true"` alongside accessible text or `aria-label`.
3. **Minimum 44x44px tap targets** with spacing on all interactive controls across `360px`, `768px`, and `1440px` (R-03).
4. **Honest simulation labels:** Never display fake "QRIS Resmi" grids, fabricated NMIDs, unverified "KTP & Tiket Terverifikasi" badges, or ungrounded "38 Provinsi" / "-40%" claims. State real catalog coverage and clearly mark simulated flows.
5. **Accessible modals & forms:** Native `<dialog>` with `Escape` handling (blocked while submitting), focus restoration, explicit `<label htmlFor>` on every form control, ARIA `tablist`/`tab`/`tabpanel`, and base-layer `cursor: pointer` / `cursor: not-allowed`.
6. **Complete states:** Every data view ships clear loading, empty (with next action), and error (with retry) states (R-27).
7. **Theme parity:** Inline pre-hydration dark-mode script in `layout.tsx` prevents FOUC; every surface, border, and badge passes AA in both light and dark modes (R-34).
