import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';

const LOGO_ASSETS_URL = 'https://drive.google.com/drive/folders/1UloyRQUzwvK8cTO1VoTEIw8ObPyhQK0E';
const GITHUB_REPO_URL = 'https://github.com/ffdbproject/ffdb';

export default function ContactPage() {
  const siteOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const canonicalUrl = `${siteOrigin}/contact`;
  const pageJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ContactPage',
    name: 'Contact Us - FFDB',
    url: canonicalUrl,
    description: 'Contact the Flora and Fauna Database of Bangladesh (FFDB) team for inquiries, collaborations, press, or corrections.',
  };

  return (
    <div className="page-enter container" style={{ paddingTop: '40px', paddingBottom: '80px', maxWidth: '820px' }}>
      <Helmet>
        <title>Contact Us - FFDB</title>
        <meta name="description" content="Contact the Flora and Fauna Database of Bangladesh (FFDB) team for inquiries, collaborations, press, or corrections." />
        <meta property="og:title" content="Contact Us - FFDB" />
        <meta property="og:site_name" content="FFDB" />
        <meta property="og:description" content="Contact the Flora and Fauna Database of Bangladesh (FFDB) team for inquiries, collaborations, press, or corrections." />
        <meta property="og:type" content="website" />
        <meta property="og:url" content={canonicalUrl} />
        <meta property="og:image" content={`${siteOrigin}/og-fallback.png`} />
        <meta name="twitter:card" content="summary" />
        <meta name="twitter:title" content="Contact Us - FFDB" />
        <meta name="twitter:description" content="Contact the Flora and Fauna Database of Bangladesh (FFDB) team." />
        <link rel="canonical" href={canonicalUrl} />
        <script type="application/ld+json">{JSON.stringify(pageJsonLd)}</script>
      </Helmet>

      <section className="page-hero">
        <h1>Contact Us</h1>
        <p>Questions, research collaborations, press inquiries, or feedback are always welcome.</p>
      </section>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '24px', color: 'var(--text-secondary)', lineHeight: 1.65 }}>
        {/* Main Contact Card */}
        <section style={{
          background: 'var(--bg-card)',
          border: '1px solid var(--border-color)',
          borderRadius: 'var(--radius)',
          padding: '28px 32px',
          wordBreak: 'break-word',
        }}>
          <h2 style={{ fontSize: '20px', fontWeight: 700, margin: '0 0 8px 0', color: 'var(--text-primary)' }}>
            Get in Touch
          </h2>
          <p style={{ margin: '0 0 22px 0', fontSize: '14.5px', color: 'var(--text-secondary)' }}>
            Reach the FFDB team for general questions, institutional partnerships, contributor access, or privacy requests.
          </p>

          <div style={{ display: 'grid', gap: '16px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '12px', paddingBottom: '14px', borderBottom: '1px solid var(--border-color)' }}>
              <strong style={{ minWidth: '140px', color: 'var(--text-primary)', fontSize: '14px' }}>Email</strong>
              <a href="mailto:ffdbproject@gmail.com" style={{ color: 'var(--accent-primary)', textDecoration: 'none', fontWeight: 600 }}>
                ffdbproject@gmail.com
              </a>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '12px', paddingBottom: '14px', borderBottom: '1px solid var(--border-color)' }}>
              <strong style={{ minWidth: '140px', color: 'var(--text-primary)', fontSize: '14px' }}>Social Media</strong>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px', alignItems: 'center' }}>
                <a
                  href="https://www.facebook.com/ffdbproject"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: 'var(--text-primary)', textDecoration: 'none', fontSize: '14px', fontWeight: 500 }}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
                  </svg>
                  Facebook
                </a>
                <a
                  href="https://www.instagram.com/ffdbproject/"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: 'var(--text-primary)', textDecoration: 'none', fontSize: '14px', fontWeight: 500 }}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M7.75 2h8.5A5.75 5.75 0 0 1 22 7.75v8.5A5.75 5.75 0 0 1 16.25 22h-8.5A5.75 5.75 0 0 1 2 16.25v-8.5A5.75 5.75 0 0 1 7.75 2zm0 1.5A4.25 4.25 0 0 0 3.5 7.75v8.5a4.25 4.25 0 0 0 4.25 4.25h8.5a4.25 4.25 0 0 0 4.25-4.25v-8.5a4.25 4.25 0 0 0-4.25-4.25h-8.5zm8.9 1.85a1.05 1.05 0 1 1 0 2.1 1.05 1.05 0 0 1 0-2.1zM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10zm0 1.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z"/>
                  </svg>
                  Instagram
                </a>
                <a
                  href="https://www.linkedin.com/company/ffdbproject"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: 'var(--text-primary)', textDecoration: 'none', fontSize: '14px', fontWeight: 500 }}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.225 0z"/>
                  </svg>
                  LinkedIn
                </a>
                <a
                  href="https://youtube.com/@ffdbproject"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: 'var(--text-primary)', textDecoration: 'none', fontSize: '14px', fontWeight: 500 }}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>
                  </svg>
                  YouTube
                </a>
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '12px', paddingBottom: '14px', borderBottom: '1px solid var(--border-color)' }}>
              <strong style={{ minWidth: '140px', color: 'var(--text-primary)', fontSize: '14px' }}>Open Source</strong>
              <a href={GITHUB_REPO_URL} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent-primary)', textDecoration: 'none', fontWeight: 500 }}>
                github.com/ffdbproject/ffdb ↗
              </a>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '12px' }}>
              <strong style={{ minWidth: '140px', color: 'var(--text-primary)', fontSize: '14px' }}>Brand &amp; Press</strong>
              <a href={LOGO_ASSETS_URL} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent-primary)', textDecoration: 'none', fontWeight: 600 }}>
                Logo &amp; Wordmark Assets (Google Drive) ↗
              </a>
            </div>
          </div>
        </section>

        {/* Quick Routing Grid */}
        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px' }}>
          <div style={{
            padding: '24px',
            background: 'var(--accent-subtle)',
            borderRadius: 'var(--radius)',
            border: '1px solid rgba(var(--accent-primary-rgb), 0.2)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: '14px',
          }}>
            <div>
              <h3 style={{ fontSize: '17px', fontWeight: 700, margin: '0 0 8px 0', color: 'var(--accent-primary)' }}>
                Found a Data Error or Bug?
              </h3>
              <p style={{ margin: 0, fontSize: '14px' }}>
                Spotted an incorrect scientific name, status, or technical issue? Send a report directly to our review queue.
              </p>
            </div>
            <div>
              <Link to="/report-problem" className="btn btn-primary" style={{ display: 'inline-flex' }}>
                Report a Problem
              </Link>
            </div>
          </div>

          <div style={{
            padding: '24px',
            background: 'var(--bg-card)',
            borderRadius: 'var(--radius)',
            border: '1px solid var(--border-color)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: '14px',
          }}>
            <div>
              <h3 style={{ fontSize: '17px', fontWeight: 700, margin: '0 0 8px 0', color: 'var(--text-primary)' }}>
                Contribute Species Data
              </h3>
              <p style={{ margin: 0, fontSize: '14px' }}>
                Share species records, Bangla names, field observations, or photographs with proper attribution.
              </p>
            </div>
            <div>
              <Link to="/contribute" className="btn btn-secondary" style={{ display: 'inline-flex' }}>
                Contribute Data
              </Link>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
