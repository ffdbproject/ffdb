// ============================================================
// FFDB - Flora and Fauna Database of Bangladesh
// Bot/Scraper Prerender Middleware
//
// For species detail routes, inject SEO metadata directly into
// the built SPA HTML shell so both bots and metadata validators
// can read OG/Twitter/JSON-LD without executing JavaScript.
// ============================================================

const fsp = require('fs/promises');
const path = require('path');
const { pool } = require('../config/db');
const { getPublicOrigin } = require('../utils/origin');
const { splitOtherNames } = require('../utils/normalize');

const INDEX_HTML_PATH = path.join(__dirname, '..', '..', '..', 'frontend', 'dist', 'index.html');
let cachedIndexTemplate = null;

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeJsonLdString(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

function toWikimediaOgSize(url, targetWidth = 960) {
  if (!url || !url.includes('wikimedia.org')) return url;
  const cleanUrl = url.split('?')[0].replace(/^http:\/\//i, 'https://');
  if (cleanUrl.includes('/thumb/')) {
    return cleanUrl.replace(/\/\d+px-([^/]+)$/i, `/${targetWidth}px-$1`);
  }
  const match = cleanUrl.match(
    /^https:\/\/upload\.wikimedia\.org\/wikipedia\/([^/]+)\/([a-f0-9]\/[a-f0-9]{2})\/([^/]+)$/i
  );
  if (match && !/\.(svg|gif)$/i.test(match[3])) {
    const [, project, hashPath, filename] = match;
    return `https://upload.wikimedia.org/wikipedia/${project}/thumb/${hashPath}/${filename}/${targetWidth}px-${filename}`;
  }
  return cleanUrl;
}

function resolvePublicImageUrl(imageUrl, domain) {
  if (!imageUrl) {
    return '';
  }

  // For OG/Twitter meta tags, use the DIRECT image URL (upgrading Wikimedia thumbs to 960px).
  if (imageUrl.startsWith('http://') || imageUrl.startsWith('https://')) {
    return toWikimediaOgSize(imageUrl, 960);
  }

  return imageUrl.startsWith('/') ? `${domain}${imageUrl}` : `${domain}/${imageUrl}`;
}

async function getIndexTemplate() {
  if (cachedIndexTemplate) return cachedIndexTemplate;
  cachedIndexTemplate = await fsp.readFile(INDEX_HTML_PATH, 'utf8');
  return cachedIndexTemplate;
}

function injectSpeciesMetaIntoHtml(templateHtml, meta) {
  const {
    pageTitle,
    socialTitle,
    description,
    canonicalUrl,
    imageUrl,
    fallbackImageUrl,
    displayName,
    pageJsonLd,
    organizationJsonLd,
    jsonLd,
    breadcrumbJsonLd,
    articleJsonLd,
    prerenderData,
    bodyHtml,
  } = meta;

  const safePageTitle = escapeHtml(pageTitle);
  const safeSocialTitle = escapeHtml(socialTitle || pageTitle);
  const safeDescription = escapeHtml(description);
  const safeCanonicalUrl = escapeHtml(canonicalUrl);
  const safeDisplayName = escapeHtml(displayName);
  const safeImageUrl = escapeHtml(imageUrl || fallbackImageUrl || '');

  const injectedHead = `
    <title data-server-rendered="true">${safePageTitle}</title>
    <meta data-server-rendered="true" name="description" content="${safeDescription}">
    <meta data-server-rendered="true" property="og:title" content="${safeSocialTitle}">
    <meta data-server-rendered="true" property="og:description" content="${safeDescription}">
    <meta data-server-rendered="true" property="og:type" content="article">
    <meta data-server-rendered="true" property="og:url" content="${safeCanonicalUrl}">
    <meta data-server-rendered="true" property="og:site_name" content="FFDB">
    <meta data-server-rendered="true" property="og:image" content="${safeImageUrl}">
    <meta data-server-rendered="true" property="og:image:alt" content="${safeDisplayName}">${safeImageUrl === escapeHtml(fallbackImageUrl) ? `
    <meta data-server-rendered="true" property="og:image:width" content="1200">
    <meta data-server-rendered="true" property="og:image:height" content="630">` : ''}
    <meta data-server-rendered="true" name="twitter:card" content="summary_large_image">
    <meta data-server-rendered="true" name="twitter:title" content="${safeSocialTitle}">
    <meta data-server-rendered="true" name="twitter:description" content="${safeDescription}">
    <meta data-server-rendered="true" name="twitter:image" content="${safeImageUrl}">
    <meta data-server-rendered="true" name="twitter:image:alt" content="${safeDisplayName}">${safeImageUrl === escapeHtml(fallbackImageUrl) ? `
    <meta data-server-rendered="true" name="twitter:image:width" content="1024">
    <meta data-server-rendered="true" name="twitter:image:height" content="512">` : ''}
    <link data-server-rendered="true" rel="canonical" href="${safeCanonicalUrl}">
    <script data-server-rendered="true" type="application/ld+json">${safeJsonLdString(pageJsonLd)}</script>
    <script data-server-rendered="true" type="application/ld+json">${safeJsonLdString(organizationJsonLd)}</script>
    <script data-server-rendered="true" type="application/ld+json">${safeJsonLdString(jsonLd)}</script>
    <script data-server-rendered="true" type="application/ld+json">${safeJsonLdString(breadcrumbJsonLd)}</script>
    <script data-server-rendered="true" type="application/ld+json">${safeJsonLdString(articleJsonLd)}</script>${prerenderData ? `
    <script data-server-rendered="true">window.__FFDB_PRERENDER__=${safeJsonLdString(prerenderData)};</script>` : ''}
  `.trim();

  // Remove fallback SEO tags from the SPA shell to avoid duplicate OG/Twitter values,
  // and collapse leftover blank lines in <head> for clean formatted HTML output.
  let sanitized = templateHtml
    .replace(/<title[^>]*>[\s\S]*?<\/title>\s*/gi, '')
    .replace(/<meta[^>]+property=["']og:[^"']+["'][^>]*>\s*/gi, '')
    .replace(/<meta[^>]+name=["']twitter:[^"']+["'][^>]*>\s*/gi, '')
    .replace(/<meta[^>]+name=["']description["'][^>]*>\s*/gi, '')
    .replace(/<link[^>]+rel=["']canonical["'][^>]*>\s*/gi, '')
    .replace(/<script[^>]+type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>\s*/gi, '')
    .replace(/\r?\n([ \t]*\r?\n){2,}/g, '\n');

  if (bodyHtml) {
    const cleanBodyHtml = bodyHtml
      .split(/\r?\n/)
      .filter((line) => line.trim() !== '')
      .join('\n');
    sanitized = sanitized.replace(/<div\s+id=["']root["']\s*>\s*<\/div>/i, `<div id="root">\n${cleanBodyHtml}\n</div>`);
  }

  // Replace default title and inject fresh species metadata before closing head.
  return sanitized.replace('</head>', `    ${injectedHead.replace(/\n\s*/g, '\n    ')}\n  </head>`);
}

function injectStaticPageMetaIntoHtml(templateHtml, meta) {
  const {
    pageTitle,
    description,
    canonicalUrl,
    pageJsonLd,
    organizationJsonLd,
    noindex,
  } = meta;

  const safePageTitle = escapeHtml(pageTitle);
  const safeDescription = escapeHtml(description);
  const safeCanonicalUrl = escapeHtml(canonicalUrl);

  const injectedHead = `
    <title data-server-rendered="true">${safePageTitle}</title>
    <meta data-server-rendered="true" name="description" content="${safeDescription}">
    <meta data-server-rendered="true" property="og:title" content="${safePageTitle}">
    <meta data-server-rendered="true" property="og:site_name" content="FFDB">
    <meta data-server-rendered="true" property="og:description" content="${safeDescription}">
    <meta data-server-rendered="true" property="og:type" content="website">
    <meta data-server-rendered="true" property="og:url" content="${safeCanonicalUrl}">
    <meta data-server-rendered="true" name="twitter:card" content="summary_large_image">
    <meta data-server-rendered="true" name="twitter:title" content="${safePageTitle}">
    <meta data-server-rendered="true" name="twitter:description" content="${safeDescription}">
    <link data-server-rendered="true" rel="canonical" href="${safeCanonicalUrl}">
    ${noindex ? '<meta data-server-rendered="true" name="robots" content="noindex, follow">' : ''}
    <script data-server-rendered="true" type="application/ld+json">${safeJsonLdString(pageJsonLd)}</script>
    <script data-server-rendered="true" type="application/ld+json">${safeJsonLdString(organizationJsonLd)}</script>
  `.trim();

  const sanitized = templateHtml
    .replace(/<title[^>]*>[\s\S]*?<\/title>/i, '')
    .replace(/<meta[^>]+property=["']og:[^"']+["'][^>]*>\s*/gi, '')
    .replace(/<meta[^>]+name=["']twitter:[^"']+["'][^>]*>\s*/gi, '')
    .replace(/<meta[^>]+name=["']description["'][^>]*>\s*/gi, '')
    .replace(/<link[^>]+rel=["']canonical["'][^>]*>\s*/gi, '')
    .replace(/<script[^>]+type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>\s*/gi, '');

  return sanitized.replace('</head>', `${injectedHead}\n</head>`);
}

async function prerenderMiddleware(req, res, next) {
  if (req.method !== 'GET' || process.env.NODE_ENV !== 'production') {
    return next();
  }

  // Allow numeric IDs and also alphanumeric `public_id` values (no slashes),
  // and accept an optional trailing slash.
  const speciesMatch = req.path.match(/^\/species\/([^\/]+)\/?$/);

  // Always inject species metadata for /species/:id so OG/Twitter/Schema
  // validators work even when they do not execute JS or identify as bots.
  if (speciesMatch) {
    const speciesId = speciesMatch[1];
    try {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      res.send(await generateSpeciesHtml(speciesId, req));
      return;
    } catch (err) {
      console.error(`[Prerender] Failed to inject species meta ${speciesId}:`, err.message);
      return next();
    }
  }

  // Always prerender homepage so its source includes SEO metadata and JSON-LD.
  if (req.path === '/' || req.path === '/index.html' || req.path === '') {
    res.send(await generateHomeHtml(req));
    return;
  }

  const staticPageMeta = getStaticPageMeta(req);
  if (staticPageMeta) {
    try {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      res.send(await generateStaticPageHtml(req, staticPageMeta));
      return;
    } catch (err) {
      console.error(`[Prerender] Failed to inject static page meta for ${req.path}:`, err.message);
      return next();
    }
  }

  next();
}

function getStaticPageMeta(req) {
  const domain = getPublicOrigin(req);
  // Always use req.path (never req.originalUrl) so query strings like
  // ?category=flora&page=2 are excluded from the canonical URL.
  const canonicalUrl = `${domain}${req.path}`;

  if (req.path === '/species') {
    // Filtered/paginated variants should not be indexed as separate pages.
    const q = req.query || {};
    const hasFilters = !!(
      (q.page && parseInt(q.page, 10) > 1) ||
      q.category || q.origin || q.residency_status || q.conservation_status ||
      q.kingdom || q.phylum || q.class || q.order || q.family || q.genus
    );
    return {
      pageTitle: 'Browse Species - FFDB',
      description: 'Browse the complete catalog of flora and fauna species in Bangladesh. Filter by category and conservation status.',
      canonicalUrl: `${domain}/species`,
      noindex: hasFilters,
      pageJsonLd: {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: 'Browse Species - FFDB',
        url: canonicalUrl,
        description: 'Browse the complete catalog of flora and fauna species in Bangladesh.',
      },
      organizationJsonLd: {
        '@context': 'https://schema.org',
        '@type': 'Organization',
        name: 'FFDB',
        alternateName: 'Flora and Fauna Database of Bangladesh',
        url: `${domain}/`,
        logo: `${domain}/logo.png`,
      },
    };
  }

  if (req.path === '/search') {
    const query = (req.query && req.query.q ? String(req.query.q).trim() : '');
    return {
      pageTitle: query ? `Search: "${query}" - FFDB` : 'Search Species - FFDB',
      description: query
        ? `Search results for ${query} in the Flora and Fauna Database of Bangladesh.`
        : 'Search species in the Flora and Fauna Database of Bangladesh.',
      canonicalUrl,
      pageJsonLd: {
        '@context': 'https://schema.org',
        '@type': 'SearchResultsPage',
        name: query ? `Search: "${query}" - FFDB` : 'Search Species - FFDB',
        url: canonicalUrl,
        description: query
          ? `Search results for ${query} in the Flora and Fauna Database of Bangladesh.`
          : 'Search species in the Flora and Fauna Database of Bangladesh.',
      },
      organizationJsonLd: {
        '@context': 'https://schema.org',
        '@type': 'Organization',
        name: 'FFDB',
        alternateName: 'Flora and Fauna Database of Bangladesh',
        url: `${domain}/`,
        logo: `${domain}/logo.png`,
      },
    };
  }

  const pageMap = {
    '/about': {
      title: 'About - FFDB',
      description: 'Learn about Flora and Fauna Database of Bangladesh, our mission, vision, history, and conservation efforts.',
    },
    '/team': {
      title: 'Team - FFDB',
      description: 'Meet the FFDB team maintaining Bangladesh biodiversity data.',
    },
    '/contribute': {
      title: 'Contribute Data - FFDB',
      description: 'Contribute new species data to the Flora and Fauna Database of Bangladesh.',
    },
    '/report-problem': {
      title: 'Report a Problem - FFDB',
      description: 'Report any issues or problems you encounter on the Flora and Fauna Database of Bangladesh.',
    },
    '/api-docs': {
      title: 'API Docs - FFDB',
      description: 'Public API documentation for the Flora and Fauna Database of Bangladesh.',
    },
  };

  const page = pageMap[req.path];
  if (!page) return null;

  return {
    pageTitle: page.title,
    description: page.description,
    canonicalUrl,
    pageJsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: page.title,
      url: canonicalUrl,
      description: page.description,
    },
    organizationJsonLd: {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: 'FFDB',
      alternateName: 'Flora and Fauna Database of Bangladesh',
      url: `${domain}/`,
      logo: `${domain}/logo.png`,
    },
  };
}

async function generateStaticPageHtml(req, meta) {
  const template = await getIndexTemplate();
  return injectStaticPageMetaIntoHtml(template, meta);
}

async function generateSpeciesHtml(id, req) {
  // IMPORTANT: Public URLs use `public_id`, not the internal auto-increment `id`.
  // This must match the speciesController logic which does:
  //   WHERE s.public_id = $1 AND s.status = 'published'
  const result = await pool.query(
    `SELECT
      s.id,
      s.public_id,
      s.scientific_name,
      s.english_name,
      s.bengali_name,
      s.other_names,
      s.description,
      s.habitat,
      s.origin,
      s.residency_status,
      s.conservation_status,
      s.conservation_status_year,
      s.bd_conservation_status,
      s.bd_conservation_status_year,
      s."references",
      s.external_links,
      s.location_coordinates,
      s.video_url,
      s.audio_url,
      s.audio_credit,
      s.category,
      s.created_at,
      s.updated_at,
      t.kingdom, t.phylum, t.class, t."order", t.family, t.genus,
      t.taxonomic_authority, t.authority_year,
      i.image_url
    FROM species s
    LEFT JOIN taxonomy t ON t.species_id = s.id
    LEFT JOIN images i ON i.species_id = s.id AND i.is_primary = TRUE
    WHERE s.public_id = $1 AND s.status = 'published'`,
    [id]
  );

  if (result.rows.length === 0) {
    throw new Error('Species not found or not published');
  }

  const s = result.rows[0];
  const imagesRes = await pool.query(
    `SELECT id, image_url, image_credit, sex, is_primary
     FROM images
     WHERE species_id = $1
     ORDER BY is_primary DESC, id ASC`,
    [s.id]
  );
  const allImages = imagesRes.rows || [];

  const [prevRes, nextRes, relatedRes] = await Promise.all([
    pool.query(
      `SELECT public_id AS id, scientific_name, english_name, bengali_name
       FROM species
       WHERE status = 'published' AND public_id IS NOT NULL AND public_id < $1
       ORDER BY public_id DESC LIMIT 1`,
      [s.public_id]
    ),
    pool.query(
      `SELECT public_id AS id, scientific_name, english_name, bengali_name
       FROM species
       WHERE status = 'published' AND public_id IS NOT NULL AND public_id > $1
       ORDER BY public_id ASC LIMIT 1`,
      [s.public_id]
    ),
    s.family
      ? pool.query(
          `SELECT s.public_id AS id, s.scientific_name, s.english_name, s.bengali_name,
                  s.category, s.conservation_status, i.image_url AS primary_image
           FROM species s
           LEFT JOIN taxonomy t ON t.species_id = s.id
           LEFT JOIN images i ON i.species_id = s.id AND i.is_primary = TRUE
           WHERE t.family = $1 AND s.id <> $2 AND s.status = 'published'
           ORDER BY s.public_id ASC LIMIT 4`,
          [s.family, s.id]
        )
      : Promise.resolve({ rows: [] }),
  ]);
  let displayName = '';
  if (s.english_name && s.bengali_name) {
    displayName = `${s.english_name} (${s.bengali_name})`;
  } else if (s.english_name) {
    displayName = s.english_name;
  } else if (s.bengali_name) {
    displayName = s.bengali_name;
  } else {
    displayName = s.scientific_name || `Species ${id}`;
  }
  const domain = getPublicOrigin(req);
  const imageUrl = resolvePublicImageUrl(s.image_url, domain);
  const fallbackImageUrl = `${domain}/og-fallback.png`;
  const socialImageUrl = imageUrl || fallbackImageUrl;
  // Strip HTML tags from description (descriptions may contain <p>, <b>, etc.)
  const plainDescription = s.description
    ? s.description.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim()
    : '';
  const descriptionSnippet = plainDescription
    ? plainDescription.substring(0, 160)
    : `Detailed information about ${displayName} (${s.scientific_name}) in Bangladesh.`;

  const schemaName = (s.english_name && s.bengali_name)
    ? `${s.english_name} (${s.bengali_name})`
    : displayName;

  const pageJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: schemaName,
    headline: schemaName,
    url: `${domain}/species/${id}`,
    description: descriptionSnippet,
  };

  const organizationJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'FFDB',
    alternateName: 'Flora and Fauna Database of Bangladesh',
    url: `${domain}/`,
    logo: `${domain}/logo.png`,
  };

  const otherNamesList = splitOtherNames(s.other_names);
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Taxon',
    name: s.scientific_name,
    alternateName: [s.english_name, s.bengali_name, ...otherNamesList].filter(Boolean),
    description: plainDescription || undefined,
    image: socialImageUrl,
    url: `${domain}/species/${id}`,
    identifier: String(id),
    taxonRank: 'Species',
  };
  
  // Add genus as parent taxon if available
  if (s.genus) {
    jsonLd.parentTaxon = {
      '@type': 'Taxon',
      name: s.genus,
      taxonRank: 'Genus',
    };
  }
  
  // Add IUCN conservation status
  if (s.conservation_status) {
    jsonLd.additionalProperty = {
      '@type': 'PropertyValue',
      name: 'IUCN Status',
      value: s.conservation_status,
    };
  }

  // BreadcrumbList schema for Google Rich Results
  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Home',
        item: `${domain}/`,
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: 'Species',
        item: `${domain}/species`,
      },
      {
        '@type': 'ListItem',
        position: 3,
        name: displayName,
        item: `${domain}/species/${id}`,
      },
    ],
  };

  // Article schema for Google Rich Results
  const articleJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: `${displayName} - FFDB`,
    name: schemaName,
    description: descriptionSnippet,
    url: `${domain}/species/${id}`,
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': `${domain}/species/${id}`,
    },
    image: socialImageUrl ? [socialImageUrl] : undefined,
    author: {
      '@type': 'Organization',
      name: 'FFDB',
      url: `${domain}/`,
    },
    publisher: {
      '@type': 'Organization',
      name: 'Flora and Fauna Database of Bangladesh',
      logo: {
        '@type': 'ImageObject',
        url: `${domain}/logo.png`,
      },
    },
    datePublished: s.created_at ? new Date(s.created_at).toISOString() : undefined,
    dateModified: s.updated_at ? new Date(s.updated_at).toISOString() : (s.created_at ? new Date(s.created_at).toISOString() : undefined),
    articleSection: s.category === 'flora' ? 'Flora' : (s.category === 'fauna' ? 'Fauna' : 'Species'),
    keywords: [s.english_name, s.bengali_name, ...otherNamesList, s.scientific_name, 'Bangladesh', 'biodiversity'].filter(Boolean).join(', '),
    about: {
      '@type': 'Taxon',
      name: s.scientific_name,
    },
  };

  const title = `${displayName} - FFDB`;
  const socialTitle = displayName;
  const canonicalUrl = `${domain}/species/${id}`;
  const safeDisplayName = escapeHtml(displayName);

  const coordsList = Array.isArray(s.location_coordinates) ? s.location_coordinates : [];
  const extLinks = s.external_links && typeof s.external_links === 'object' ? s.external_links : {};
  const extLinkEntries = Object.entries(extLinks).filter(([, url]) => typeof url === 'string' && /^https?:\/\//i.test(url));
  const referencesHtml = typeof s.references === 'string' && s.references.trim()
    ? s.references.replace(/<script[\s\S]*?<\/script>/gi, '').trim()
    : '';
  const authorityText = [s.taxonomic_authority, s.authority_year].filter(Boolean).join(', ');
  const prevSpecies = prevRes.rows[0] || null;
  const nextSpecies = nextRes.rows[0] || null;
  const relatedList = relatedRes.rows || [];

  const bodyHtml = `
    <div class="app">
      <main>
        <div class="page-enter container species-detail" id="species-detail-page">
          <div class="species-breadcrumb">
            <a href="/">Home</a> / <a href="/species">Species</a> / <span>${safeDisplayName}</span>
          </div>
          <div class="species-detail-header">
            ${socialImageUrl ? `<div class="species-detail-image-wrap"><img alt="Photo of ${safeDisplayName}" src="${socialImageUrl}" style="width: 100%; height: auto; display: block;" /></div>` : ''}
            <div class="species-detail-info">
              <h1>${safeDisplayName}</h1>
              ${s.bengali_name ? `<p class="species-detail-bengali">${escapeHtml(s.bengali_name)}</p>` : ''}
              ${otherNamesList.length > 0 ? `<p class="species-detail-other-names">${escapeHtml(otherNamesList.join(', '))}</p>` : ''}
              <p class="species-detail-scientific">${escapeHtml(s.scientific_name)}${authorityText ? ` <span class="species-detail-authority">(${escapeHtml(authorityText)})</span>` : ''}</p>
              <div class="species-detail-badges">
                <span class="species-card-category ${escapeHtml(s.category || '')}">${escapeHtml(s.category || 'Species')}</span>
                ${s.origin ? `<span class="species-origin-badge">${escapeHtml(s.origin)}</span>` : ''}
                ${s.residency_status ? `<span class="species-residency-badge">${escapeHtml(s.residency_status)}</span>` : ''}
                ${s.conservation_status ? `<span class="conservation-badge ${escapeHtml(s.conservation_status.toLowerCase())}">${escapeHtml(s.conservation_status)}</span>` : ''}
              </div>
              ${plainDescription ? `<div class="species-detail-description">${escapeHtml(plainDescription)}</div>` : ''}
              <div class="conservation-assessment-grid" style="margin-bottom: 20px;">
                <div class="conservation-assessment-card">
                  <span class="conservation-assessment-label">Global</span>
                  <div class="conservation-assessment-value">${escapeHtml(s.conservation_status || 'Not assessed')}${s.conservation_status_year ? ` (${escapeHtml(s.conservation_status_year)})` : ''}</div>
                </div>
                <div class="conservation-assessment-card">
                  <span class="conservation-assessment-label">Bangladesh</span>
                  <div class="conservation-assessment-value">${escapeHtml(s.bd_conservation_status || 'Not assessed')}${s.bd_conservation_status_year ? ` (${escapeHtml(s.bd_conservation_status_year)})` : ''}</div>
                </div>
              </div>
              ${s.habitat ? `<div style="margin-bottom: 20px;"><strong>Habitat</strong><p>${escapeHtml(s.habitat)}</p></div>` : ''}
              ${s.family || s.order ? `<div class="species-detail-meta">${s.family ? `<div><span>Family</span><div>${escapeHtml(s.family)}</div></div>` : ''}${s.order ? `<div><span>Order</span><div>${escapeHtml(s.order)}</div></div>` : ''}</div>` : ''}
            </div>
          </div>
          ${allImages.length > 1 ? `
          <div class="section-header"><h2>Gallery</h2></div>
          <div class="species-gallery">${allImages.map((img, idx) => `<figure><img src="${escapeHtml(resolvePublicImageUrl(img.image_url, domain))}" alt="${safeDisplayName} photo ${idx + 1}" />${img.image_credit ? `<figcaption>${escapeHtml(img.image_credit)}${img.sex ? ` (${escapeHtml(img.sex)})` : ''}</figcaption>` : ''}</figure>`).join('')}</div>` : ''}
          ${s.kingdom || s.phylum || s.class || s.order || s.family || s.genus ? `
          <div class="section-header"><h2>Taxonomy</h2></div>
          <table class="taxonomy-table" id="taxonomy-table">
            <tbody>
              ${s.kingdom ? `<tr><td>Kingdom</td><td><a href="/species?kingdom=${encodeURIComponent(s.kingdom)}">${escapeHtml(s.kingdom)}</a></td></tr>` : ''}
              ${s.phylum ? `<tr><td>Phylum</td><td><a href="/species?phylum=${encodeURIComponent(s.phylum)}">${escapeHtml(s.phylum)}</a></td></tr>` : ''}
              ${s.class ? `<tr><td>Class</td><td><a href="/species?class=${encodeURIComponent(s.class)}">${escapeHtml(s.class)}</a></td></tr>` : ''}
              ${s.order ? `<tr><td>Order</td><td><a href="/species?order=${encodeURIComponent(s.order)}">${escapeHtml(s.order)}</a></td></tr>` : ''}
              ${s.family ? `<tr><td>Family</td><td><a href="/species?family=${encodeURIComponent(s.family)}">${escapeHtml(s.family)}</a></td></tr>` : ''}
              ${s.genus ? `<tr><td>Genus</td><td style="font-style: italic;"><a href="/species?genus=${encodeURIComponent(s.genus)}">${escapeHtml(s.genus)}</a></td></tr>` : ''}
              <tr><td>Species</td><td style="font-style: italic;">${escapeHtml(s.scientific_name)}</td></tr>
              ${authorityText ? `<tr><td>Authority</td><td>${escapeHtml(authorityText)}</td></tr>` : ''}
            </tbody>
          </table>` : ''}
          ${s.audio_url || s.video_url ? `
          <div class="section-header"><h2>Audio &amp; Video</h2></div>
          <div>${s.audio_url ? `<p><a href="${escapeHtml(s.audio_url)}" rel="noopener noreferrer">Audio recording</a>${s.audio_credit ? ` — ${escapeHtml(s.audio_credit)}` : ''}</p>` : ''}${s.video_url ? `<p><a href="${escapeHtml(s.video_url)}" rel="noopener noreferrer">Video</a></p>` : ''}</div>` : ''}
          ${coordsList.length > 0 ? `
          <div class="section-header"><h2>Distribution in Bangladesh</h2></div>
          <p>${coordsList.length} recorded observation location(s) in Bangladesh.</p>` : ''}
          ${referencesHtml ? `
          <div class="section-header"><h2>References</h2></div>
          <div class="species-references">${referencesHtml}</div>` : ''}
          ${extLinkEntries.length > 0 ? `
          <div class="section-header"><h2>External Links</h2></div>
          <ul>${extLinkEntries.map(([label, url]) => `<li><a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a></li>`).join('')}</ul>` : ''}
          ${prevSpecies || nextSpecies ? `
          <nav aria-label="Species navigation">${prevSpecies ? `<a href="/species/${escapeHtml(prevSpecies.id)}">Previous: ${escapeHtml(prevSpecies.english_name || prevSpecies.scientific_name)}</a> ` : ''}${nextSpecies ? `<a href="/species/${escapeHtml(nextSpecies.id)}">Next: ${escapeHtml(nextSpecies.english_name || nextSpecies.scientific_name)}</a>` : ''}</nav>` : ''}
          ${relatedList.length > 0 ? `
          <div class="section-header"><h2>Related Species</h2></div>
          <ul>${relatedList.map((rel) => `<li><a href="/species/${escapeHtml(rel.id)}">${escapeHtml(rel.english_name || rel.scientific_name)} (${escapeHtml(rel.scientific_name)})</a></li>`).join('')}</ul>` : ''}
        </div>
      </main>
      <footer class="footer" id="main-footer">
        <div class="footer-content">
          <div class="footer-links">
            <a href="/team">Team</a>
            <a href="/contribute">Contribute</a>
            <a href="/report-problem">Report a Problem</a>
            <a href="/api-docs">API Docs</a>
            <a href="/privacy">Privacy Policy</a>
            <a href="/terms">Terms of Service</a>
            <a href="/contact">Contact Us</a>
          </div>
          <p>© ${new Date().getFullYear()} Flora and Fauna Database of Bangladesh (FFDB). Content licensed under <a href="https://creativecommons.org/licenses/by/4.0/" rel="license noopener noreferrer">CC BY 4.0</a>.</p>
        </div>
      </footer>
    </div>
  `.trim();

  const prerenderData = {
    id: s.public_id,
    public_id: s.public_id,
    scientific_name: s.scientific_name,
    english_name: s.english_name,
    bengali_name: s.bengali_name,
    other_names: s.other_names || null,
    category: s.category,
    origin: s.origin || null,
    residency_status: s.residency_status || null,
    description: s.description || null,
    habitat: s.habitat || null,
    conservation_status: s.conservation_status || null,
    conservation_status_year: s.conservation_status_year || null,
    bd_conservation_status: s.bd_conservation_status || null,
    bd_conservation_status_year: s.bd_conservation_status_year || null,
    references: s.references || null,
    external_links: s.external_links || {},
    video_url: s.video_url || null,
    audio_url: s.audio_url || null,
    audio_credit: s.audio_credit || null,
    status: 'published',
    taxonomy: {
      kingdom: s.kingdom || null,
      phylum: s.phylum || null,
      class: s.class || null,
      order: s.order || null,
      family: s.family || null,
      genus: s.genus || null,
      taxonomic_authority: s.taxonomic_authority || null,
      authority_year: s.authority_year || null,
    },
    images: allImages.length > 0
      ? allImages.map((img) => ({
          id: img.id,
          image_url: img.image_url,
          image_credit: img.image_credit || null,
          sex: img.sex || null,
          is_primary: Boolean(img.is_primary),
        }))
      : (s.image_url ? [{ image_url: s.image_url, is_primary: true }] : []),
    location_coordinates: Array.isArray(s.location_coordinates) ? s.location_coordinates : [],
    previous_species: prevRes.rows[0] || null,
    next_species: nextRes.rows[0] || null,
    related_species: relatedRes.rows || [],
  };

  const template = await getIndexTemplate();
  return injectSpeciesMetaIntoHtml(template, {
    pageTitle: title,
    socialTitle,
    description: descriptionSnippet,
    canonicalUrl,
    imageUrl: socialImageUrl,
    fallbackImageUrl,
    displayName,
    pageJsonLd,
    organizationJsonLd,
    jsonLd,
    breadcrumbJsonLd,
    articleJsonLd,
    prerenderData,
    bodyHtml,
  });
}

async function generateHomeHtml(req) {
  const domain = getPublicOrigin(req);
  const websiteJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'FFDB',
    alternateName: 'Flora and Fauna Database of Bangladesh',
    url: `${domain}/`,
    potentialAction: {
      '@type': 'SearchAction',
      target: `${domain}/search?q={search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  };

  const organizationJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'FFDB',
    alternateName: 'Flora and Fauna Database of Bangladesh',
    url: `${domain}/`,
    logo: `${domain}/logo.png`,
  };

  const homeBodyHtml = `
    <div class="app">
      <main>
        <div class="page-enter" id="home-page">
          <section class="hero">
            <div class="hero-content">
              <h1>
                Flora and Fauna Database of <span class="highlight">Bangladesh</span> (FFDB)
              </h1>
              <p>
                Explore the rich biodiversity of Bangladesh, from iconic wildlife to native and exotic plants found across forests, rivers, and wetlands. A centralized, authoritative database for researchers, students, and conservationists.
              </p>
            </div>
          </section>
        </div>
      </main>
    </div>
  `.trim();

  const template = await getIndexTemplate();

  return injectHomeMetaIntoHtml(
    template,
    {
      title: 'Flora and Fauna Database of Bangladesh',
      description: 'Explore the rich biodiversity of Bangladesh. A centralized, authoritative database for researchers, students, and conservationists.',
      canonicalUrl: `${domain}/`,
      socialTitle: 'Flora and Fauna Database of Bangladesh',
      socialDescription: 'Explore the rich biodiversity of Bangladesh. A centralized, authoritative database for researchers, students, and conservationists.',
      imageUrl: `${domain}/og-fallback.png`,
      displayName: 'Flora and Fauna Database of Bangladesh',
      websiteJsonLd,
      organizationJsonLd,
      bodyHtml: homeBodyHtml,
    }
  );
}

function injectHomeMetaIntoHtml(templateHtml, meta) {
  const {
    title,
    description,
    canonicalUrl,
    socialTitle,
    socialDescription,
    imageUrl,
    displayName,
    websiteJsonLd,
    organizationJsonLd,
    bodyHtml,
  } = meta;

  const safeTitle = escapeHtml(title);
  const safeDescription = escapeHtml(description);
  const safeCanonicalUrl = escapeHtml(canonicalUrl);
  const safeSocialTitle = escapeHtml(socialTitle || title);
  const safeSocialDescription = escapeHtml(socialDescription || description);
  const safeImageUrl = escapeHtml(imageUrl || '');
  const safeDisplayName = escapeHtml(displayName || title);

  const injectedHead = `
    <title data-server-rendered="true">${safeTitle}</title>
    <meta data-server-rendered="true" name="description" content="${safeDescription}">
    <meta data-server-rendered="true" property="og:title" content="${safeSocialTitle}">
    <meta data-server-rendered="true" property="og:site_name" content="FFDB">
    <meta data-server-rendered="true" property="og:description" content="${safeSocialDescription}">
    <meta data-server-rendered="true" property="og:type" content="website">
    <meta data-server-rendered="true" property="og:url" content="${safeCanonicalUrl}">
    <meta data-server-rendered="true" property="og:image" content="${safeImageUrl}">
    <meta data-server-rendered="true" property="og:image:alt" content="${safeDisplayName}">
    <meta data-server-rendered="true" property="og:image:width" content="1200">
    <meta data-server-rendered="true" property="og:image:height" content="630">
    <meta data-server-rendered="true" name="twitter:card" content="summary_large_image">
    <meta data-server-rendered="true" name="twitter:title" content="${safeSocialTitle}">
    <meta data-server-rendered="true" name="twitter:description" content="${safeSocialDescription}">
    <meta data-server-rendered="true" name="twitter:image" content="${safeImageUrl}">
    <meta data-server-rendered="true" name="twitter:image:alt" content="${safeDisplayName}">
    <meta data-server-rendered="true" name="twitter:image:width" content="1024">
    <meta data-server-rendered="true" name="twitter:image:height" content="512">
    <link data-server-rendered="true" rel="canonical" href="${safeCanonicalUrl}">
    <script data-server-rendered="true" type="application/ld+json">${safeJsonLdString(websiteJsonLd)}</script>
    <script data-server-rendered="true" type="application/ld+json">${safeJsonLdString(organizationJsonLd)}</script>
  `.trim();

  let sanitized = templateHtml
    .replace(/<title[^>]*>[\s\S]*?<\/title>\s*/gi, '')
    .replace(/<meta[^>]+property=["']og:[^"']+["'][^>]*>\s*/gi, '')
    .replace(/<meta[^>]+name=["']twitter:[^"']+["'][^>]*>\s*/gi, '')
    .replace(/<meta[^>]+name=["']description["'][^>]*>\s*/gi, '')
    .replace(/<link[^>]+rel=["']canonical["'][^>]*>\s*/gi, '')
    .replace(/<script[^>]+type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>\s*/gi, '');

  if (bodyHtml) {
    sanitized = sanitized.replace(/<div\s+id=["']root["']\s*>\s*<\/div>/i, `<div id="root">\n${bodyHtml}\n</div>`);
  }

  return sanitized.replace('</head>', `${injectedHead}\n</head>`);
}

module.exports = prerenderMiddleware;
module.exports.generateSpeciesHtml = generateSpeciesHtml;
module.exports.generateHomeHtml = generateHomeHtml;
