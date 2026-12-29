# Admin Panel Smooth Update Scope

## Baseline

- **Integrated base**: `apps/Admin Panel` in `Padel Club Management`
- **Latest UI donor**: `Admin Panel` in `Padel-Club-Management`

## File classification

### UI foundation (safe to update first)
- `src/components/ui/Card.tsx`
- `src/components/ui/Drawer.tsx`

### Updated visual pages (low-to-medium integration risk)
- `src/pages/dashboard/DashboardPage.tsx`
- `src/pages/courts/CourtsPage.tsx`
- `src/pages/members/MembersPage.tsx`

### Protected integration files (do not wholesale replace)
- `src/context/AuthContext.tsx`
- `src/context/AppDataContext.tsx`
- `src/pages/bookings/BookingsPage.tsx`
- `src/pages/schedule/SchedulePage.tsx`
- `src/pages/payments/PaymentsPage.tsx`

## Do-not-touch integration contracts

- `AuthContext` backend session behavior (`/auth/me`, `/auth/login`, `/auth/logout`)
- `AppDataContext` API hydration and `refreshData()` orchestration
- Booking/schedule/payment mutation handlers already wired to backend
- Route and export signatures used by current app routing

## New migration delta (relocked)

### Protect (no wholesale overwrite)
- `src/context/AuthContext.tsx`
- `src/context/AppDataContext.tsx`
- `src/pages/bookings/BookingsPage.tsx`
- `src/pages/schedule/SchedulePage.tsx`
- `src/pages/payments/PaymentsPage.tsx`

### Style-first merge
- `src/App.tsx`
- `src/components/layout/Sidebar.tsx`
- `src/pages/courts/CourtsPage.tsx`
- `src/pages/equipment/EquipmentPage.tsx`
- `src/pages/reports/ReportsPage.tsx`

### Contract-align only
- `src/types/index.ts`
- `src/data/mockData.ts`
