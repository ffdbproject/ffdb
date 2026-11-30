import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';

const CONSENT_STORAGE_KEY = 'ffdb_cookie_consent';

const bannerBtnBase = {
  fontFamily: 'inherit',
  fontSize: '12.5px',
  fontWeight: 600,
  lineHeight: 1.2,
  borderRadius: '8px',
  padding: '8px 14px',
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  whiteSpace: 'nowrap',
  transition: 'opacity 0.15s ease, background-color 0.15s ease, border-color 0.15s ease',
  margin: 0,
};

export default function CookieBanner() {
  const [isVisible, setIsVisible] = useState(false);
  const [showDetails, setShowDetails] = useState(false);

  useEffect(() => {
    try {
      const consent = localStorage.getItem(CONSENT_STORAGE_KEY);
      if (!consent) {
        setIsVisible(true);
      }
    } catch {
      // Ignore storage access errors in restricted environments
    }
  }, []);

  const saveConsent = (level) => {
    try {
      localStorage.setItem(
        CONSENT_STORAGE_KEY,
        JSON.stringify({
          level,
          acceptedAt: new Date().toISOString(),
        })
      );
    } catch {
      // Ignore storage access errors
    }
    setIsVisible(false);
  };

  if (!isVisible) return null;

  return (
    <div
      className="ffdb-cookie-wrap"
      style={{
        position: 'fixed',
        bottom: '16px',
        left: 0,
        right: 0,
        display: 'flex',
        justifyContent: 'center',
        padding: '0 16px',
        zIndex: 9999,
        pointerEvents: 'none',
      }}
    >
      <style>{`
        .ffdb-cookie-actions {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding-top: 2px;
        }
        .ffdb-cookie-primary-group {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-left: auto;
        }
        @media (max-width: 520px) {
          .ffdb-cookie-wrap {
            bottom: 12px !important;
            padding: 0 12px !important;
          }
          .ffdb-cookie-actions {
            flex-direction: column-reverse;
            align-items: stretch;
          }
          .ffdb-cookie-primary-group {
            margin-left: 0;
            width: 100%;
          }
          .ffdb-cookie-primary-group button {
            flex: 1 1 0;
          }
          .ffdb-cookie-details-btn {
            width: 100%;
          }
        }
      `}</style>
      <aside
        role="dialog"
        aria-label="Cookie and Storage Notice"
        style={{
          pointerEvents: 'auto',
          width: '100%',
          maxWidth: '580px',
          background: 'var(--bg-card)',
          color: 'var(--text-primary)',
          padding: '16px 18px',
          borderRadius: '12px',
          boxShadow: '0 14px 44px rgba(0, 0, 0, 0.24)',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
          border: '1px solid var(--border-color)',
          boxSizing: 'border-box',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
          <div
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '9px',
              background: 'var(--accent-subtle)',
              color: 'var(--accent-primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              marginTop: '2px',
            }}
            aria-hidden="true"
          >
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            </svg>
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h4 style={{ margin: '0 0 4px 0', fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)' }}>
              Cookies &amp; Browser Storage Notice
            </h4>
            <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              FFDB uses strictly necessary storage for theme preferences, navigation state, and secure editor authentication. We do not use advertising or tracking cookies. Read our{' '}
              <Link to="/privacy" style={{ color: 'var(--accent-primary)', textDecoration: 'underline', fontWeight: 500 }}>
                Privacy Policy
              </Link>
              .
            </p>
          </div>
        </div>

        {showDetails && (
          <div
            style={{
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-color)',
              borderRadius: '8px',
              padding: '10px 12px',
              fontSize: '12px',
              color: 'var(--text-secondary)',
              lineHeight: 1.5,
            }}
          >
            <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginBottom: '4px' }}>
              What we store locally:
            </div>
            <ul style={{ margin: 0, paddingLeft: '18px' }}>
              <li><strong>Essential Cookie (<code>admin_token</code>):</strong> Only set when admins/contributors sign in.</li>
              <li><strong>Preferences (<code>ffdb_theme</code>, <code>ffdb_cookie_consent</code>):</strong> Remembers dark/light mode and dismissed notices.</li>
              <li><strong>Navigation (<code>ffdb_return_*</code>):</strong> Restores scroll position when returning to species lists.</li>
            </ul>
          </div>
        )}

        <div className="ffdb-cookie-actions">
          <button
            type="button"
            className="ffdb-cookie-details-btn"
            onClick={() => setShowDetails((prev) => !prev)}
            style={{
              ...bannerBtnBase,
              background: 'transparent',
              color: 'var(--text-secondary)',
              border: '1px solid var(--border-color)',
            }}
          >
            {showDetails ? 'Hide Details' : 'Cookie Details'}
          </button>

          <div className="ffdb-cookie-primary-group">
            <button
              type="button"
              onClick={() => saveConsent('essential')}
              style={{
                ...bannerBtnBase,
                background: 'var(--bg-secondary)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-color)',
              }}
            >
              Essential Only
            </button>
            <button
              type="button"
              onClick={() => saveConsent('all')}
              style={{
                ...bannerBtnBase,
                background: 'var(--accent-primary)',
                color: '#ffffff',
                border: '1px solid var(--accent-primary)',
              }}
            >
              Accept
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}
