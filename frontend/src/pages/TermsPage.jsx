import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';

export default function TermsPage() {
  const siteOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const canonicalUrl = `${siteOrigin}/terms`;
  const pageJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: 'Terms of Service - FFDB',
    url: canonicalUrl,
    description: 'Terms of Service for the Flora and Fauna Database of Bangladesh (FFDB), covering CC BY 4.0 content licensing, GNU AGPLv3 software, media attribution, and API usage.',
  };

  return (
    <div className="page-enter container" style={{ paddingTop: '40px', paddingBottom: '80px', maxWidth: '800px' }}>
      <Helmet>
        <title>Terms of Service - FFDB</title>
        <meta name="description" content="Terms of Service for the Flora and Fauna Database of Bangladesh (FFDB), covering CC BY 4.0 content licensing, GNU AGPLv3 software, media attribution, and API usage." />
        <meta property="og:title" content="Terms of Service - FFDB" />
        <meta property="og:site_name" content="FFDB" />
        <meta property="og:description" content="Terms for using, sharing, and contributing to the Flora and Fauna Database of Bangladesh (FFDB)." />
        <meta property="og:type" content="website" />
        <meta property="og:url" content={canonicalUrl} />
        <meta property="og:image" content={`${siteOrigin}/og-fallback.png`} />
        <meta name="twitter:card" content="summary" />
        <meta name="twitter:title" content="Terms of Service - FFDB" />
        <meta name="twitter:description" content="Terms for using, sharing, and contributing to the Flora and Fauna Database of Bangladesh (FFDB)." />
        <link rel="canonical" href={canonicalUrl} />
        <script type="application/ld+json">{JSON.stringify(pageJsonLd)}</script>
      </Helmet>

      <section className="page-hero">
        <h1>Terms of Service</h1>
        <p>The terms and licensing for using, sharing, and contributing to FFDB. Last updated: November 2026.</p>
      </section>

      <div className="content-block" style={{ lineHeight: 1.7, color: 'var(--text-secondary)' }}>
        <p style={{ marginBottom: '16px' }}>
          By accessing and using the Flora and Fauna Database of Bangladesh (FFDB), you agree to comply with the following terms, open licenses, and community guidelines.
        </p>

        <h2 style={{ fontSize: '22px', fontWeight: 700, marginTop: '32px', marginBottom: '12px', color: 'var(--text-primary)' }}>
          1. Open Data &amp; Software Licensing
        </h2>
        <ul style={{ paddingLeft: '24px', marginBottom: '16px' }}>
          <li style={{ marginBottom: '8px' }}>
            <strong>Database Content (CC BY 4.0):</strong> Unless otherwise noted, structured species records, descriptions, and datasets on FFDB are licensed under the <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent-primary)' }}>Creative Commons Attribution 4.0 International License (CC BY 4.0)</a>. You are free to share and adapt the data for research or educational use with appropriate attribution to FFDB.
          </li>
          <li style={{ marginBottom: '8px' }}>
            <strong>Media &amp; Photographs:</strong> Species images remain the property of their respective photographers, institutions, or upstream sources (such as Wikimedia Commons and GBIF) and are governed by the individual license and credit displayed with each image.
          </li>
          <li style={{ marginBottom: '8px' }}>
            <strong>Open Source Software (GNU AGPLv3):</strong> The FFDB web application and API source code are open source under the GNU Affero General Public License v3.0 and hosted on <a href="https://github.com/ffdbproject/ffdb" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent-primary)' }}>GitHub</a>.
          </li>
        </ul>

        <h2 style={{ fontSize: '22px', fontWeight: 700, marginTop: '32px', marginBottom: '12px', color: 'var(--text-primary)' }}>
          2. Public API &amp; Data Dump Usage
        </h2>
        <p style={{ marginBottom: '16px' }}>
          Our <Link to="/api-docs" style={{ color: 'var(--accent-primary)' }}>REST API</Link> and public data dump endpoints are provided free of charge for researchers, students, and developers. To keep the service reliable for everyone, automated requests are subject to rate limits. You agree not to attempt denial-of-service attacks, bypass rate limits, or probe administrative endpoints.
        </p>

        <h2 style={{ fontSize: '22px', fontWeight: 700, marginTop: '32px', marginBottom: '12px', color: 'var(--text-primary)' }}>
          3. User Contributions
        </h2>
        <p style={{ marginBottom: '16px' }}>
          When you submit species information or problem reports to FFDB, you confirm that the submission is accurate to the best of your knowledge and does not infringe third-party copyrights. Submitted species entries are reviewed by editors before publication and are released under CC BY 4.0 once published.
        </p>

        <h2 style={{ fontSize: '22px', fontWeight: 700, marginTop: '32px', marginBottom: '12px', color: 'var(--text-primary)' }}>
          4. Educational Reference &amp; Disclaimer
        </h2>
        <p style={{ marginBottom: '16px' }}>
          FFDB is an educational and scientific reference database. Information on FFDB does not constitute legal, regulatory, wildlife-permit, or medical/toxicological advice (for example, regarding plant edibility or venomous species). FFDB and its contributors are not liable for any direct or indirect damages arising from the use of this platform.
        </p>
      </div>
    </div>
  );
}
