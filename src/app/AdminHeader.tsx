import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from './auth';

/** Shared navigation for all authenticated admin workspace pages. */
export function AdminHeader() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <header className="admin-header">
      <div className="admin-header__inner">
        <Link to="/admin/floor-plans" className="brand">
          <span className="brand__mark" aria-hidden="true">B</span>
          <span>
            <strong>BHM</strong>
            <small>Admin workspace</small>
          </span>
        </Link>
        <nav className="admin-nav" aria-label="Admin workspace navigation">
          <NavLink to="/admin/floor-plans" className={({ isActive }) => (isActive ? 'is-active' : '')}>
            Floor plans
          </NavLink>
          <NavLink to="/admin/inventory" className={({ isActive }) => (isActive ? 'is-active' : '')}>
            Inventory
          </NavLink>
        </nav>
        <div className="admin-header__actions">
          <span className="admin-user">
            <span>Signed in as</span>
            <strong>{user?.fullName}</strong>
            <small>{user?.role === 'ADMIN' ? 'Administrator' : 'Property manager'}</small>
          </span>
          <Link to="/floor-plans" target="_blank" rel="noreferrer" className="fp-button fp-button--ghost fp-button--compact">
            View public site ↗
          </Link>
          <button type="button" className="fp-button fp-button--secondary fp-button--compact" onClick={handleLogout}>
            Sign out
          </button>
        </div>
      </div>
    </header>
  );
}
