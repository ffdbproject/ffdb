// ============================================================
// Enrichment Service — Fetch description, images and coordinates
// Priority: Wikipedia (page summary) → GBIF species/occurrences (taxonomy, habitat, images + coords)
// ============================================================

const cheerio = require('cheerio');

const WIKIPEDIA_SUMMARY = 'https://en.wikipedia.org/api/rest_v1/page/summary/';
const WIKIPEDIA_HTML = 'https://en.wikipedia.org/api/rest_v1/page/html/';
const WIKIMEDIA_COMMONS_API = 'https://commons.wikimedia.org/w/api.php';
const GBIF_SPECIES_SEARCH = 'https://api.gbif.org/v1/species/search';
const GBIF_SPECIES_BASE = 'https://api.gbif.org/v1/species';
const GBIF_OCCURRENCE_SEARCH = 'https://api.gbif.org/v1/occurrence/search';
const INATURALIST_TAXA = 'https://api.inaturalist.org/v1/taxa';
const INATURALIST_OBSERVATIONS = 'https://api.inaturalist.org/v1/observations';
const XENO_CANTO_API_V3 = 'https://xeno-canto.org/api/3/recordings';
const COL_NAMEUSAGE_SEARCH = 'https://api.checklistbank.org/dataset/3LR/nameusage/search';
const ENRICH_HEADERS = {
  'User-Agent': 'FFDB-Enrichment/1.0 (https://ffdb.bd; mailto:ffdbproject@gmail.com)',
  Accept: 'application/json',
};

function normalizeText(value) {
  if (!value) return '';
  return String(value).replace(/\s+/g, ' ').trim();
}

function pickFirstText(...values) {
  for (const value of values) {
    const text = normalizeText(value);
    if (text) return text;
  }
  return '';
}

function stripHtml(value) {
  return normalizeText(String(value || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#160;/gi, ' '));
}

function normalizeLicenseLabel(value) {
  const label = stripHtml(value);
  if (!label) return '';

  const compact = label
    .replace(/Creative Commons Attribution-ShareAlike/ig, 'CC BY-SA')
    .replace(/Creative Commons Attribution/ig, 'CC BY')
    .replace(/Creative Commons Zero/ig, 'CC0')
    .replace(/International/ig, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (/^CC\s*BY-SA\b/i.test(compact)) return compact.replace(/^CC\s*BY-SA\s*/i, 'CC BY-SA ');
  if (/^CC\s*BY\b/i.test(compact)) return compact.replace(/^CC\s*BY\s*/i, 'CC BY ');
  if (/^CC0\b/i.test(compact)) return 'CC0';

  return compact.slice(0, 120);
}

function extractWikimediaFileName(imageUrl) {
  if (!imageUrl || typeof imageUrl !== 'string') return '';

  try {
    const parsed = new URL(imageUrl);
    const segments = (parsed.pathname || '').split('/').filter(Boolean);
    const commonsIdx = segments.findIndex((seg) => seg.toLowerCase() === 'commons');
    if (commonsIdx === -1) return '';

    let fileSegment = '';
    const isThumb = segments[commonsIdx + 1]?.toLowerCase() === 'thumb';

    if (isThumb) {
      // /wikipedia/commons/thumb/<hash1>/<hash2>/<filename>/<size-prefix-filename>
      fileSegment = segments[commonsIdx + 4] || '';
    } else {
      // /wikipedia/commons/<hash1>/<hash2>/<filename>
      fileSegment = segments[segments.length - 1] || '';
    }

    let fileName = decodeURIComponent(fileSegment || '').trim();
    if (/^\d+px-/i.test(fileName)) {
      fileName = fileName.replace(/^\d+px-/i, '');
    }

    return fileName ? fileName.replace(/_/g, ' ') : '';
  } catch {
    return '';
  }
}

async function fetchWikimediaCommonsMetadata(imageUrl) {
  const fileName = extractWikimediaFileName(imageUrl);
  if (!fileName) return null;

  try {
    const params = new URLSearchParams({
      action: 'query',
      titles: `File:${fileName}`,
      prop: 'imageinfo',
      iiprop: 'extmetadata',
      format: 'json',
      origin: '*',
    });

    const data = await fetchJSON(`${WIKIMEDIA_COMMONS_API}?${params.toString()}`, 15000);
    const pages = data?.query?.pages || {};
    const page = Object.values(pages)[0];
    const ext = page?.imageinfo?.[0]?.extmetadata;
    if (!ext) return null;

    const author = stripHtml(ext.Artist?.value || ext.Credit?.value || ext.Creator?.value || '');
    const license = stripHtml(ext.LicenseShortName?.value || ext.UsageTerms?.value || ext.License?.value || '');
    const rightsHolder = stripHtml(ext.Copyrighted?.value || ext.ImageDescription?.value || ext.AttributionRequired?.value || '');

    return {
      creator: author || null,
      rightsHolder: rightsHolder || 'Wikimedia Commons',
      license: license || 'Unknown license',
      source: 'Wikimedia Commons',
    };
  } catch (err) {
    console.error(`[Enrichment] Wikimedia Commons metadata lookup failed for "${imageUrl}": ${err.message}`);
    return null;
  }
}

function buildImageCredit(image) {
  if (!image || typeof image !== 'object') return null;

  const creator = normalizeText(image.creator || image.author || image.photographer);
  const rightsHolder = normalizeText(image.rightsHolder || image.rights_holder);
  const license = normalizeLicenseLabel(image.license);
  const source = normalizeText(image.source);

  const isWikimedia = /wikimedia|wikipedia/i.test([creator, rightsHolder, license, source].join(' '));
  if (isWikimedia) {
    const wikimediaAuthor = creator || normalizeText(image.author) || 'Unknown author';
    const wikimediaLicense = license || 'Unknown license';
    return `${wikimediaAuthor}/Wikimedia Commons (${wikimediaLicense})`.slice(0, 500);
  }

  const parts = [creator, rightsHolder, license, source]
    .filter(Boolean);
  return parts.length > 0 ? parts.join(' · ').slice(0, 500) : null;
}

function deriveHabitatFromText(text) {
  const normalized = normalizeText(text);
  if (!normalized) return '';

  const sentences = normalized
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);

  const habitatSentence = sentences.find((sentence) => /\b(habitat|inhabits|found in|occurs in|lives in|native to|grows in)\b/i.test(sentence));
  if (!habitatSentence) return '';

  return habitatSentence.replace(/^habitat[:\s-]*/i, '').trim().slice(0, 10000);
}

async function fetchText(url, timeoutMs = 15000) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort();
  }, timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': ENRICH_HEADERS['User-Agent'] },
    });
    clearTimeout(timeoutId);
    if (!res.ok) return null;
    return await res.text();
  } catch {
    clearTimeout(timeoutId);
    return null;
  }
}

async function fetchJSON(url, timeoutMs = 10000) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    console.error(`[Enrichment] Fetch timeout (${timeoutMs}ms) for URL: ${url}`);
    controller.abort();
  }, timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal, headers: ENRICH_HEADERS });
    clearTimeout(timeoutId);
    if (!res.ok) {
      console.error(`[Enrichment] HTTP ${res.status} from ${url}`);
      throw new Error(`${res.status} ${res.statusText}`);
    }
    return await res.json();
  } catch (err) {
    clearTimeout(timeoutId);
    console.error(`[Enrichment] Fetch error: ${err.message} (${url})`);
    throw err;
  }
}

/**
 * Try to get a short description and thumbnail from Wikipedia REST summary
 */
async function fetchFromWikipedia(scientificName) {
  if (!scientificName) return null;
  const title = encodeURIComponent(scientificName.replace(/\s+/g, '_'));
  try {
    const [summaryRes, extLinksRes, htmlRes] = await Promise.allSettled([
      fetchJSON(`${WIKIPEDIA_SUMMARY}${title}`, 15000),
      fetchJSON(`https://en.wikipedia.org/w/api.php?action=query&prop=extlinks&titles=${title}&redirects=1&format=json&ellimit=500`, 15000),
      fetchText(`${WIKIPEDIA_HTML}${title}`, 15000)
    ]);

    let description = null;
    let thumbnail = null;
    let source = null;
    let iucnLink = null;
    let references = '';

    if (summaryRes.status === 'fulfilled' && summaryRes.value) {
      const data = summaryRes.value;
      description = data.extract || null;
      thumbnail = data.thumbnail?.source || null;
      source = data.content_urls?.desktop?.page || null;
    }

    if (extLinksRes.status === 'fulfilled' && extLinksRes.value) {
      const pages = extLinksRes.value.query?.pages || {};
      const pageId = Object.keys(pages)[0];
      const links = pages[pageId]?.extlinks || [];
      const found = links.find(l => typeof l['*'] === 'string' && l['*'].includes('iucnredlist.org/species/'));
      if (found) {
        iucnLink = found['*'];
      }
    }

    if (htmlRes.status === 'fulfilled' && htmlRes.value) {
      try {
        const $ = cheerio.load(htmlRes.value);
        const refs = [];
        $('ol.references cite').each((i, el) => {
          const $el = $(el);

          // Clean up Wikipedia's native styling and extraneous text
          $el.find('.reference-accessdate').remove();
          $el.find('.mw-cite-backlink').remove();

          // Unwrap all internal Wikipedia links (removes hyperlinks from authors, journals, etc.)
          $el.find('a[rel="mw:WikiLink"]').each((_, a) => {
            $(a).replaceWith($(a).html());
          });

          // Fix relative wiki links just in case any were missed
          $el.find('a').each((_, a) => {
            const href = $(a).attr('href');
            if (href) {
              if (href.startsWith('./')) {
                $(a).attr('href', 'https://en.wikipedia.org/wiki/' + href.substring(2));
              } else if (href.startsWith('/wiki/')) {
                $(a).attr('href', 'https://en.wikipedia.org' + href);
              } else if (href.startsWith('//')) {
                $(a).attr('href', 'https:' + href);
              }
              // Add standard target for new tab
              $(a).attr('target', '_blank').attr('rel', 'noopener noreferrer');
            }
          });

          // Extract the beautifully formatted native HTML
          let html = $el.html() || '';
          html = html.trim();
          
          if (html.length > 10) refs.push(html);
        });

        if (refs.length > 0) {
          // Format as HTML ordered list with proper spacing between items
          const listItems = refs.map((ref) => `<li style="margin-bottom: 12px; line-height: 1.6;">${ref}</li>`).join('');
          references = `<ol style="padding-left: 20px; margin: 0;">${listItems}</ol>`;
        }
      } catch (err) {
        console.error('[Enrich] Cheerio parse error:', err.message);
      }
    }

    return {
      description,
      habitat: deriveHabitatFromText(description),
      thumbnail,
      source,
      iucnLink,
      references
    };
  } catch (err) {
    console.error(`[Enrichment] Wikipedia lookup failed for "${scientificName}": ${err.message}`);
    return null;
  }
}

async function fetchFromGBIFSpecies(scientificName) {
  if (!scientificName) return null;

  const searchParams = new URLSearchParams({
    q: scientificName,
    limit: '5',
    rank: 'SPECIES',
    status: 'ACCEPTED',
  });

  try {
    const searchData = await fetchJSON(`${GBIF_SPECIES_SEARCH}?${searchParams.toString()}`, 12000);
    const results = Array.isArray(searchData.results) ? searchData.results : [];
    const targetLower = scientificName.trim().toLowerCase();
    const firstMatch = results.find((r) => (r.canonicalName || '').toLowerCase() === targetLower) || results[0] || null;
    if (!firstMatch) return null;

    const [descriptionsData] = await Promise.all([
      fetchJSON(`${GBIF_SPECIES_BASE}/${firstMatch.key}/descriptions?limit=10`, 12000).catch(() => ({ results: [] })),
    ]);

    const descriptionText = Array.isArray(descriptionsData.results)
      ? descriptionsData.results.map((item) => pickFirstText(item.description, item.value, item.text)).filter(Boolean).join(' ')
      : '';

    return {
      key: firstMatch.key || null,
      taxonomy: {
        kingdom: pickFirstText(firstMatch.kingdom),
        phylum: pickFirstText(firstMatch.phylum),
        class: pickFirstText(firstMatch.class),
        order: pickFirstText(firstMatch.order),
        family: pickFirstText(firstMatch.family),
        genus: pickFirstText(firstMatch.genus),
      },
      habitat: deriveHabitatFromText(descriptionText),
      source: `https://www.gbif.org/species/${firstMatch.key}`,
    };
  } catch (err) {
    console.error(`[Enrichment] GBIF species lookup failed for "${scientificName}": ${err.message}`);
    return null;
  }
}

function isWithinBangladesh(lat, lng) {
  return Number.isFinite(lat) && Number.isFinite(lng) && lat >= 20.3 && lat <= 26.7 && lng >= 88.0 && lng <= 92.7;
}

/**
 * Query GBIF occurrences in Bangladesh for coordinates (without requiring images)
 */
async function fetchBangladeshCoordsFromGBIF(scientificName, taxonKey = null, limit = 15) {
  if (!scientificName && !taxonKey) return [];

  const queryParams = new URLSearchParams({
    country: 'BD',
    hasCoordinate: 'true',
    hasGeospatialIssue: 'false',
    limit: '30',
  });
  if (taxonKey) {
    queryParams.set('taxonKey', String(taxonKey));
  } else {
    queryParams.set('scientificName', scientificName);
  }

  try {
    const data = await fetchJSON(`${GBIF_OCCURRENCE_SEARCH}?${queryParams.toString()}`, 12000);
    const results = Array.isArray(data.results) ? data.results : [];
    const seen = new Set();
    const coords = [];

    for (const r of results) {
      const lat = Number(r.decimalLatitude);
      const lng = Number(r.decimalLongitude);
      if (!isWithinBangladesh(lat, lng)) continue;

      const dedupKey = `${lat.toFixed(3)},${lng.toFixed(3)}`;
      if (seen.has(dedupKey)) continue;
      seen.add(dedupKey);

      const labelParts = [r.locality, r.stateProvince, r.county].filter(Boolean);
      coords.push({
        lat,
        lng,
        label: labelParts.length > 0 ? labelParts.join(', ').slice(0, 120) : 'Bangladesh',
      });

      if (coords.length >= limit) break;
    }

    return coords;
  } catch (err) {
    console.error(`[Enrichment] GBIF Bangladesh coords lookup failed for "${scientificName}": ${err.message}`);
    return [];
  }
}

/**
 * Query GBIF occurrences for images (and fallback coordinates)
 */
async function fetchFromGBIF(scientificName, limit = 8, taxonKey = null) {
  if (!scientificName && !taxonKey) return { images: [], coords: [] };
  const params = new URLSearchParams({ mediaType: 'StillImage', limit: String(limit), country: 'BD' });
  if (taxonKey) {
    params.set('taxonKey', String(taxonKey));
  } else {
    params.set('scientificName', scientificName);
  }
  try {
    const data = await fetchJSON(`${GBIF_OCCURRENCE_SEARCH}?${params.toString()}`, 12000); // Increased timeout for shared hosting
    const results = Array.isArray(data.results) ? data.results : [];

    const images = [];
    const coords = [];

    for (const r of results) {
      const lat = Number(r.decimalLatitude);
      const lng = Number(r.decimalLongitude);
      if (isWithinBangladesh(lat, lng)) {
        coords.push({ lat, lng, label: r.locality || r.stateProvince || r.country || undefined });
      }

      if (Array.isArray(r.media)) {
        for (const m of r.media) {
          if (m.type === 'StillImage' && m.identifier) {
            images.push({
              url: m.identifier,
              source: m.source || 'GBIF',
              license: m.license || null,
              creator: m.creator || null,
              rightsHolder: m.rightsHolder || null,
            });
          }
        }
      }
    }

    return { images: images.slice(0, limit), coords };
  } catch (err) {
    console.error(`[Enrichment] GBIF lookup failed for "${scientificName}": ${err.message}`);
    return { images: [], coords: [] };
  }
}

/**
 * Query Wikidata for exact IDs (IUCN, EOL, iNaturalist, GBIF, Wikipedia)
 */
async function fetchFromWikidata(scientificName) {
  if (!scientificName) return null;
  try {
    const searchParams = new URLSearchParams({
      action: 'wbsearchentities',
      search: scientificName,
      language: 'en',
      limit: '5',
      format: 'json'
    });
    const searchData = await fetchJSON(`https://www.wikidata.org/w/api.php?${searchParams.toString()}`, 12000);
    const candidates = Array.isArray(searchData.search) ? searchData.search : [];
    if (candidates.length === 0) return null;

    const candidateIds = candidates.map((c) => c.id).filter(Boolean).join('|');
    const entityData = await fetchJSON(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${candidateIds}&format=json&props=claims|sitelinks/urls`, 12000);
    const entities = entityData.entities || {};
    const targetLower = scientificName.trim().toLowerCase();

    // Pick the candidate that is actually a biological taxon matching scientificName
    let entity = null;
    for (const c of candidates) {
      const candidateEntity = entities[c.id];
      if (!candidateEntity) continue;
      const cClaims = candidateEntity.claims || {};
      const taxonName = cClaims['P225']?.[0]?.mainsnak?.datavalue?.value;
      const hasTaxonProps = Boolean(taxonName || cClaims['P846'] || cClaims['P627'] || cClaims['P3151'] || cClaims['P10585']);
      if (taxonName && String(taxonName).toLowerCase() === targetLower) {
        entity = candidateEntity;
        break;
      }
      if (!entity && hasTaxonProps) {
        entity = candidateEntity;
      }
    }
    if (!entity) return null;

    const claims = entity.claims || {};
    const iucn = claims['P627'] ? claims['P627'][0].mainsnak?.datavalue?.value : null;
    const eol = claims['P830'] ? claims['P830'][0].mainsnak?.datavalue?.value : null;
    const inat = claims['P3151'] ? claims['P3151'][0].mainsnak?.datavalue?.value : null;
    const gbif = claims['P846'] ? claims['P846'][0].mainsnak?.datavalue?.value : null;
    const powo = claims['P5037'] ? claims['P5037'][0].mainsnak?.datavalue?.value : null;
    const wfo = claims['P7715'] ? claims['P7715'][0].mainsnak?.datavalue?.value : null;
    const bold = claims['P3606'] ? claims['P3606'][0].mainsnak?.datavalue?.value : null;
    const col = claims['P10585'] ? claims['P10585'][0].mainsnak?.datavalue?.value : null;

    const links = {};
    if (iucn) links.iucn = `https://www.iucnredlist.org/species/${iucn}/0`;
    if (eol) links.eol = `https://eol.org/pages/${eol}`;
    if (inat) links.inaturalist = `https://www.inaturalist.org/taxa/${inat}`;
    if (gbif) links.gbif = `https://www.gbif.org/species/${gbif}`;
    if (powo) links.powo = `https://powo.science.kew.org/taxon/${powo}`;
    if (wfo) links.wfo = `https://www.worldfloraonline.org/taxon/${wfo}`;
    if (bold) links.bold = `https://boldsystems.org/index.php/TaxBrowser_TaxonPage?taxid=${bold}`;
    if (col) links.col = `https://www.catalogueoflife.org/data/taxon/${col}`;
    
    if (entity.sitelinks && entity.sitelinks.enwiki) {
      links.wikipedia = entity.sitelinks.enwiki.url;
    }

    return links;
  } catch (err) {
    console.error(`[Enrichment] Wikidata lookup failed for "${scientificName}": ${err.message}`);
    return null;
  }
}

/**
 * Query Catalogue of Life (ChecklistBank) API for the exact taxon link (Fallback when Wikidata has no P10585)
 */
async function fetchFromCatalogueOfLife(scientificName) {
  if (!scientificName) return null;
  try {
    const params = new URLSearchParams({
      q: scientificName,
      limit: '5',
      type: 'EXACT',
    });
    const data = await fetchJSON(`${COL_NAMEUSAGE_SEARCH}?${params.toString()}`, 10000);
    const results = Array.isArray(data.result) ? data.result : [];
    const targetLower = scientificName.trim().toLowerCase();

    const exactMatch = results.find((r) => {
      const sciName = r.usage?.name?.scientificName || r.usage?.label || '';
      const status = String(r.usage?.status || '').toLowerCase();
      return sciName.toLowerCase() === targetLower && (!status || status === 'accepted');
    }) || results.find((r) => {
      const sciName = r.usage?.name?.scientificName || r.usage?.label || '';
      return sciName.toLowerCase() === targetLower;
    }) || results[0];

    const colId = exactMatch?.usage?.id || exactMatch?.id;
    if (colId) {
      return `https://www.catalogueoflife.org/data/taxon/${encodeURIComponent(colId)}`;
    }
    return null;
  } catch (err) {
    console.error(`[Enrichment] Catalogue of Life lookup failed for "${scientificName}": ${err.message}`);
    return null;
  }
}

/**
 * Query EOL search API for the page ID (Fallback when Wikidata has no P830)
 */
async function fetchFromEOL(scientificName) {
  if (!scientificName) return null;
  try {
    const params = new URLSearchParams({ q: scientificName, page: '1', key: '' });
    const data = await fetchJSON(`https://eol.org/api/search/1.0.json?${params.toString()}`, 10000);
    const results = Array.isArray(data.results) ? data.results : [];
    // Find exact match by comparing title to scientific name
    const match = results.find(r => r.title && r.title.toLowerCase() === scientificName.toLowerCase());
    if (match && match.id) {
      return `https://eol.org/pages/${match.id}`;
    }
    // If no exact match, use the first result if available
    if (results.length > 0 && results[0].id) {
      return `https://eol.org/pages/${results[0].id}`;
    }
    return null;
  } catch (err) {
    console.error(`[Enrichment] EOL search failed for "${scientificName}": ${err.message}`);
    return null;
  }
}

/**
 * Query iNaturalist for the exact taxon link (Fallback)
 */
async function fetchFromiNaturalist(scientificName) {
  if (!scientificName) return null;
  const params = new URLSearchParams({ q: scientificName, is_active: 'true', rank: 'species,subspecies' });
  try {
    const data = await fetchJSON(`${INATURALIST_TAXA}?${params.toString()}`, 10000);
    const results = Array.isArray(data.results) ? data.results : [];
    // Find exact match
    const match = results.find(r => r.name.toLowerCase() === scientificName.toLowerCase());
    if (match) {
      return `https://www.inaturalist.org/taxa/${match.id}`;
    }
    return null;
  } catch (err) {
    console.error(`[Enrichment] iNaturalist lookup failed for "${scientificName}": ${err.message}`);
    return null;
  }
}

function formatAudioLicense(rawLic) {
  if (!rawLic) return '';
  const str = String(rawLic).trim();
  const ccMatch = str.match(/creativecommons\.org\/licenses\/([^/]+)\/([^/]+)/i);
  if (ccMatch) {
    return `CC ${ccMatch[1].toUpperCase()} ${ccMatch[2]}`;
  }
  if (/creativecommons\.org\/publicdomain\/zero\/([^/]+)/i.test(str)) {
    return 'CC0';
  }
  return normalizeLicenseLabel(str);
}

/**
 * Fetch animal vocalization / audio recording.
 * Priority:
 *   1. Xeno-canto API v3 (if XENO_CANTO_API_KEY env var is configured)
 *   2. iNaturalist Sounds (free, no key required)
 *   3. Wikimedia Commons audio files
 */
async function fetchAudioForSpecies(scientificName) {
  const toHttps = (u) => (u && u.startsWith('//') ? `https:${u}` : String(u || '').replace(/^http:\/\//i, 'https://'));

  // 1. Xeno-canto API v3 (v2 was retired; v3 requires an API key)
  const xcKey = process.env.XENO_CANTO_API_KEY;
  if (xcKey) {
    try {
      const parts = scientificName.trim().split(/\s+/);
      const taxonQuery = parts.length >= 2
        ? `gen:${parts[0]} sp:${parts[1]}`
        : `sp:"${scientificName}"`;
      const queries = [`${taxonQuery} cnt:"Bangladesh"`, taxonQuery];
      for (const q of queries) {
        const params = new URLSearchParams({ query: q, key: xcKey });
        const data = await fetchJSON(`${XENO_CANTO_API_V3}?${params.toString()}`, 6000);
        const recs = Array.isArray(data?.recordings) ? data.recordings : [];
        if (recs.length > 0) {
          const best = recs.find((r) => r.file && (r.q === 'A' || r.q === 'B')) || recs.find((r) => r.file);
          if (best && best.file) {
            const url = toHttps(best.file);
            if (url.length <= 500) {
              const rec = normalizeText(best.rec) || 'Unknown recordist';
              const cnt = normalizeText(best.cnt);
              const lic = formatAudioLicense(best.lic);
              const credit = `${rec}${cnt ? ` (${cnt})` : ''}/Xeno-canto${lic ? ` (${lic})` : ''}`.slice(0, 500);
              return { audio_url: url, audio_credit: credit };
            }
          }
        }
      }
    } catch (err) {
      console.warn(`[Enrichment] Xeno-canto v3 lookup failed for "${scientificName}": ${err.message}`);
    }
  }

  // 2. iNaturalist Sounds
  try {
    const params = new URLSearchParams({
      taxon_name: scientificName,
      sounds: 'true',
      per_page: '5',
      order_by: 'votes',
    });
    const data = await fetchJSON(`${INATURALIST_OBSERVATIONS}?${params.toString()}`, 6000);
    const results = Array.isArray(data?.results) ? data.results : [];
    for (const obs of results) {
      const sound = Array.isArray(obs.sounds) ? obs.sounds.find((s) => s.file_url) : null;
      if (sound?.file_url) {
        const url = toHttps(sound.file_url);
        if (url.length <= 500) {
          const user = normalizeText(obs.user?.name || obs.user?.login) || 'iNaturalist contributor';
          const lic = formatAudioLicense(sound.license_code || obs.license_code || '');
          const credit = `${user}/iNaturalist${lic ? ` (${lic})` : ''}`.slice(0, 500);
          return { audio_url: url, audio_credit: credit };
        }
      }
    }
  } catch (err) {
    console.warn(`[Enrichment] iNaturalist sounds lookup failed for "${scientificName}": ${err.message}`);
  }

  // 3. Wikimedia Commons Audio
  try {
    const params = new URLSearchParams({
      action: 'query',
      generator: 'search',
      gsrsearch: `filetype:audio "${scientificName}"`,
      gsrnamespace: '6',
      gsrlimit: '3',
      prop: 'imageinfo',
      iiprop: 'url|extmetadata',
      format: 'json',
      origin: '*',
    });
    const data = await fetchJSON(`${WIKIMEDIA_COMMONS_API}?${params.toString()}`, 6000);
    const pages = Object.values(data?.query?.pages || {});
    for (const page of pages) {
      const info = page?.imageinfo?.[0];
      const url = toHttps(info?.url);
      if (url && /\.(ogg|oga|mp3|wav|m4a)(\?|$)/i.test(url) && url.length <= 500) {
        const ext = info?.extmetadata || {};
        const author = stripHtml(ext.Artist?.value || ext.Credit?.value || '') || 'Unknown author';
        const lic = normalizeLicenseLabel(ext.LicenseShortName?.value || '');
        const credit = `${author}/Wikimedia Commons${lic ? ` (${lic})` : ''}`.slice(0, 500);
        return { audio_url: url, audio_credit: credit };
      }
    }
  } catch (err) {
    console.warn(`[Enrichment] Wikimedia Commons audio lookup failed for "${scientificName}": ${err.message}`);
  }

  return null;
}

/**
 * Fetch open-licensed video (Wikimedia Commons / GBIF MovingImage).
 * YouTube URLs are intentionally curated manually to avoid off-topic search hits.
 */
async function fetchVideoForSpecies(scientificName) {
  const toHttps = (u) => (u && u.startsWith('//') ? `https:${u}` : String(u || '').replace(/^http:\/\//i, 'https://'));

  // 1. Wikimedia Commons Video
  try {
    const params = new URLSearchParams({
      action: 'query',
      generator: 'search',
      gsrsearch: `filetype:video "${scientificName}"`,
      gsrnamespace: '6',
      gsrlimit: '5',
      prop: 'imageinfo',
      iiprop: 'url',
      format: 'json',
      origin: '*',
    });
    const data = await fetchJSON(`${WIKIMEDIA_COMMONS_API}?${params.toString()}`, 6000);
    const pages = Object.values(data?.query?.pages || {});
    for (const page of pages) {
      const url = toHttps(page?.imageinfo?.[0]?.url);
      if (url && /\.(webm|mp4|ogv)(\?|$)/i.test(url) && url.length <= 500) {
        return url;
      }
    }
  } catch (err) {
    console.warn(`[Enrichment] Wikimedia Commons video lookup failed for "${scientificName}": ${err.message}`);
  }

  // 2. GBIF MovingImage fallback
  try {
    const params = new URLSearchParams({
      scientificName,
      mediaType: 'MovingImage',
      limit: '5',
    });
    const data = await fetchJSON(`${GBIF_OCCURRENCE_SEARCH}?${params.toString()}`, 6000);
    const results = Array.isArray(data?.results) ? data.results : [];
    for (const occ of results) {
      const media = Array.isArray(occ.media) ? occ.media : [];
      for (const m of media) {
        const url = toHttps(m.identifier);
        if (url && /\.(webm|mp4|ogv)(\?|$)/i.test(url) && url.length <= 500) {
          return url;
        }
      }
    }
  } catch (err) {
    console.warn(`[Enrichment] GBIF video lookup failed for "${scientificName}": ${err.message}`);
  }

  return null;
}

/**
 * Main enrichment function: attempts Wikipedia first, then GBIF fallback.
 * Returns an object { description, images: [], coords: [], sources: [], audio_url, audio_credit, video_url }
 */
async function enrichByScientificName(scientificName) {
  const result = {
    description: null,
    habitat: null,
    taxonomy: null,
    images: [],
    coords: [],
    sources: [],
    external_links: {},
    references: null,
    audio_url: null,
    audio_credit: null,
    video_url: null,
  };

  if (!scientificName) {
    console.warn(`[Enrichment] Empty scientific name provided`);
    return result;
  }

  console.log(`[Enrichment] Starting enrichment for: ${scientificName}`);

  // 1) Fetch Wikipedia, GBIF species data, Wikidata, iNaturalist, Catalogue of Life, Audio, and Video in parallel
  const [wikiResult, gbifSpeciesResult, inatResult, wikidataResult, colResult, audioResult, videoResult] = await Promise.allSettled([
    fetchFromWikipedia(scientificName),
    fetchFromGBIFSpecies(scientificName),
    fetchFromiNaturalist(scientificName),
    fetchFromWikidata(scientificName),
    fetchFromCatalogueOfLife(scientificName),
    fetchAudioForSpecies(scientificName),
    fetchVideoForSpecies(scientificName),
  ]);

  if (audioResult.status === 'fulfilled' && audioResult.value) {
    result.audio_url = audioResult.value.audio_url;
    result.audio_credit = audioResult.value.audio_credit;
  }
  if (videoResult.status === 'fulfilled' && videoResult.value) {
    result.video_url = videoResult.value;
  }

  // Process Wikidata links first
  if (wikidataResult.status === 'fulfilled' && wikidataResult.value) {
    result.external_links = { ...result.external_links, ...wikidataResult.value };
  }

  // Fallback to Catalogue of Life
  if (!result.external_links.col && colResult.status === 'fulfilled' && colResult.value) {
    result.external_links.col = colResult.value;
    console.log(`[Enrichment] Catalogue of Life: got link via ChecklistBank API`);
  }

  // Fallback to iNaturalist
  if (!result.external_links.inaturalist && inatResult.status === 'fulfilled' && inatResult.value) {
    result.external_links.inaturalist = inatResult.value;
  }

  // Fallback: if Wikidata did not provide an EOL link, try the EOL search API
  if (!result.external_links.eol) {
    try {
      const eolUrl = await fetchFromEOL(scientificName);
      if (eolUrl) {
        result.external_links.eol = eolUrl;
        console.log(`[Enrichment] EOL fallback: got link via search API`);
      }
    } catch (err) {
      console.error(`[Enrichment] EOL fallback failed:`, err.message);
    }
  }

  // Process Wikipedia results
  try {
    const wiki = wikiResult.status === 'fulfilled' ? wikiResult.value : null;
    if (wiki) {
      if (wiki.description) {
        result.description = wiki.description;
        if (wiki.source && !result.external_links.wikipedia) {
          result.sources.push({ type: 'wikipedia', url: wiki.source });
          result.external_links.wikipedia = wiki.source;
        }
      }
      if (wiki.habitat) {
        result.habitat = wiki.habitat;
      }
      if (wiki.iucnLink) {
        result.external_links.iucn = wiki.iucnLink;
      }
      if (wiki.references) {
        result.references = wiki.references;
        console.log(`[Enrichment] Wikipedia: got references (${wiki.references.length} chars)`);
      }
      if (wiki.thumbnail) {
        const commonsMeta = await fetchWikimediaCommonsMetadata(wiki.thumbnail);
        const wikimediaCredit = commonsMeta
          ? buildImageCredit(commonsMeta)
          : null;
        result.images.push({
          url: wiki.thumbnail,
          source: commonsMeta?.source || 'Wikipedia',
          license: commonsMeta?.license || 'CC-BY-SA 3.0',
          creator: commonsMeta?.creator || null,
          rightsHolder: commonsMeta?.rightsHolder || null,
          image_credit: wikimediaCredit || null,
        });
        console.log(`[Enrichment] Wikipedia: got thumbnail`);
      }
    } else if (wikiResult.status === 'rejected') {
      console.error(`[Enrichment] Wikipedia fetch failed:`, wikiResult.reason?.message);
    }
  } catch (err) {
    console.error(`[Enrichment] Wikipedia processing failed:`, err.message);
  }

  // Process GBIF species results
  let gbifTaxonKey = null;
  try {
    const gbifSpecies = gbifSpeciesResult.status === 'fulfilled' ? gbifSpeciesResult.value : null;
    if (gbifSpecies) {
      gbifTaxonKey = gbifSpecies.key || null;
      if (!result.taxonomy) result.taxonomy = gbifSpecies.taxonomy;
      if (!result.habitat && gbifSpecies.habitat) {
        result.habitat = gbifSpecies.habitat;
      }
      if (gbifSpecies.source && !result.external_links.gbif) {
        result.sources.push({ type: 'gbif', url: gbifSpecies.source });
        result.external_links.gbif = gbifSpecies.source;
      }
      console.log(`[Enrichment] GBIF species: got taxonomy${result.habitat ? ' and habitat' : ''}`);
    } else if (gbifSpeciesResult.status === 'rejected') {
      console.error(`[Enrichment] GBIF species metadata fetch failed:`, gbifSpeciesResult.reason?.message);
    }
  } catch (err) {
    console.error(`[Enrichment] GBIF species processing failed:`, err.message);
  }

  // 2) Fetch Bangladesh coordinates from GBIF (without requiring StillImage media) & images if needed
  const needImages = result.images.length === 0;
  const needCoords = result.coords.length === 0;

  if (needCoords) {
    const bdCoords = await fetchBangladeshCoordsFromGBIF(scientificName, gbifTaxonKey, 15);
    if (bdCoords.length > 0) {
      result.coords.push(...bdCoords);
      console.log(`[Enrichment] GBIF BD coords: got ${bdCoords.length} coordinates`);
    }
  }

  if (needImages || result.coords.length === 0) {
    try {
      console.log(`[Enrichment] Fetching from GBIF (needImages: ${needImages}, needCoords: ${result.coords.length === 0})`);
      const gbif = await fetchFromGBIF(scientificName, 8, gbifTaxonKey);
      if (gbif.images && gbif.images.length > 0 && needImages) {
        const mappedImages = (await Promise.all(gbif.images.map(async (i) => {
          const url = i.url || i.identifier || i.image || null;
          if (!url) return null;

          const isWikimedia = /wikimedia|wikipedia/i.test(String(url)) || /wikimedia|wikipedia/i.test([i.source, i.creator, i.rightsHolder, i.license].join(' '));
          const commonsMeta = isWikimedia ? await fetchWikimediaCommonsMetadata(url) : null;

          return {
            url,
            source: commonsMeta?.source || i.source || 'GBIF',
            license: commonsMeta?.license || i.license || null,
            creator: commonsMeta?.creator || i.creator || null,
            rightsHolder: commonsMeta?.rightsHolder || i.rightsHolder || null,
            image_credit: commonsMeta
              ? buildImageCredit(commonsMeta)
              : buildImageCredit({
                  creator: commonsMeta?.creator || i.creator || null,
                  author: commonsMeta?.creator || i.creator || null,
                  rightsHolder: commonsMeta?.rightsHolder || i.rightsHolder || null,
                  license: commonsMeta?.license || i.license || null,
                  source: commonsMeta?.source || i.source || 'GBIF',
                }),
          };
        }))).filter(Boolean);

        result.images.push(...mappedImages);
        if (gbif.images.length > 0) {
          result.sources.push({ type: 'gbif_occurrence', url: 'https://www.gbif.org' });
          console.log(`[Enrichment] GBIF: got ${gbif.images.length} images`);
        }
      }
      if (gbif.coords && gbif.coords.length > 0 && needCoords) {
        result.coords.push(...gbif.coords);
        console.log(`[Enrichment] GBIF: got ${gbif.coords.length} coordinates`);
      }
    } catch (err) {
      console.error(`[Enrichment] GBIF fetch failed:`, err.message);
      // Return partial results (images from Wikipedia if any)
    }
  }

  if (result.images.length > 0) {
    result.images = result.images.map((image) => ({
      ...image,
      image_credit: image.image_credit || buildImageCredit(image) || image.source || null,
    }));
  }

  console.log(`[Enrichment] Finished: description=${!!result.description}, habitat=${!!result.habitat}, taxonomy=${!!result.taxonomy}, images=${result.images.length}, coords=${result.coords.length}`);
  return result;
}

module.exports = { enrichByScientificName };
