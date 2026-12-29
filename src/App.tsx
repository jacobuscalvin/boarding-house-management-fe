import { Link, Navigate, Route, Routes } from 'react-router-dom';
import { RequireAuth } from './app/auth';
import { SiteHeader } from './app/SiteHeader';
import { LoginPage } from './features/auth/LoginPage';
import { AdminFloorPlanPage } from './features/admin/AdminFloorPlanPage';
import { InventoryPage } from './features/admin/InventoryPage';
import { PublicFloorPlanPage } from './features/public/PublicFloorPlanPage';
import { PublicRoomPage } from './features/public/PublicRoomPage';

function NotFoundPage() {
  return (
    <div className="site">
      <SiteHeader />
      <main className="centered-page">
        <p className="eyebrow">404</p>
        <h1>This page could not be found</h1>
        <p>The floor plan or page you followed does not exist.</p>
        <Link to="/floor-plans" className="fp-button fp-button--primary">Browse floor plans</Link>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/floor-plans" replace />} />
      <Route path="/floor-plans" element={<PublicFloorPlanPage />} />
      <Route path="/rooms/:roomId" element={<PublicRoomPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RequireAuth />}>
        <Route path="/admin/floor-plans" element={<AdminFloorPlanPage />} />
        <Route path="/admin/inventory" element={<InventoryPage />} />
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
