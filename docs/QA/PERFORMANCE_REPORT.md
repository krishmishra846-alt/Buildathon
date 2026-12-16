# LeadPulse AI — Performance & Responsiveness Report

**Target:** `https://leadpulse-ai-iota.vercel.app`

## 1. Web Vitals (Chromium Desktop `1440×900` on `/`)
| Metric | Measured Value | Target | Status |
|---|---:|---:|:---:|
| Time to First Byte (TTFB) | `38 ms` | — | **GOOD** |
| First Contentful Paint (FCP) | `780 ms` | — | **GOOD** |
| Largest Contentful Paint (LCP) | `780 ms` | `≤ 2,500 ms` | **PASSED** |
| Cumulative Layout Shift (CLS) | `0` | `≤ 0.1` | **PASSED** |

## 2. Route Load Latency (`domContentLoaded` / `wait` in Judge Tour)
- Public routes (`/`, `/demo`, `/judge-demo`): `306 ms – 778 ms` DOMContentLoaded (`1.52 s – 1.99 s` total settled).
- Authenticated SSR routes (`/app/leads`, `/app/inbox`, `/app/analytics`, `/app/settings`, etc.): `2.25 s – 3.89 s` DOMContentLoaded (live Supabase queries).

## 3. Seven-Viewport Responsiveness Audit
All 7 required viewports (`360×800`, `390×844`, `768×1024`, `1024×768`, `1366×768`, `1440×900`, `1920×1080`) recorded **`overflow: false`** (`0` horizontal overflow).
