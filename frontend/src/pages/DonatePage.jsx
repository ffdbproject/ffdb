// ============================================================
// FFDB - Flora and Fauna Database of Bangladesh
// Donate / Support Page
// ============================================================

import { useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import '../styles/pages/donate-page.css';

export default function DonatePage() {
  const [copiedMethod, setCopiedMethod] = useState(null);

  const siteOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const canonicalUrl = `${siteOrigin}/donate`;

  const pageJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: 'Donate - FFDB',
    url: canonicalUrl,
    description: 'Support the Flora and Fauna Database of Bangladesh (FFDB). Help keep our open-source biodiversity catalog and public API free, fast, and accessible.',
  };

  const handleCopy = (text, method) => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => {
        setCopiedMethod(method);
        setTimeout(() => setCopiedMethod(null), 2500);
      }).catch(() => {
        prompt('Copy number:', text);
      });
    } else {
      prompt('Copy number:', text);
    }
  };

  return (
    <div className="page-enter container donate-page" id="donate-page">
      <Helmet>
        <title>Donate - FFDB</title>
        <meta
          name="description"
          content="Support the Flora and Fauna Database of Bangladesh (FFDB). Help fund server hosting, data preservation, and open-source biodiversity research across Bangladesh."
        />
        <meta name="author" content="FFDB" />
        <meta property="og:title" content="Donate - FFDB" />
        <meta
          property="og:description"
          content="Support FFDB's open-source biodiversity initiative. Donate via SupportKori, bKash, or Nagad."
        />
        <meta property="og:type" content="website" />
        <meta property="og:url" content={canonicalUrl} />
        <meta property="og:site_name" content="FFDB" />
        <meta property="og:image" content={`${siteOrigin}/og-fallback.png`} />
        <meta property="og:image:alt" content="Donate to FFDB" />
        <meta name="twitter:card" content="summary" />
        <meta name="twitter:title" content="Donate - FFDB" />
        <meta
          name="twitter:description"
          content="Support FFDB's open-source biodiversity initiative. Donate via SupportKori, bKash, or Nagad."
        />
        <link rel="canonical" href={canonicalUrl} />
        <script type="application/ld+json">{JSON.stringify(pageJsonLd)}</script>
      </Helmet>

      {/* Hero Header */}
      <section className="donate-hero">
        <h1 className="donate-hero-title">Support FFDB</h1>
        <p className="donate-hero-subtitle">
          The Flora and Fauna Database of Bangladesh (FFDB) is an independent, non-profit, and open-source project. 
          Your support directly fuels our servers, data verification, and public API access for researchers, students, and conservationists.
        </p>
      </section>

      {/* Why Support FFDB Cards */}
      <div className="donate-info-grid">
        <div className="donate-info-card">
          <div className="donate-info-icon">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="2" y="2" width="20" height="8" rx="2" ry="2"/>
              <rect x="2" y="14" width="20" height="8" rx="2" ry="2"/>
              <line x1="6" y1="6" x2="6.01" y2="6"/>
              <line x1="6" y1="18" x2="6.01" y2="18"/>
            </svg>
          </div>
          <h2 className="donate-info-title">Server & Cloud Infrastructure</h2>
          <p className="donate-info-text">
            PostgreSQL database hosting, Redis caching, image proxying, automated daily backups, and maintaining high-speed access across Bangladesh.
          </p>
        </div>

        <div className="donate-info-card">
          <div className="donate-info-icon">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm1 14.93V17a1 1 0 0 1-2 0v-.07A7 7 0 0 1 5.07 11H5a1 1 0 0 1 0-2h.07A7 7 0 0 1 11 5.07V5a1 1 0 0 1 2 0v.07A7 7 0 0 1 18.93 11H19a1 1 0 0 1 0 2h-.07A7 7 0 0 1 13 16.93z"/>
            </svg>
          </div>
          <h2 className="donate-info-title">100% Free & Open Data</h2>
          <p className="donate-info-text">
            All species data is licensed under CC BY 4.0 and our code is open source under GNU AGPLv3. We refuse paywalls, tracking ads, or subscription barriers.
          </p>
        </div>

        <div className="donate-info-card">
          <div className="donate-info-icon">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
              <polyline points="14 2 14 8 20 8"/>
              <line x1="16" y1="13" x2="8" y2="13"/>
              <line x1="16" y1="17" x2="8" y2="17"/>
              <polyline points="10 9 9 9 8 9"/>
            </svg>
          </div>
          <h2 className="donate-info-title">Research & Data Verification</h2>
          <p className="donate-info-text">
            Cross-referencing IUCN Red List statuses, binomial nomenclature checks, photographic attribution, and building complete datasets for flora & fauna in Bangladesh.
          </p>
        </div>

        <div className="donate-info-card">
          <div className="donate-info-icon">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path>
              <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path>
            </svg>
          </div>
          <h2 className="donate-info-title">Books, Journals & Scientific Literature</h2>
          <p className="donate-info-text">
            Purchasing specialized botanical & zoological books, field guides, academic journal access, and reference publications to provide thorough and accurate information.
          </p>
        </div>
      </div>

      {/* Donation Methods Section */}
      <h2 className="donate-section-title">Ways to Donate</h2>
      <p className="donate-section-subtitle">
        Choose your preferred platform or mobile banking method below:
      </p>

      <div className="donate-methods-grid">
        {/* SupportKori Card */}
        <div className="donate-method-card supportkori">
          <div className="donate-method-header">
            <span className="donate-method-badge supportkori">Cards & MFS</span>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ff5e3a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 8h1a4 4 0 0 1 0 8h-1"></path>
              <path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z"></path>
              <line x1="6" y1="1" x2="6" y2="4"></line>
              <line x1="10" y1="1" x2="10" y2="4"></line>
              <line x1="14" y1="1" x2="14" y2="4"></line>
            </svg>
          </div>
          <h3 className="donate-method-name">SupportKori</h3>
          <p className="donate-method-desc">
            Support us through SupportKori, a creator platform accepting both local payment methods (bKash, Nagad, Cards) and international credit/debit cards.
          </p>
          <a
            href="https://www.supportkori.com/ffdb"
            target="_blank"
            rel="noopener noreferrer"
            className="supportkori-btn"
          >
            <span>Support on SupportKori</span>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="7" y1="17" x2="17" y2="7"></line>
              <polyline points="7 7 17 7 17 17"></polyline>
            </svg>
          </a>
        </div>

        {/* bKash Card */}
        <div className="donate-method-card bkash">
          <div className="donate-method-header">
            <span className="donate-method-badge bkash">Personal bKash</span>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="#e2136e">
              <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 14h-2v-2h2v2zm0-4h-2V7h2v5z"/>
            </svg>
          </div>
          <h3 className="donate-method-name">bKash (Send Money)</h3>
          <p className="donate-method-desc">
            Send directly using the <strong>Send Money</strong> option in your bKash mobile app.
          </p>
          <div className="donate-number-box">
            <span className="donate-number">01643755362</span>
            <button
              type="button"
              className={`donate-copy-btn ${copiedMethod === 'bkash' ? 'copied' : ''}`}
              onClick={() => handleCopy('01643755362', 'bkash')}
              title="Copy bKash number"
            >
              {copiedMethod === 'bkash' ? (
                <>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <polyline points="20 6 9 17 4 12"/>
                  </svg>
                  <span>Copied!</span>
                </>
              ) : (
                <>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/>
                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
                  </svg>
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
          <div className="donate-instructions">
            Account Type: <strong>Personal</strong> · Reference: <code>FFDB</code>
          </div>
        </div>

        {/* Nagad Card */}
        <div className="donate-method-card nagad">
          <div className="donate-method-header">
            <span className="donate-method-badge nagad">Personal Nagad</span>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="#f7941d">
              <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 14h-2v-2h2v2zm0-4h-2V7h2v5z"/>
            </svg>
          </div>
          <h3 className="donate-method-name">Nagad (Send Money)</h3>
          <p className="donate-method-desc">
            Send directly using the <strong>Send Money</strong> option in your Nagad mobile app.
          </p>
          <div className="donate-number-box">
            <span className="donate-number">01571214187</span>
            <button
              type="button"
              className={`donate-copy-btn ${copiedMethod === 'nagad' ? 'copied' : ''}`}
              onClick={() => handleCopy('01571214187', 'nagad')}
              title="Copy Nagad number"
            >
              {copiedMethod === 'nagad' ? (
                <>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <polyline points="20 6 9 17 4 12"/>
                  </svg>
                  <span>Copied!</span>
                </>
              ) : (
                <>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/>
                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
                  </svg>
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
          <div className="donate-instructions">
            Account Type: <strong>Personal</strong> · Reference: <code>FFDB</code>
          </div>
        </div>
      </div>

      {/* Financial Transparency Section (matching About page 'Get Involved' vibe) */}
      <section className="donate-cta">
        <h2 className="donate-cta-title">Financial Transparency</h2>
        <p className="donate-cta-text">
          We practice 100% open accounting. Every donation received and every operational expense (server hosting, domain renewals, reference literature, and field research) is tracked live in our public spreadsheet ledger.
        </p>
        <div className="donate-cta-buttons">
          <a
            href="https://docs.google.com/spreadsheets/d/11l51pcM9LQA2RYYOrIFtL3OOJDlNeyAyM2pDNHDjPm8/"
            target="_blank"
            rel="noopener noreferrer"
            className="donate-cta-btn donate-cta-primary"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
              <line x1="3" y1="9" x2="21" y2="9"></line>
              <line x1="3" y1="15" x2="21" y2="15"></line>
              <line x1="9" y1="3" x2="9" y2="21"></line>
              <line x1="15" y1="3" x2="15" y2="21"></line>
            </svg>
            <span>View Public Financial Ledger</span>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="7" y1="17" x2="17" y2="7"></line>
              <polyline points="7 7 17 7 17 17"></polyline>
            </svg>
          </a>
        </div>
      </section>

      {/* Open Source / GitHub Contribution Box */}
      <div className="donate-opensource-box">
        <h3 className="donate-opensource-title">Want to contribute code or report findings?</h3>
        <p className="donate-opensource-text">
          If you are a developer, researcher, or student, you can also support FFDB by contributing species data, reviewing pull requests, reporting taxonomic corrections, or starring our repository on GitHub.
        </p>
        <div className="donate-opensource-links">
          <a
            href="https://github.com/ffdbproject/ffdb"
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-secondary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
              <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"/>
            </svg>
            <span>Star on GitHub</span>
          </a>
          <Link
            to="/contribute"
            className="btn btn-primary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}
          >
            <span>Contribute Species Data</span>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <line x1="5" y1="12" x2="19" y2="12"></line>
              <polyline points="12 5 19 12 12 19"></polyline>
            </svg>
          </Link>
        </div>
      </div>
    </div>
  );
}
