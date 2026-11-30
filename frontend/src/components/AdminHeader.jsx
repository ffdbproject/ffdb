import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { authAPI } from '../services/api';
import { preloadRoute } from '../utils/routePreload';
import ThemeToggle from './ThemeToggle';

export function getAdminTabs(userRole) {
  if (userRole === 'admin') {
    return [
      { id: 'dashboard', label: 'Dashboard' },
      { id: 'species', label: 'Manage Species' },
      { id: 'reports', label: 'Reports' },
      { id: 'team', label: 'Team' },
      { id: 'notice', label: 'Site Notice' },
      { id: 'gbif', label: 'Import from GBIF' },
    ];
  }
  if (userRole === 'contributor') {
    return [
      { id: 'dashboard', label: 'Dashboard' },
      { id: 'species', label: 'My Submissions' },
    ];
  }
  return [];
}

export default function AdminHeader({ userRole, activeTab = '', onSelectTab, onLogout }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navigate = useNavigate();
  const isAdmin = userRole === 'admin';
  const tabs = getAdminTabs(userRole);

  const handleTabClick = (tabId) => {
    setMobileMenuOpen(false);
    if (onSelectTab) {
      onSelectTab(tabId);
    } else {
      navigate(`/admin${tabId !== 'dashboard' ? `?tab=${tabId}` : ''}`);
    }
  };

  const handleLogoutClick = async () => {
    setMobileMenuOpen(false);
    if (onLogout) {
      await onLogout();
      return;
    }
    try {
      await authAPI.logout();
    } catch {
      // Ignore logout network errors and redirect to login
    }
    localStorage.removeItem('ffdb_admin_authenticated');
    navigate('/admin/login', { replace: true });
  };

  const prefetchAdmin = () => {
    if (!onSelectTab) preloadRoute('/admin');
  };

  return (
    <header className="admin-topbar-shell">
      <div className="container admin-topbar-inner">
        <div className="admin-topbar-brand">
          <button
            type="button"
            className="admin-brand-btn"
            onClick={() => handleTabClick('dashboard')}
            onMouseEnter={prefetchAdmin}
          >
            <span style={{ color: 'var(--accent-primary)' }}>FFDB</span> Admin
          </button>
          {userRole && (
            <span
              className="admin-role-badge"
              style={{
                background: isAdmin ? 'rgba(45, 138, 78, 0.12)' : 'rgba(59, 130, 246, 0.12)',
                color: isAdmin ? '#2d8a4e' : '#3b82f6',
              }}
            >
              {isAdmin ? 'Admin' : 'Contributor'}
            </span>
          )}
        </div>

        <nav className="admin-topbar-tabs" aria-label="Admin navigation">
          {tabs.map((t) => (
            <button
              key={t.id}
              id={`admin-tab-${t.id}`}
              type="button"
              onClick={() => handleTabClick(t.id)}
              onMouseEnter={prefetchAdmin}
              onFocus={prefetchAdmin}
              className={`admin-tab-btn${activeTab === t.id ? ' active' : ''}`}
            >
              {t.label}
            </button>
          ))}
        </nav>

        <div className="admin-topbar-actions">
          <ThemeToggle />
          <button
            type="button"
            onClick={handleLogoutClick}
            className="admin-logout-btn"
          >
            Logout
          </button>
          <button
            type="button"
            className="admin-mobile-menu-btn"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close admin menu' : 'Open admin menu'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            ) : (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="3" y1="12" x2="21" y2="12" />
                <line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="admin-mobile-drawer">
          <div className="container admin-mobile-drawer-inner">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => handleTabClick(t.id)}
                className={`admin-mobile-tab-btn${activeTab === t.id ? ' active' : ''}`}
              >
                {t.label}
              </button>
            ))}
            <div className="admin-mobile-drawer-footer">
              <button
                type="button"
                onClick={handleLogoutClick}
                className="admin-mobile-logout-btn"
              >
                Logout
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
