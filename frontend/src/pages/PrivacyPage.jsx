import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';

export default function PrivacyPage() {
  const siteOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const canonicalUrl = `${siteOrigin}/privacy`;
  const pageJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: 'Privacy Policy - FFDB',
    url: canonicalUrl,
    description: 'Privacy Policy for the Flora and Fauna Database of Bangladesh (FFDB), detailing cookies, browser storage, user submissions, and third-party services.',
  };

  return (
    <div className="page-enter container" style={{ paddingTop: '40px', paddingBottom: '80px', maxWidth: '800px' }}>
      <Helmet>
        <title>Privacy Policy - FFDB</title>
        <meta name="description" content="Privacy Policy for the Flora and Fauna Database of Bangladesh (FFDB), detailing cookies, browser storage, user submissions, and third-party services." />
        <meta property="og:title" content="Privacy Policy - FFDB" />
        <meta property="og:site_name" content="FFDB" />
        <meta property="og:description" content="How FFDB handles information, essential cookies, local storage, and user privacy." />
        <meta property="og:type" content="website" />
        <meta property="og:url" content={canonicalUrl} />
        <meta property="og:image" content={`${siteOrigin}/og-fallback.png`} />
        <meta name="twitter:card" content="summary" />
        <meta name="twitter:title" content="Privacy Policy - FFDB" />
        <meta name="twitter:description" content="How FFDB handles information, essential cookies, local storage, and user privacy." />
        <link rel="canonical" href={canonicalUrl} />
        <script type="application/ld+json">{JSON.stringify(pageJsonLd)}</script>
      </Helmet>

      <section className="page-hero">
        <h1>Privacy Policy</h1>
        <p>How FFDB handles information, essential cookies, and protects user privacy. Last updated: December 2026.</p>
      </section>

      <div className="content-block" style={{ lineHeight: 1.7, color: 'var(--text-secondary)' }}>
        <p style={{ marginBottom: '16px' }}>
          The Flora and Fauna Database of Bangladesh (FFDB) is an open-source, non-commercial biodiversity platform. We respect your privacy, do not sell personal data, and do not run third-party advertising or behavioral tracking scripts.
        </p>

        <h2 style={{ fontSize: '22px', fontWeight: 700, marginTop: '32px', marginBottom: '12px', color: 'var(--text-primary)' }}>
          1. Information We Collect
        </h2>
        <ul style={{ paddingLeft: '24px', marginBottom: '16px' }}>
          <li style={{ marginBottom: '8px' }}>
            <strong>Community Species Submissions:</strong> When you submit a species record via the <Link to="/contribute" style={{ color: 'var(--accent-primary)' }}>Contribute</Link> page, we store the submitted taxonomic and ecological data in our database for editorial review.
          </li>
          <li style={{ marginBottom: '8px' }}>
            <strong>Problem Reports:</strong> When you use the <Link to="/report-problem" style={{ color: 'var(--accent-primary)' }}>Report a Problem</Link> form, we collect your report title, description, and optional email address. Your email address is used strictly to follow up on your report and is never published publicly.
          </li>
          <li style={{ marginBottom: '8px' }}>
            <strong>Server Logs &amp; Security:</strong> Standard web server and API rate-limiting logs (such as IP addresses and request paths) are temporarily processed in memory or server logs to protect the platform against abuse and automated scraping.
          </li>
        </ul>

        <h2 style={{ fontSize: '22px', fontWeight: 700, marginTop: '32px', marginBottom: '12px', color: 'var(--text-primary)' }}>
          2. Cookies &amp; Browser Storage
        </h2>
        <p style={{ marginBottom: '12px' }}>
          FFDB uses only strictly necessary cookies and browser storage to make the site function properly:
        </p>
        <ul style={{ paddingLeft: '24px', marginBottom: '16px' }}>
          <li style={{ marginBottom: '8px' }}>
            <strong>Authentication Cookie (<code>admin_token</code>):</strong> An <code>HttpOnly</code>, <code>SameSite=Strict</code> session cookie set only when an administrator or contributor signs in to manage records. Public visitors do not receive authentication cookies.
          </li>
          <li style={{ marginBottom: '8px' }}>
            <strong>Theme Preference (<code>ffdb_theme</code>):</strong> Stored in your browser&apos;s <code>localStorage</code> to remember your light or dark mode choice.
          </li>
          <li style={{ marginBottom: '8px' }}>
            <strong>Cookie &amp; Notice Preferences (<code>ffdb_cookie_consent</code>, <code>ffdb_notice_dismissed_*</code>):</strong> Stored in <code>localStorage</code> so banners you dismiss do not reappear on every page load.
          </li>
          <li style={{ marginBottom: '8px' }}>
            <strong>Navigation State (<code>ffdb_return_path</code>, <code>ffdb_return_scroll_y</code>):</strong> Stored temporarily in <code>sessionStorage</code> to restore your scroll position when navigating back from a species page.
          </li>
        </ul>

        <h2 style={{ fontSize: '22px', fontWeight: 700, marginTop: '32px', marginBottom: '12px', color: 'var(--text-primary)' }}>
          3. Third-Party Services &amp; External Links
        </h2>
        <p style={{ marginBottom: '12px' }}>
          Certain features load resources from or link to external services, which operate under their own privacy policies:
        </p>
        <ul style={{ paddingLeft: '24px', marginBottom: '16px' }}>
          <li style={{ marginBottom: '8px' }}>
            <strong>Map Tiles &amp; Typography:</strong> Species distribution maps load tiles from OpenStreetMap, and fonts are loaded from Google Fonts.
          </li>
          <li style={{ marginBottom: '8px' }}>
            <strong>External Biodiversity Databases &amp; Media:</strong> Species pages display images, audio recordings, and links referencing Wikimedia Commons, Xeno-canto, GBIF, IUCN Red List, iNaturalist, Catalogue of Life, EOL, POWO, WFO, and BOLD Systems.
          </li>
          <li style={{ marginBottom: '8px' }}>
            <strong>Embedded Video &amp; Audio Playback:</strong> Species video popups (such as privacy-enhanced YouTube embeds via <code>youtube-nocookie.com</code> or Vimeo) and external audio streams are only loaded when you explicitly click to open or play them, at which point those providers receive your standard request metadata under their own privacy policies.
          </li>
          <li style={{ marginBottom: '8px' }}>
            <strong>Donations &amp; Public Ledger:</strong> Links on the <Link to="/donate" style={{ color: 'var(--accent-primary)' }}>Donate</Link> page direct to SupportKori and our public Google Sheets financial transparency ledger.
          </li>
        </ul>

        <h2 style={{ fontSize: '22px', fontWeight: 700, marginTop: '32px', marginBottom: '12px', color: 'var(--text-primary)' }}>
          4. Data Retention &amp; Contact
        </h2>
        <p style={{ marginBottom: '16px' }}>
          Published biodiversity records remain available as an open educational archive under CC BY 4.0. If you submitted a problem report or personal contact inquiry and would like your email or contact details removed, please reach out via our <Link to="/contact" style={{ color: 'var(--accent-primary)' }}>Contact Us</Link> page.
        </p>
      </div>
    </div>
  );
}
