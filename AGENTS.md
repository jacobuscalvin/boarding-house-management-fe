# AGENTS.md — Frontend (bhm-fe-react)

React 19 + TypeScript + Vite frontend for the boarding house management system. Currently implements the **Interactive 2D Room Floor Plan** slice: public guest floor plan/room pages, authenticated staff designer, and staff Inventory page — all sharing one SVG rendering engine.

## Workspace layout and docs

This repository is one of three siblings. If the docs folder is missing, clone it next to this repo first:

```powershell
git clone https://github.com/jacobuscalvin/boarding-house-management-docs.git ../docs
```

- `../bhm-be-go` — Go backend (`https://github.com/jacobuscalvin/boarding-house-management-be`)
- `../bhm-fe-react` — this repository (`https://github.com/jacobuscalvin/boarding-house-management-fe`)
- `../docs` — architecture and contracts (`https://github.com/jacobuscalvin/boarding-house-management-docs`)

**Read before changing behavior:**

1. `../docs/floor-plan-feature.md` — current implemented slice, API contract, component architecture, limitations. Start here.
2. `../docs/architecture.md` — Release 1 target architecture (incl. §8 frontend architecture, auth, business rules).
3. `../docs/api-specification.md` — full REST contract baseline (auth, error envelope, CSRF, representations).
4. `../docs/database-design.md` — data model/invariants (backend-authoritative rules you must not duplicate).
5. `../docs/development-roadmap.md` — phased plan.

The architecture/API/database/roadmap documents are the **target design**; the code and `floor-plan-feature.md` define **current behavior**. The frontend is a feature slice — do not build UI for features marked deferred without confirming scope.

## Commands

```powershell
npm install
npm run dev        # expects backend at 127.0.0.1:8080 (Vite proxies /api)
npm test           # Vitest + React Testing Library
npm run typecheck
npm run build
npm run smoke:ui   # real browser smoke test; needs Chrome/Edge and SMOKE_ADMIN_EMAIL/PASSWORD
```

Requires Node.js 20+ (tested 24) and npm. The seeded admin comes from `go run ./cmd/seed` in the backend repo.

Routes: `/floor-plans` (public), `/rooms/:roomId` (public), `/login` (staff), `/admin/floor-plans` (designer), `/admin/inventory` (onboarding, maintenance/tenant actions).

## Non-negotiable rules

- **One rendering engine:** `FloorPlanViewer` is shared by public and admin modes. It has **no API imports and no authorization logic**; it only receives props/callbacks. Do not add a second rendering path for guests or duplicate canvas/room/legend/zoom logic.
- **Boundaries:** data fetching and server-state live in `src/features/**` (`admin/admin-api.ts` and `public/public-api.ts` are separate clients and must stay separate; the viewer/editor/drawer never import them). The backend is authoritative for authorization, public-safe projections, status derivation, layout validation, version conflicts, and publish state. Never duplicate business rules in client code.
- **Auth/session:** session is an `HttpOnly` same-origin cookie. **Never** store session, CSRF, or invitation/reset tokens in `localStorage`/`sessionStorage`; CSRF token lives in memory (`AuthProvider`), populated from login or `GET /api/v1/auth/session`. Fetch with `credentials: 'same-origin'` and send `X-CSRF-Token` on unsafe methods. On `401`, clear cached server state and route to login.
- **Admin/public split:** public mode is always read-only, uses its own public API client and public-safe data. Staff-only UI (Hiding admin links/controls) is UX only — every admin endpoint checks authorization.
- **Layout data:** geometry helpers + shared constants are the single source for status labels/colors and clamp/move/resize/rotate behavior. Canvas is `1000 × 700`; keep viewer behavior consistent with backend validation.
- **Error handling:** display server-provided error messages (`{ error: { code, message, fields?, requestId } }`); map field errors to forms; don't hardcode a parallel error model.
- **Tests:** Vitest/RTL component tests cover viewer modes, editor callbacks, room drawer flows and inventory; keep them passing and add coverage for changed behavior. No tokens in web storage is a security invariant — preserve it.
- **Docs in sync:** when you change implemented behavior, update `../docs/floor-plan-feature.md` (or the matching design doc) in the same change.
