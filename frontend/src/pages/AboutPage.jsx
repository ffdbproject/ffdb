import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import '../styles/pages/about-page.css';

const LOGO_ASSETS_URL = 'https://drive.google.com/drive/folders/1UloyRQUzwvK8cTO1VoTEIw8ObPyhQK0E';
const GITHUB_REPO_URL = 'https://github.com/ffdbproject/ffdb';

export default function AboutPage() {
  const siteOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const pageJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: 'About - FFDB',
    url: `${siteOrigin}/about`,
    description: 'Learn about Flora and Fauna Database of Bangladesh (FFDB), our mission, open licensing, brand assets, and conservation efforts.',
  };

  return (
    <div className="page-enter container" id="about-page" style={{ paddingTop: '40px', paddingBottom: '80px' }}>
      <Helmet>
        <title>About - FFDB</title>
        <meta name="description" content="Learn about Flora and Fauna Database of Bangladesh (FFDB), our mission, open licensing, brand assets, and conservation efforts." />
        <meta name="author" content="FFDB" />
        <meta property="og:title" content="About - FFDB" />
        <meta property="og:description" content="Learn about Flora and Fauna Database of Bangladesh (FFDB), our mission, open licensing, brand assets, and conservation efforts." />
        <meta property="og:type" content="website" />
        <meta property="og:url" content={`${siteOrigin}/about`} />
        <meta property="og:site_name" content="FFDB" />
        <meta property="og:image" content={`${siteOrigin}/og-fallback.png`} />
        <meta property="og:image:alt" content="Flora and Fauna Database of Bangladesh" />
        <meta name="twitter:card" content="summary" />
        <meta name="twitter:title" content="About - FFDB" />
        <meta name="twitter:description" content="Learn about Flora and Fauna Database of Bangladesh (FFDB), our mission, open licensing, brand assets, and conservation efforts." />
        <link rel="canonical" href={`${siteOrigin}/about`} />
        <script type="application/ld+json">{JSON.stringify(pageJsonLd)}</script>
      </Helmet>

      <section className="page-hero">
        <h1>About FFDB</h1>
        <p>Flora and Fauna Database of Bangladesh — open biodiversity knowledge for research, education, and conservation.</p>
      </section>

      <div style={{ maxWidth: '760px', margin: '0 auto' }}>
        <div className="about-content" style={{ paddingBottom: 0 }}>
          {/* What is FFDB */}
          <section className="about-section">
            <h2 className="about-section-title">What is FFDB?</h2>
            <p className="about-section-text">
              The <strong>Flora and Fauna Database of Bangladesh (FFDB)</strong> is an open, community-curated biodiversity information platform dedicated to documenting Bangladesh&apos;s rich natural heritage. Each species record brings together verified taxonomy, Bangla and English common names, global and national conservation status, habitat details, interactive distribution maps, specimen sex identification, video and audio vocalizations, and reference links.
            </p>
            <p className="about-section-text">
              To maintain scientific accuracy, records are cross-referenced with authoritative biodiversity repositories including GBIF, Catalogue of Life, the IUCN Red List, Wikidata, and iNaturalist, alongside peer-reviewed regional literature.
            </p>
          </section>

          {/* Mission */}
          <section className="about-section">
            <h2 className="about-section-title">Our Mission</h2>
            <p className="about-section-text">
              To compile, verify, and share accurate, evidence-based biodiversity information about Bangladesh&apos;s flora and fauna—making reliable species data freely accessible to students, researchers, educators, conservationists, and the public.
            </p>
          </section>

          {/* Vision */}
          <section className="about-section">
            <h2 className="about-section-title">Our Vision</h2>
            <p className="about-section-text">
              A comprehensive, continually updated open biodiversity repository that empowers communities, researchers, and policymakers to understand, protect, and sustainably manage Bangladesh&apos;s ecosystems.
            </p>
          </section>

          {/* Open Data & Open Source */}
          <section className="about-section">
            <h2 className="about-section-title">Open Data &amp; Open Source</h2>
            <p className="about-section-text">
              FFDB is built for openness and long-term public access:
            </p>
            <ul className="about-feature-list">
              <li>
                <strong>Open Content (CC BY 4.0):</strong> Species data and original written content are licensed under{' '}
                <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent-primary)', fontWeight: 600 }}>
                  Creative Commons Attribution 4.0
                </a>
                , allowing free sharing and adaptation with attribution.
              </li>
              <li>
                <strong>Open Source Software:</strong> The platform is powered by{' '}
                <a href={GITHUB_REPO_URL} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent-primary)', fontWeight: 600 }}>
                  FFDB open source software
                </a>{' '}
                on GitHub.
              </li>
              <li>
                <strong>Public API &amp; Darwin Core Archive (DwCA):</strong> Developers and researchers can query species data programmatically or download complete datasets (JSON, CSV, and DwCA) through our{' '}
                <Link to="/api-docs" style={{ color: 'var(--accent-primary)', fontWeight: 600 }}>
                  API documentation
                </Link>
                .
              </li>
              <li>
                <strong>Python &amp; R Research Packages:</strong> Analyze FFDB biodiversity data directly in Python or R with local caching and example notebooks using{' '}
                <a href="https://github.com/ffdbproject/pyffdb" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent-primary)', fontWeight: 600 }}>
                  pyffdb
                </a>{' '}
                and{' '}
                <a href="https://github.com/ffdbproject/rffdb" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent-primary)', fontWeight: 600 }}>
                  rffdb
                </a>
                .
              </li>
            </ul>
          </section>

          {/* What FFDB Is NOT */}
          <section className="about-section">
            <h2 className="about-section-title">What FFDB Is Not</h2>
            <p className="about-section-text">
              FFDB is not a commercial marketplace, species trading platform, or product directory. We do not buy, sell, broker, or promote the sale of wildlife, plants, or biological materials in any form.
            </p>
            <p className="about-section-text">
              FFDB is also not a legal authority or a replacement for official government records, permits, or conservation regulations. Decisions involving compliance, protected status, legal trade, or enforcement should always be verified with the relevant national authorities and official publications.
            </p>
          </section>

          {/* Brand & Logo Assets */}
          <section className="about-section">
            <h2 className="about-section-title">Logo &amp; Wordmark Assets</h2>
            <p className="about-section-text">
              Need official FFDB logos or wordmarks for academic citations, presentations, press coverage, or partner materials? Download the official brand assets package below.
            </p>
            <div style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              borderRadius: 'var(--radius)',
              padding: '24px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '16px',
            }}>
              <div>
                <h3 style={{ fontSize: '16px', fontWeight: 700, margin: '0 0 4px 0', color: 'var(--text-primary)' }}>
                  Official FFDB Brand Kit
                </h3>
                <p style={{ margin: 0, fontSize: '13.5px', color: 'var(--text-secondary)' }}>
                  Includes primary logo, wordmark variations, and high-resolution formats on Google Drive.
                </p>
              </div>
              <a
                href={LOGO_ASSETS_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="cta-button cta-secondary"
                style={{ padding: '10px 20px', fontSize: '14px' }}
              >
                Open Logo &amp; Wordmark Assets
              </a>
            </div>
          </section>

          {/* Call to Action */}
          <section className="about-section about-cta" style={{ marginBottom: 0 }}>
            <h2 className="about-section-title">Get Involved</h2>
            <p className="about-section-text">
              FFDB is a community project. Whether you&apos;re a researcher, educator, photographer, or wildlife enthusiast, you can help us build a more complete picture of Bangladesh&apos;s biodiversity.
            </p>
            <div className="cta-buttons">
              <Link to="/contribute" className="cta-button cta-primary">
                Contribute Species Data
              </Link>
              <Link to="/report-problem" className="cta-button cta-secondary">
                Report an Issue
              </Link>
              <Link to="/donate" className="cta-button cta-secondary">
                Support FFDB
              </Link>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
