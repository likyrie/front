# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

重庆房源可视化平台 — a Vue 3 + Vite full-stack real estate visualization platform. Backend is a separate Django REST Framework service (not in this repo) running at `http://127.0.0.1:8000/`.

## Commands

```bash
npm run dev          # start dev server (Vite)
npm run build        # type-check + production build
npm run build-only   # production build without type-check
npm run type-check   # run vue-tsc type check only
npm run preview      # preview production build
```

## Architecture (with React Analogies)

### Entry & Bootstrap

`index.html` → `src/main.ts` → `src/App.vue`

`main.ts` wires up the four pillars: Vue Router (≈ React Router), Pinia (≈ Zustand/Redux), Element Plus (≈ MUI/Ant Design), and the root component. `App.vue` is a thin shell — just an `<el-config-provider locale="zh-CN">` wrapping `<router-view>` (≈ `<Outlet>` in React Router v6).

### Router (`src/router/index.ts`)

React Router equivalent: nested routes with a layout route.

```
/                   → redirect to /login
/login              → Login.vue  (public)
/view               → View.vue   (big-screen dashboard, full-page)
/home               → Home.vue   (layout shell: sidebar + header)
  /home/index       → Main/Index.vue      (house listings)
  /home/houseInfo   → Main/HouseInfo.vue  (ECharts analysis)
  /home/houseView   → Main/HouseView.vue  (entry to /view)
  /home/housePredict→ Main/HousePredict.vue (price prediction)
  /home/user        → Main/User.vue       (profile)
  /home/pwd         → Main/Pwd.vue        (change password)
```

**Auth guard** (`router.beforeEach`): checks `localStorage.getItem('token')`. Unauthenticated users are redirected to `/login`. This is the only route protection — there is no token expiry check on the client.

### Pinia Stores (≈ Zustand slices, `src/store/`)

Each store owns one domain. Stores call the API directly (no separate service layer).

| Store | React analogy | Owns |
|---|---|---|
| `IndexStore` | listings context | house list, pagination, area filters, summary stats |
| `HouseInfoStore` | charts context | per-area aggregated stats for the 5 analysis charts |
| `HousePredictStore` | prediction form state | form fields, dropdown options, prediction result |
| `ViewStore` | bigscreen context | all visualization series data for `View.vue` |
| `UserStore` | auth/profile context | logged-in user's profile, drawer open/close |
| `HeaderStore` | header UI | avatar URL, nickname, logout/nav actions |
| `AsideStore` | layout UI | `isCollapse` sidebar toggle |
| `PwdStore` | change-password form | form fields + validation |

### HTTP Client (`src/utils/request.ts`)

Single Axios instance with base URL `http://127.0.0.1:8000/` and 10 s timeout. A response interceptor shows an Element Plus error message on failure. **There is no request interceptor** — each store manually appends `Authorization: localStorage.getItem('token')` to its own requests.

### Map Utility (`src/utils/ChongQing.ts`)

Fetches Chongqing GeoJSON from Aliyun CDN and registers it with ECharts so the choropleth map in `View.vue` can render. Called once inside the reusable `Echarts.vue` component.

### Reusable Components (`src/components/`)

- **`Echarts.vue`** — wraps any ECharts config object into a responsive canvas; accepts `options`, `chartStyle`, and `theme` props. Registers the Chongqing map on mount. Used everywhere charts appear.
- **`Drawer.vue`** — generic side drawer bound to `UserStore.drawer_show`; the user profile edit form lives in its slot.
- **`LoginForm.vue`** — login form; POSTs to a URL passed as prop, decodes the returned JWT, and writes `token`/`userInfo`/`uuid`/`username`/`role` to `localStorage`.
- **`RegisterForm.vue`** — registration form with email-code verification and a 60 s resend cooldown.

### Views

- **`Login.vue`** — split-screen with animated card-flip between `LoginForm` and `RegisterForm`.
- **`Home.vue`** — layout shell; `<el-aside>` + `<el-container>`. Not a page itself.
- **`Main/Index.vue`** — house listings: summary stat cards, city/area cascader filter, infinite-scroll card list.
- **`Main/HouseInfo.vue`** — five ECharts: two bar (avg prices by area), one bar (views by area), one funnel (decoration views), one pie (house type views).
- **`Main/HousePredict.vue`** — prediction form (area, house type, building type, decoration, size, year) → calls `/app/predict/` → shows unit price + total price.
- **`Main/HouseView.vue`** — single button navigating to `/view`.
- **`Main/User.vue`** — read-only profile display + edit drawer.
- **`Main/Pwd.vue`** — change-password form.
- **`View.vue`** — full-page dark-theme bigscreen: 3-column layout with bar chart, Chongqing choropleth map (3 data layers), word cloud (orientation), funnel (building type price), pie (decoration unit price).

## Backend API Reference

All routes are relative to `http://127.0.0.1:8000/`.

| Method | Path | Purpose | Auth required |
|---|---|---|---|
| POST | `/app/login/` | Login → JWT token | No |
| POST | `/app/register/` | Register new user | No |
| POST | `/app/email/` | Send email verification code | No |
| GET | `/app/houseInfo/` | Summary stats (total count, prices, views) | Yes |
| GET | `/app/houseList/` | Paginated house listings | Yes |
| GET | `/app/area/` | Available cities/areas | Yes |
| GET | `/app/analysis/` | Per-area aggregated stats for charts | Yes |
| GET | `/app/options/` | Dropdown option lists (types, decorations…) | Yes |
| GET | `/app/houseview/` | Full visualization dataset | Yes |
| POST | `/app/predict/` | House price prediction | Yes |
| GET | `/app/userInfo/` | Current user profile | Yes |
| PUT | `/app/userInfo/` | Update user profile | Yes |
| PUT | `/app/pwd/` | Change password | Yes |
| POST | `/app/avatar/` | Upload avatar (JPEG, ≤ 2 MB) | Yes |

`Authorization` header value is the raw JWT string from `localStorage.getItem('token')` (no `Bearer ` prefix).

## Key Conventions

- **`@/`** alias maps to `src/` (configured in `vite.config.ts`).
- Element Plus is globally registered — no per-component imports needed.
- ECharts is imported only in `Echarts.vue`; all chart configs flow in as props.
- `localStorage` is the single source of truth for session state between page reloads; Pinia stores are not persisted.
