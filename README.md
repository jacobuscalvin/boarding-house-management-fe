# Boarding House Management — React Frontend

React 19 + TypeScript + Vite frontend for the **Interactive 2D Room Floor Plan** feature slice. It contains:

- a public, read-only guest experience at `/floor-plans` and `/rooms/:roomId`;
- an authenticated staff designer at `/admin/floor-plans` with drag, resize, keyboard nudge, properties, save draft, and publish;
- an authenticated staff Inventory page at `/admin/inventory` for property/floor/room onboarding, property detail edits, public visibility toggling, a room list, and the shared room drawer;
- one shared SVG rendering engine (`FloorPlanViewer`) used by both modes.

The backend lives in [`../bhm-be-go`](../bhm-be-go). Architecture and the scope amendment are in the workspace [`docs/`](../docs/) folder; start with [floor-plan-feature.md](../docs/floor-plan-feature.md).

## Related repositories

This project is developed as three sibling folders; clone them side by side so the `../docs/` links work:

| Folder | Repository | Purpose |
| --- | --- | --- |
| `bhm-fe-react` | <https://github.com/jacobuscalvin/boarding-house-management-fe> | This React frontend |
| `bhm-be-go` | <https://github.com/jacobuscalvin/boarding-house-management-be> | Go backend |
| `docs` | <https://github.com/jacobuscalvin/boarding-house-management-docs> | Architecture, API, database, and roadmap documents |

If the docs folder is missing: `git clone https://github.com/jacobuscalvin/boarding-house-management-docs.git ../docs`. Working agreements for contributors and AI agents are in [AGENTS.md](AGENTS.md).

## Run locally

Requirements: Node.js 20+ (tested with Node 24) and npm. Start PostgreSQL and the backend API first (by default the Vite proxy forwards `/api` to `http://127.0.0.1:8080`).

```powershell
npm install
npm run dev
```

Open <http://127.0.0.1:5173/floor-plans> for the guest view. Sign in with the admin account created by `go run ./cmd/seed` in the backend repository, then use **Inventory** to onboard a property, floor, and rooms, or **Floor plans** to design and publish the plan.

The frontend never stores session or CSRF tokens in web storage. The session is an `HttpOnly` same-origin cookie; the CSRF token is held in memory by `AuthProvider`.

## Shared component architecture

```text
src/
├── app/
│   ├── auth.tsx                 # session bootstrap, login/logout, RequireAuth
│   ├── AdminHeader.tsx          # shared staff navigation, identity, sign-out
│   ├── SiteHeader.tsx
├── shared/
│   ├── api/client.ts            # /api/v1 fetch wrapper + error envelope
│   ├── lib/format.ts            # IDR/date-only formatters
│   └── floor-plan/
│       ├── types.ts
│       ├── constants.ts         # one status → label/color source
│       ├── geometry.ts          # clamp/move/resize/rotate/free-spot helpers
│       ├── FloorPlanViewer.tsx  # shared SVG renderer + zoom/pan/selection/edit
│       ├── FloorPlanCanvas.tsx  # SVG surface and grid
│       ├── FloorPlanRoom.tsx    # room block, hover/selected states, resize handle
│       ├── FloorSelector.tsx
│       ├── RoomStatusLegend.tsx
│       ├── RoomDetailDrawer.tsx # admin-only drawer
│       ├── FloorPlanEditor.tsx  # admin composition around FloorPlanViewer
│       └── RoomLayoutPropertiesPanel.tsx
├── features/
│   ├── admin/admin-api.ts       # separate admin API client + mapping
│   ├── admin/AdminFloorPlanPage.tsx
│   ├── admin/InventoryPage.tsx  # property/floor/room onboarding + shared room drawer
│   ├── admin/useRoomDrawer.ts   # reusable authorized room-detail/action controller
│   ├── auth/LoginPage.tsx
│   ├── public/public-api.ts     # separate public API client
│   ├── public/PublicFloorPlanPage.tsx
│   └── public/PublicRoomPage.tsx
└── test/setup.ts
```

### Shared viewer modes

`FloorPlanViewer` receives only `mode`, `rooms`, canvas size, selection/loading/error props, and callbacks. It has no API imports and no authorization logic.

```tsx
<FloorPlanViewer
  mode="public"              // or "admin"
  floorId={floorId}
  rooms={rooms}
  editable={false}           // public mode ignores this and is always read-only
  onRoomClick={(roomId) => navigate(`/rooms/${roomId}`)}
/>
```

- **Admin mode** uses the same viewer inside `FloorPlanEditor`, with `editable`, selection, drag, resize, rotation, keyboard nudge, properties, and the room drawer.
- **Public mode** has no editing handles and uses a separate public API client. It never receives admin projections.
- Both modes use `FloorPlanCanvas`, `FloorPlanRoom`, the same status palette, the same legend, and the same zoom/pan behavior.
- Data fetching and authorization live in `src/features/**` and the backend, never inside the SVG primitives.

## Tests and validation

```powershell
npm test          # Vitest + React Testing Library (5 files, 22 tests)
npm run typecheck
npm run build
```

Current component tests cover:

- all five room status colors/labels and public read-only rendering;
- public click/keyboard room selection, loading/empty/error states, zoom controls, wheel/pan behavior, drag, resize, keyboard nudge;
- add-existing-room, label/position/dimension/rotation edits, remove-from-layout, save/publish callbacks, disabled states;
- admin tenant/finance/history display, edit-room form, approve/cancel reservation, add pending reservation, check-in, check-out, maintenance report/resolve, retry/close behavior;
- reusable drawer controller loading/mutation/refresh/CSRF behavior.

For a real browser smoke test against the demo seed:

```powershell
go run ./cmd/api           # in ../bhm-be-go
npm run dev                # in this repository

$env:SMOKE_ADMIN_EMAIL="admin@bhm.local"
$env:SMOKE_ADMIN_PASSWORD="<the password you used for the seed>"
npm run smoke:ui
```

The smoke script uses an installed Chrome/Edge (no browser download), exercises public plan → public room detail, admin login → designer → authorized room drawer, and the Inventory page (property/room forms and a second authorized drawer), plus a mobile-layout overflow check. It writes screenshots to `test-results/` (ignored by Git). The separate onboarding data flow (create property → floor → room → maintenance → add to plan → publish) was validated against a disposable demo database, which was then reset/reseeded.

## API and authorization boundary

The frontend calls:

- **Admin:** `/auth/login`, `/auth/session`, `/auth/logout`, `/properties`, `/properties/{propertyId}`, `/properties/{propertyId}/floors`, `/properties/{propertyId}/rooms`, `/floors/{floorId}/layout`, `/floors/{floorId}/layout/publish`, `/rooms/{roomId}`, and room/lease/maintenance action endpoints.
- **Public:** `/public/properties`, `/public/properties/{propertyId}/floors`, `/public/floors/{floorId}/layout`, `/public/rooms/{roomId}`.

The backend is authoritative for authorization, public-safe projection, status derivation, layout validation, version conflicts, and publish state. Hiding the Admin link or editing controls is only UX; every admin endpoint independently checks the session, CSRF token, role, and property assignment. Avoid adding a second rendering path for guests.

## Routes

| Route | Audience | Purpose |
| --- | --- | --- |
| `/floor-plans` | Public | Select a public property/floor and view the published plan |
| `/rooms/:roomId` | Public | Public room detail |
| `/login` | Staff | Sign in |
| `/admin/floor-plans` | Authenticated staff | Property/floor selector, floor plan designer, room drawer |
| `/admin/inventory` | Authenticated staff | Property/floor/room onboarding, property settings where admin, maintenance/tenant actions |

## Limitations

This is a feature slice, not the completed staff back office from the original architecture roadmap. Property, floor, and room onboarding is now available, but invitation/user management, recurring billing, payment recording, invoice void/refunds, audit browsing, notifications, resident portal, and reporting remain deferred. Property/floor/room deletion or archiving and room-image upload are not implemented. See [floor-plan-feature.md](../docs/floor-plan-feature.md#9-remaining-work-and-known-limitations).
