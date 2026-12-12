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
    const description = stripHtml(ext.ImageDescription?.value || '');

    return {
      creator: author || null,
      rightsHolder: rightsHolder || 'Wikimedia Commons',
      license: license || 'Unknown license',
      description,
      sex: detectImageSex(`${fileName} ${description}`),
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
function parseAuthorship(raw) {
  const cleaned = normalizeText(String(raw || '').replace(/\[\w+\]/g, ''));
  if (!cleaned) return { taxonomic_authority: '', authority_year: null };
  const unparen = cleaned.replace(/^\((.+)\)$/, '$1').trim();
  const yearMatch = unparen.match(/\b(17\d{2}|18\d{2}|19\d{2}|20\d{2})\b/);
  const authority_year = yearMatch ? parseInt(yearMatch[1], 10) : null;
  const taxonomic_authority = unparen
    .replace(/,?\s*\b(17\d{2}|18\d{2}|19\d{2}|20\d{2})\b.*$/, '')
    .replace(/[,;\s]+$/, '')
    .trim();
  return { taxonomic_authority, authority_year };
}

function parseIucnCategoryFromText(text) {
  const s = normalizeText(text).toLowerCase();
  if (!s) return null;
  if (s.includes('extinct in the wild')) return 'EW';
  if (s.includes('critically endangered')) return 'CR';
  if (s.includes('regionally extinct')) return 'RE';
  if (s.includes('near threatened')) return 'NT';
  if (s.includes('least concern')) return 'LC';
  if (s.includes('data deficient')) return 'DD';
  if (s.includes('not evaluated')) return 'NE';
  if (s.includes('endangered')) return 'EN';
  if (s.includes('vulnerable')) return 'VU';
  if (/\bextinct\b/.test(s)) return 'EX';
  return null;
}

function detectImageSex(text) {
  const s = normalizeText(text);
  if (!s) return null;
  const hasFemale = /\bfemales?\b|♀/i.test(s) && !/\bfemale[- ]like\b/i.test(s);
  const hasMale = /\bmales?\b|♂/i.test(s) && !/\bmale[- ]like\b/i.test(s);
  if (hasMale && hasFemale) return 'both';
  if (hasFemale) return 'female';
  if (hasMale) return 'male';
  return null;
}

function isCandidateWikiPhotoFilename(fileName) {
  const cleanFile = String(fileName || '').toLowerCase();
  if (!cleanFile || !/\.(jpe?g|png|webp)$/i.test(cleanFile)) return false;
  if (/(map|range|distribution|cladogram|diagram|logo|icon|commons|wikispecies|stamp|flag|iucn|status)/i.test(cleanFile)) {
    return false;
  }
  return true;
}

function isSpeciesMatchingText(text, scientificName, commonName = '') {
  const normalized = normalizeText(text).toLowerCase().replace(/[_-]+/g, ' ');
  if (!normalized) return false;
  const parts = normalizeText(scientificName).toLowerCase().split(' ').filter(Boolean);
  if (parts.length >= 2) {
    const [genus, epithet] = parts;
    if (normalized.includes(genus) && normalized.includes(epithet)) return true;
    const abbrevRegex = new RegExp(`\\b${genus[0]}\\.?\\s+${epithet}\\b`, 'i');
    if (abbrevRegex.test(normalized)) return true;
  }
  if (commonName) {
    const commonWords = normalizeText(commonName)
      .toLowerCase()
      .split(/[\s-]+/)
      .filter((w) => w.length >= 3);
    if (commonWords.length >= 2 && commonWords.every((w) => normalized.includes(w))) {
      return true;
    }
    if (commonWords.length === 1 && commonWords[0].length >= 4 && normalized.includes(commonWords[0])) {
      return true;
    }
  }
  return false;
}

async function fetchAdditionalWikipediaImages(pageTitle, scientificName, commonName, primaryUrl, maxAdditional = 2) {
  if (!pageTitle || maxAdditional <= 0) return [];
  try {
    const listParams = new URLSearchParams({
      action: 'query',
      titles: pageTitle,
      prop: 'images',
      redirects: '1',
      imlimit: '30',
      format: 'json',
      origin: '*',
    });
    const listData = await fetchJSON(`https://en.wikipedia.org/w/api.php?${listParams.toString()}`, 12000);
    const page = Object.values(listData?.query?.pages || {})[0];
    const primaryFile = extractWikimediaFileName(primaryUrl).toLowerCase();
    const candidateTitles = (page?.images || [])
      .map((img) => img.title)
      .filter((t) => {
        if (typeof t !== 'string') return false;
        const fileName = t.replace(/^File:/i, '');
        if (!isCandidateWikiPhotoFilename(fileName)) return false;
        const clean = fileName.replace(/_/g, ' ').trim().toLowerCase();
        return !primaryFile || clean !== primaryFile;
      })
      .slice(0, 15);

    if (candidateTitles.length === 0) return [];

    const infoParams = new URLSearchParams({
      action: 'query',
      titles: candidateTitles.join('|'),
      prop: 'imageinfo',
      iiprop: 'url|extmetadata',
      iiurlwidth: '960',
      format: 'json',
      origin: '*',
    });
    const infoData = await fetchJSON(`${WIKIMEDIA_COMMONS_API}?${infoParams.toString()}`, 12000);
    const pages = Object.values(infoData?.query?.pages || {});
    const extras = [];
    const seenFiles = new Set(primaryFile ? [primaryFile] : []);

    for (const p of pages) {
      const info = p?.imageinfo?.[0];
      const url = info?.thumburl || info?.url;
      if (!url) continue;
      const fname = extractWikimediaFileName(url).toLowerCase();
      if (fname && seenFiles.has(fname)) continue;

      const ext = info?.extmetadata || {};
      const description = stripHtml(ext.ImageDescription?.value || '');
      const matchesFilename = isSpeciesMatchingText(fname, scientificName, commonName);
      const isComparisonCaption = /\b(similar to|unlike|compared with|related species)\b/i.test(description);
      const matchesDescription = !isComparisonCaption && isSpeciesMatchingText(description, scientificName, commonName);
      if (!matchesFilename && !matchesDescription) continue;

      if (fname) seenFiles.add(fname);
      const creator = stripHtml(ext.Artist?.value || ext.Credit?.value || ext.Creator?.value || '');
      const license = stripHtml(ext.LicenseShortName?.value || ext.UsageTerms?.value || ext.License?.value || '');
      const rightsHolder = stripHtml(ext.Copyrighted?.value || description || ext.AttributionRequired?.value || '');

      extras.push({
        url,
        sex: detectImageSex(`${fname} ${description}`),
        source: 'Wikimedia Commons',
        license: license || 'CC-BY-SA',
        creator: creator || null,
        rightsHolder: rightsHolder || 'Wikimedia Commons',
        image_credit: buildImageCredit({
          creator: creator || null,
          rightsHolder: rightsHolder || 'Wikimedia Commons',
          license: license || 'Unknown license',
          source: 'Wikimedia Commons',
        }),
      });
      if (extras.length >= maxAdditional) break;
    }

    return extras;
  } catch (err) {
    console.error(`[Enrichment] Additional Wikipedia images failed for "${scientificName}": ${err.message}`);
    return [];
  }
}

async function fetchFromWikipedia(scientificName) {
  if (!scientificName) return null;
  const decodedTitle = scientificName.replace(/\s+/g, '_');
  const title = encodeURIComponent(decodedTitle);
  try {
    const [summaryRes, extLinksRes, htmlRes] = await Promise.allSettled([
      fetchJSON(`${WIKIPEDIA_SUMMARY}${title}`, 15000),
      fetchJSON(`https://en.wikipedia.org/w/api.php?action=query&prop=extlinks&titles=${title}&redirects=1&format=json&ellimit=500`, 15000),
      fetchText(`${WIKIPEDIA_HTML}${title}`, 15000),
    ]);

    let description = null;
    let thumbnail = null;
    let source = null;
    let iucnLink = null;
    let references = '';
    let englishName = null;
    let conservationStatus = null;
    let conservationStatusYear = null;
    let taxonomy = null;

    if (summaryRes.status === 'fulfilled' && summaryRes.value) {
      const data = summaryRes.value;
      description = data.extract || null;
      thumbnail = data.thumbnail?.source || null;
      source = data.content_urls?.desktop?.page || null;
      const summaryTitle = normalizeText(data.title);
      if (summaryTitle && summaryTitle.toLowerCase() !== scientificName.trim().toLowerCase()) {
        englishName = summaryTitle;
      }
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

        // Extract Global IUCN Conservation Status & year from Wikipedia taxobox
        const biotaText = $('.infobox.biota').text();
        if (biotaText) {
          const statusRow = $('.infobox.biota tr').filter((_, tr) => {
            const txt = $(tr).text().toLowerCase();
            return txt.includes('conservation status') || txt.includes('iucn');
          }).text();
          conservationStatus = parseIucnCategoryFromText(statusRow || biotaText);
          const yearMatch = (statusRow || '').match(/\b(19\d{2}|20\d{2})\b/);
          if (yearMatch) {
            conservationStatusYear = parseInt(yearMatch[1], 10);
          }

          // Extract taxonomy (Kingdom -> Genus) from Wikipedia taxobox
          const parsedTax = {
            kingdom: '',
            phylum: '',
            class: '',
            order: '',
            family: '',
            genus: '',
          };
          const rankMap = {
            kingdom: 'kingdom',
            phylum: 'phylum',
            division: 'phylum',
            class: 'class',
            order: 'order',
            family: 'family',
            genus: 'genus',
          };
          $('.infobox.biota tr').each((_, tr) => {
            const cells = $(tr).children('th, td');
            if (cells.length < 2) return;
            const rawLabel = normalizeText($(cells[0]).text()).replace(/:$/, '').toLowerCase();
            const targetRank = rankMap[rawLabel];
            if (!targetRank || parsedTax[targetRank]) return;
            const rawVal = normalizeText($(cells[1]).text().replace(/\[\w+\]/g, ''));
            const firstToken = rawVal.split(/[\s(]/)[0]?.replace(/[^A-Za-z-]/g, '');
            if (firstToken && /^[A-Z][a-z-]+$/.test(firstToken)) {
              parsedTax[targetRank] = firstToken;
            }
          });
          if (Object.values(parsedTax).some(Boolean)) {
            taxonomy = parsedTax;
          }

          // Extract taxonomic authority & year from Wikipedia taxobox binomial cell
          // Wikipedia uses <div>, <small>, <span>, or bare text after <br> (or the next <tr>).
          const $binomTr = $('.infobox.biota .binomial').first().closest('tr');
          const $binomCell = $('.infobox.biota .binomial').first().closest('td');
          let rawAuthority = '';
          if ($binomCell.length) {
            const cellClone = $binomCell.clone();
            cellClone.find('.binomial').remove();
            rawAuthority = normalizeText(cellClone.text());
          }
          if (!/\b(17\d{2}|18\d{2}|19\d{2}|20\d{2})\b/.test(rawAuthority) && $binomTr.length) {
            const nextTrText = normalizeText($binomTr.next('tr').text());
            if (/\b(17\d{2}|18\d{2}|19\d{2}|20\d{2})\b/.test(nextTrText)) {
              rawAuthority = nextTrText;
            }
          }
          if (!rawAuthority) {
            const binomialHeader = $('.infobox.biota tr').filter((_, tr) => /binomial name/i.test($(tr).text())).first();
            if (binomialHeader.length) {
              const headerNextText = normalizeText(binomialHeader.next('tr').text());
              rawAuthority = headerNextText.replace(new RegExp(scientificName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), '').trim();
            }
          }
          if (!rawAuthority) {
            rawAuthority = normalizeText($('.infobox.biota .authority').first().text() || '');
          }
          if (rawAuthority) {
            const parsedAuth = parseAuthorship(rawAuthority);
            if (parsedAuth.taxonomic_authority || parsedAuth.authority_year) {
              taxonomy = taxonomy || {
                kingdom: '',
                phylum: '',
                class: '',
                order: '',
                family: '',
                genus: '',
              };
              if (parsedAuth.taxonomic_authority) taxonomy.taxonomic_authority = parsedAuth.taxonomic_authority;
              if (parsedAuth.authority_year) taxonomy.authority_year = parsedAuth.authority_year;
            }
          }
        }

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

    const primaryFile = extractWikimediaFileName(thumbnail).toLowerCase();
    const additionalImages = (await fetchAdditionalWikipediaImages(decodedTitle, scientificName, englishName || '', thumbnail || '', 2))
      .filter((img) => {
        const f = extractWikimediaFileName(img.url).toLowerCase();
        return !primaryFile || !f || f !== primaryFile;
      })
      .slice(0, 2);

    return {
      description,
      habitat: deriveHabitatFromText(description),
      thumbnail,
      additionalImages,
      source,
      iucnLink,
      references,
      englishName,
      conservationStatus,
      conservationStatusYear,
      taxonomy,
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
    // Run exact GBIF Backbone /match (best structured source for authorship & year) alongside /search
    const [matchData, searchData] = await Promise.all([
      fetchJSON(`${GBIF_SPECIES_BASE}/match?name=${encodeURIComponent(scientificName)}`, 12000).catch(() => null),
      fetchJSON(`${GBIF_SPECIES_SEARCH}?${searchParams.toString()}`, 12000).catch(() => ({ results: [] })),
    ]);

    const results = Array.isArray(searchData?.results) ? searchData.results : [];
    const targetLower = scientificName.trim().toLowerCase();
    const firstSearchMatch = results.find((r) => (r.canonicalName || '').toLowerCase() === targetLower) || results[0] || null;
    const validBackbone = matchData && matchData.matchType && matchData.matchType !== 'NONE' && matchData.usageKey ? matchData : null;
    const firstMatch = validBackbone
      ? {
          key: validBackbone.usageKey,
          kingdom: validBackbone.kingdom || firstSearchMatch?.kingdom,
          phylum: validBackbone.phylum || firstSearchMatch?.phylum,
          class: validBackbone.class || firstSearchMatch?.class,
          order: validBackbone.order || firstSearchMatch?.order,
          family: validBackbone.family || firstSearchMatch?.family,
          genus: validBackbone.genus || firstSearchMatch?.genus,
          authorship: validBackbone.authorship || firstSearchMatch?.authorship || '',
        }
      : firstSearchMatch;
    if (!firstMatch) return null;

    const [descriptionsData] = await Promise.all([
      fetchJSON(`${GBIF_SPECIES_BASE}/${firstMatch.key}/descriptions?limit=10`, 12000).catch(() => ({ results: [] })),
    ]);

    const descriptionText = Array.isArray(descriptionsData.results)
      ? descriptionsData.results.map((item) => pickFirstText(item.description, item.value, item.text)).filter(Boolean).join(' ')
      : '';

    const parsedAuth = parseAuthorship(firstMatch.authorship || '');

    return {
      key: firstMatch.key || null,
      taxonomy: {
        kingdom: pickFirstText(firstMatch.kingdom),
        phylum: pickFirstText(firstMatch.phylum),
        class: pickFirstText(firstMatch.class),
        order: pickFirstText(firstMatch.order),
        family: pickFirstText(firstMatch.family),
        genus: pickFirstText(firstMatch.genus),
        taxonomic_authority: parsedAuth.taxonomic_authority || '',
        authority_year: parsedAuth.authority_year || null,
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

  const runGbifQuery = async ({ useTaxonKey, strictGeospatial }) => {
    const queryParams = new URLSearchParams({
      country: 'BD',
      hasCoordinate: 'true',
      limit: '40',
    });
    if (strictGeospatial) {
      queryParams.set('hasGeospatialIssue', 'false');
    }
    if (useTaxonKey && taxonKey) {
      queryParams.set('taxonKey', String(taxonKey));
    } else if (scientificName) {
      queryParams.set('scientificName', scientificName);
    } else {
      return [];
    }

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
  };

  try {
    let coords = await runGbifQuery({ useTaxonKey: Boolean(taxonKey), strictGeospatial: true });
    if (coords.length === 0 && taxonKey && scientificName) {
      coords = await runGbifQuery({ useTaxonKey: false, strictGeospatial: true });
    }
    if (coords.length === 0) {
      coords = await runGbifQuery({ useTaxonKey: Boolean(taxonKey), strictGeospatial: false });
    }
    return coords;
  } catch (err) {
    console.error(`[Enrichment] GBIF Bangladesh coords lookup failed for "${scientificName}": ${err.message}`);
    return [];
  }
}

async function fetchBangladeshCoordsFromiNaturalist(scientificName, limit = 15) {
  if (!scientificName) return [];
  try {
    const params = new URLSearchParams({
      taxon_name: scientificName,
      swlat: '20.3',
      swlng: '88.0',
      nelat: '26.7',
      nelng: '92.7',
      per_page: '30',
      order_by: 'observed_on',
    });
    const data = await fetchJSON(`${INATURALIST_OBSERVATIONS}?${params.toString()}`, 12000);
    const results = Array.isArray(data.results) ? data.results : [];
    const seen = new Set();
    const coords = [];

    for (const obs of results) {
      let lat = null;
      let lng = null;
      if (obs.geojson?.coordinates?.length === 2) {
        lng = Number(obs.geojson.coordinates[0]);
        lat = Number(obs.geojson.coordinates[1]);
      } else if (typeof obs.location === 'string' && obs.location.includes(',')) {
        const [rawLat, rawLng] = obs.location.split(',');
        lat = Number(rawLat);
        lng = Number(rawLng);
      }
      if (!isWithinBangladesh(lat, lng)) continue;

      const dedupKey = `${lat.toFixed(3)},${lng.toFixed(3)}`;
      if (seen.has(dedupKey)) continue;
      seen.add(dedupKey);

      coords.push({
        lat,
        lng,
        label: normalizeText(obs.place_guess || 'Bangladesh').slice(0, 120) || 'Bangladesh',
      });
      if (coords.length >= limit) break;
    }

    return coords;
  } catch (err) {
    console.error(`[Enrichment] iNaturalist BD coords lookup failed for "${scientificName}": ${err.message}`);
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
const WIKIDATA_IUCN_QIDS = {
  Q237350: 'EX',
  Q239509: 'EW',
  Q219127: 'CR',
  Q11394: 'EN',
  Q278113: 'VU',
  Q719675: 'NT',
  Q211005: 'LC',
  Q3245245: 'DD',
  Q3350324: 'NE',
};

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
    const entityData = await fetchJSON(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${candidateIds}&format=json&props=claims|sitelinks/urls|labels&languages=en|bn`, 12000);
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

    // English & Bengali common names (prefer P1843 taxon common name, fall back to Wikidata labels)
    const commonClaims = Array.isArray(claims['P1843']) ? claims['P1843'] : [];
    const findCommonByLang = (lang) => {
      const hit = commonClaims.find((c) => c.mainsnak?.datavalue?.value?.language === lang);
      return normalizeText(hit?.mainsnak?.datavalue?.value?.text || '');
    };
    const labelEn = normalizeText(entity.labels?.en?.value || '');
    const labelBn = normalizeText(entity.labels?.bn?.value || '');
    const englishName = findCommonByLang('en') || (labelEn && labelEn.toLowerCase() !== targetLower ? labelEn : '');
    const bengaliName = findCommonByLang('bn') || labelBn || '';

    // IUCN Global Conservation Status (P141) + assessment year qualifier (P585)
    let conservationStatus = null;
    let conservationStatusYear = null;
    const statusClaim = Array.isArray(claims['P141']) ? claims['P141'][0] : null;
    const statusQid = statusClaim?.mainsnak?.datavalue?.value?.id;
    if (statusQid && WIKIDATA_IUCN_QIDS[statusQid]) {
      conservationStatus = WIKIDATA_IUCN_QIDS[statusQid];
      const timeVal = statusClaim?.qualifiers?.P585?.[0]?.mainsnak?.datavalue?.value?.time;
      const yearMatch = typeof timeVal === 'string' ? timeVal.match(/^[+-]?(\d{4})/) : null;
      if (yearMatch) {
        conservationStatusYear = parseInt(yearMatch[1], 10);
      }
    }

    return {
      links,
      englishName: englishName || null,
      bengaliName: bengaliName || null,
      conservationStatus,
      conservationStatusYear,
    };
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
    if (!match) return null;

    const rawPhotos = [];
    if (match.default_photo) rawPhotos.push(match.default_photo);
    if (Array.isArray(match.taxon_photos)) {
      for (const tp of match.taxon_photos) {
        if (tp?.photo) rawPhotos.push(tp.photo);
      }
    }

    const seenUrls = new Set();
    const images = [];
    for (const p of rawPhotos) {
      const url = p.medium_url || p.url || p.large_url || null;
      if (!url || seenUrls.has(url)) continue;
      seenUrls.add(url);
      const attribution = normalizeText(p.attribution || '');
      const license = normalizeLicenseLabel(p.license_code || '');
      images.push({
        url: String(url).replace(/^http:\/\//i, 'https://'),
        sex: detectImageSex(attribution),
        source: 'iNaturalist',
        license: license || null,
        creator: attribution || null,
        image_credit: attribution || (license ? `iNaturalist (${license})` : 'iNaturalist'),
      });
      if (images.length >= 3) break;
    }

    return {
      url: `https://www.inaturalist.org/taxa/${match.id}`,
      images,
    };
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
    english_name: null,
    bengali_name: null,
    conservation_status: null,
    conservation_status_year: null,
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

  // Process Wikidata links, common names, and global IUCN conservation status
  if (wikidataResult.status === 'fulfilled' && wikidataResult.value) {
    const wd = wikidataResult.value;
    if (wd.links) {
      result.external_links = { ...result.external_links, ...wd.links };
    }
    if (wd.englishName) result.english_name = wd.englishName;
    if (wd.bengaliName) result.bengali_name = wd.bengaliName;
    if (wd.conservationStatus) result.conservation_status = wd.conservationStatus;
    if (wd.conservationStatusYear) result.conservation_status_year = wd.conservationStatusYear;
  }

  // Fallback to Catalogue of Life
  if (!result.external_links.col && colResult.status === 'fulfilled' && colResult.value) {
    result.external_links.col = colResult.value;
    console.log(`[Enrichment] Catalogue of Life: got link via ChecklistBank API`);
  }

  // Fallback to iNaturalist
  const inatData = inatResult.status === 'fulfilled' ? inatResult.value : null;
  if (!result.external_links.inaturalist && inatData?.url) {
    result.external_links.inaturalist = inatData.url;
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
      if (wiki.englishName && !result.english_name) {
        result.english_name = wiki.englishName;
      }
      if (wiki.conservationStatus && !result.conservation_status) {
        result.conservation_status = wiki.conservationStatus;
      }
      if (wiki.conservationStatusYear && !result.conservation_status_year) {
        result.conservation_status_year = wiki.conservationStatusYear;
      }
      if (wiki.taxonomy) {
        result.taxonomy = { ...wiki.taxonomy };
      }
      if (wiki.thumbnail) {
        const commonsMeta = await fetchWikimediaCommonsMetadata(wiki.thumbnail);
        const wikimediaCredit = commonsMeta
          ? buildImageCredit(commonsMeta)
          : null;
        result.images.push({
          url: wiki.thumbnail,
          sex: commonsMeta?.sex || detectImageSex(wiki.thumbnail),
          source: commonsMeta?.source || 'Wikipedia',
          license: commonsMeta?.license || 'CC-BY-SA 3.0',
          creator: commonsMeta?.creator || null,
          rightsHolder: commonsMeta?.rightsHolder || null,
          image_credit: wikimediaCredit || null,
        });
        console.log(`[Enrichment] Wikipedia: got thumbnail`);
      }
      if (Array.isArray(wiki.additionalImages) && wiki.additionalImages.length > 0) {
        result.images.push(...wiki.additionalImages.slice(0, 2));
        console.log(`[Enrichment] Wikipedia: got ${Math.min(2, wiki.additionalImages.length)} additional species-matching images`);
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
      if (gbifSpecies.taxonomy) {
        if (!result.taxonomy) {
          result.taxonomy = { ...gbifSpecies.taxonomy };
        } else {
          ['kingdom', 'phylum', 'class', 'order', 'family', 'genus', 'taxonomic_authority', 'authority_year'].forEach((rank) => {
            if (!result.taxonomy[rank] && gbifSpecies.taxonomy[rank]) {
              result.taxonomy[rank] = gbifSpecies.taxonomy[rank];
            }
          });
        }
      }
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
    } else {
      const inatCoords = await fetchBangladeshCoordsFromiNaturalist(scientificName, 15);
      if (inatCoords.length > 0) {
        result.coords.push(...inatCoords);
        console.log(`[Enrichment] iNaturalist BD coords: got ${inatCoords.length} coordinates`);
      }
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

  // Fallback to iNaturalist taxon photos if both Wikipedia and GBIF returned 0 images
  if (result.images.length === 0 && Array.isArray(inatData?.images) && inatData.images.length > 0) {
    result.images.push(...inatData.images);
    result.sources.push({ type: 'inaturalist', url: inatData.url || 'https://www.inaturalist.org' });
    console.log(`[Enrichment] iNaturalist fallback: got ${inatData.images.length} images`);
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
