import { Link, NavLink } from 'react-router-dom';

export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="site-header__inner">
        <Link to="/floor-plans" className="brand">
          <span className="brand__mark" aria-hidden="true">B</span>
          <span>
            <strong>BHM</strong>
            <small>Floor Plans</small>
          </span>
        </Link>
        <nav className="site-nav" aria-label="Main navigation">
          <NavLink to="/floor-plans" className={({ isActive }) => (isActive ? 'is-active' : '')}>
            Browse rooms
          </NavLink>
          <NavLink to="/admin/floor-plans" className="site-nav__admin" target="_blank" rel="noreferrer">
            Admin
          </NavLink>
        </nav>
      </div>
    </header>
  );
}

