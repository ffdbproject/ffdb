// ============================================================
// FFDB - Flora and Fauna Database of Bangladesh
// Taxonomy Audit Service
// Periodically checks published species against GBIF Backbone
// Taxonomy to detect accepted scientific name changes (synonyms)
// and queues them for Admin review.
// ============================================================

const { pool } = require('../config/db');

const GBIF_MATCH_URL = 'https://api.gbif.org/v1/species/match';
const GBIF_SPECIES_URL = 'https://api.gbif.org/v1/species';
const WIKIPEDIA_SUMMARY_URL = 'https://en.wikipedia.org/api/rest_v1/page/summary';
const WIKIDATA_API_URL = 'https://www.wikidata.org/w/api.php';
const AUDIT_HEADERS = {
  'User-Agent': 'FFDB-TaxonomyAudit/1.0 (https://ffdb.bd; mailto:ffdbproject@gmail.com)',
  Accept: 'application/json',
};

const DEFAULT_BATCH_SIZE = 100;
const MAX_BATCH_SIZE = 200;
const RECHECK_INTERVAL_DAYS = 60;
const REQUEST_DELAY_MS = 750;
const DAILY_INTERVAL_MS = 24 * 60 * 60 * 1000;
const STARTUP_DELAY_MS = 2 * 60 * 1000;

let isAuditRunning = false;
let schedulerStarted = false;
let lastAuditSummary = null;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeText(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function parseAuthorityAndYear(authorship) {
  const raw = normalizeText(authorship);
  if (!raw) return { authority: null, year: null };

  const cleaned = raw.replace(/^\((.+)\)$/, '$1').trim();
  const yearMatch = cleaned.match(/^(.*?)[,\s]+(1[789]\d{2}|20\d{2})$/);
  if (yearMatch) {
    const authority = normalizeText(yearMatch[1].replace(/[,\s]+$/, '')) || null;
    const year = parseInt(yearMatch[2], 10);
    return { authority, year: Number.isFinite(year) ? year : null };
  }

  return { authority: raw, year: null };
}

/**
 * Checks (read-only) whether the taxonomy audit migration has been applied
 * and the app DB user has access, without running DDL at runtime.
 */
async function checkTaxonomySchemaReady() {
  try {
    await pool.query(`SELECT taxonomy_checked_at FROM species LIMIT 0`);
    await pool.query(`SELECT id FROM taxonomy_alerts LIMIT 0`);
    return { ready: true };
  } catch (err) {
    if (err && (err.code === '42P01' || err.code === '42703' || err.code === '42501')) {
      return {
        ready: false,
        message: 'Taxonomy audit migration/permissions not applied yet. Run backend/src/db/migration_add_taxonomy_audit.sql as the database owner.',
      };
    }
    throw err;
  }
}

async function fetchJsonWithTimeout(url, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: AUDIT_HEADERS, signal: controller.signal });
    if (res.status === 429) {
      const err = new Error('Rate limited by GBIF API (429)');
      err.code = 'RATE_LIMITED';
      throw err;
    }
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Best-effort cross-check against Wikipedia + Wikidata P225 (taxon name).
 * Returns the canonical scientific name used by Wikipedia/Wikidata, or null.
 */
async function getWikipediaTaxonName(scientificName) {
  try {
    const slug = encodeURIComponent(scientificName.replace(/\s+/g, '_'));
    const summary = await fetchJsonWithTimeout(`${WIKIPEDIA_SUMMARY_URL}/${slug}`, 8000);
    const qid = summary?.wikibase_item;
    if (!qid) return null;

    const wdUrl = `${WIKIDATA_API_URL}?action=wbgetentities&ids=${encodeURIComponent(qid)}&props=claims&format=json`;
    const wd = await fetchJsonWithTimeout(wdUrl, 8000);
    const p225 = wd?.entities?.[qid]?.claims?.P225?.[0]?.mainsnak?.datavalue?.value;
    return normalizeText(p225) || null;
  } catch {
    return null;
  }
}

/**
 * Checks a single species row against GBIF Backbone Taxonomy.
 * Cross-checks Wikipedia/Wikidata so we don't flag species where GBIF lags behind.
 * Returns null if accepted/unchanged, or suggestion metadata if synonym.
 */
async function checkSpeciesWithGBIF(speciesRow) {
  const scientificName = normalizeText(speciesRow.scientific_name);
  if (!scientificName) return null;

  const inferredKingdom = normalizeText(speciesRow.kingdom)
    || (speciesRow.category === 'flora' ? 'Plantae' : speciesRow.category === 'fauna' ? 'Animalia' : '');

  const params = new URLSearchParams({ name: scientificName, strict: 'true' });
  if (inferredKingdom) params.set('kingdom', inferredKingdom);

  const match = await fetchJsonWithTimeout(`${GBIF_MATCH_URL}?${params.toString()}`);

  if (
    !match
    || match.matchType !== 'EXACT'
    || match.status !== 'SYNONYM'
    || !match.acceptedUsageKey
  ) {
    return null;
  }

  const accepted = await fetchJsonWithTimeout(`${GBIF_SPECIES_URL}/${encodeURIComponent(match.acceptedUsageKey)}`);
  const suggestedName = normalizeText(accepted?.canonicalName || accepted?.species);

  if (!suggestedName || suggestedName.toLowerCase() === scientificName.toLowerCase()) {
    return null;
  }

  // Require at least a binomial name for species-level suggestions
  if (suggestedName.split(/\s+/).length < 2) {
    return null;
  }

  // Cross-check Wikipedia/Wikidata: if Wikipedia already uses our current scientific name,
  // GBIF Backbone is likely lagging behind a recent taxonomic split/update — skip flagging.
  const wikiTaxonName = await getWikipediaTaxonName(scientificName);
  if (wikiTaxonName && wikiTaxonName.toLowerCase() === scientificName.toLowerCase()) {
    return null;
  }

  const { authority, year } = parseAuthorityAndYear(accepted?.authorship);

  return {
    species_id: speciesRow.id,
    current_name: scientificName,
    suggested_name: suggestedName,
    suggested_authority: authority,
    suggested_year: year,
    source: 'gbif',
    external_key: String(match.acceptedUsageKey),
    match_confidence: Number.isFinite(Number(match.confidence)) ? Number(match.confidence) : null,
  };
}

/**
 * Upserts a pending taxonomy alert unless the admin already reviewed this exact suggestion.
 */
async function recordTaxonomyAlert(suggestion) {
  const result = await pool.query(
    `INSERT INTO taxonomy_alerts (
       species_id, current_name, suggested_name, suggested_authority,
       suggested_year, source, external_key, match_confidence, status
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'pending')
     ON CONFLICT (species_id, suggested_name) DO UPDATE SET
       current_name = EXCLUDED.current_name,
       suggested_authority = COALESCE(EXCLUDED.suggested_authority, taxonomy_alerts.suggested_authority),
       suggested_year = COALESCE(EXCLUDED.suggested_year, taxonomy_alerts.suggested_year),
       external_key = COALESCE(EXCLUDED.external_key, taxonomy_alerts.external_key),
       match_confidence = COALESCE(EXCLUDED.match_confidence, taxonomy_alerts.match_confidence),
       updated_at = NOW()
     WHERE taxonomy_alerts.status = 'pending'
     RETURNING id`,
    [
      suggestion.species_id,
      suggestion.current_name,
      suggestion.suggested_name,
      suggestion.suggested_authority,
      suggestion.suggested_year,
      suggestion.source,
      suggestion.external_key,
      suggestion.match_confidence,
    ]
  );
  return result.rowCount > 0;
}

/**
 * Runs a throttled sequential taxonomy audit batch.
 */
async function runTaxonomyAuditBatch({ limit = DEFAULT_BATCH_SIZE, force = false } = {}) {
  if (isAuditRunning) {
    return { skipped: true, reason: 'Taxonomy audit is already running' };
  }

  isAuditRunning = true;
  const startedAt = new Date().toISOString();
  const safeLimit = Math.min(Math.max(parseInt(limit, 10) || DEFAULT_BATCH_SIZE, 1), MAX_BATCH_SIZE);

  let checked = 0;
  let flagged = 0;
  let errors = 0;
  let rateLimited = false;

  try {
    const schema = await checkTaxonomySchemaReady();
    if (!schema.ready) {
      return { skipped: true, reason: schema.message };
    }

    const query = force
      ? `SELECT s.id, s.scientific_name, s.category, t.kingdom
         FROM species s
         LEFT JOIN taxonomy t ON t.species_id = s.id
         WHERE s.status = 'published'
         ORDER BY s.taxonomy_checked_at ASC NULLS FIRST, s.id ASC
         LIMIT $1`
      : `SELECT s.id, s.scientific_name, s.category, t.kingdom
         FROM species s
         LEFT JOIN taxonomy t ON t.species_id = s.id
         WHERE s.status = 'published'
           AND (s.taxonomy_checked_at IS NULL OR s.taxonomy_checked_at < NOW() - ($2 || ' days')::INTERVAL)
         ORDER BY s.taxonomy_checked_at ASC NULLS FIRST, s.id ASC
         LIMIT $1`;

    const params = force ? [safeLimit] : [safeLimit, String(RECHECK_INTERVAL_DAYS)];
    const { rows } = await pool.query(query, params);

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      try {
        const suggestion = await checkSpeciesWithGBIF(row);
        if (suggestion) {
          const insertedOrUpdated = await recordTaxonomyAlert(suggestion);
          if (insertedOrUpdated) flagged++;
        }
        await pool.query('UPDATE species SET taxonomy_checked_at = NOW() WHERE id = $1', [row.id]);
        checked++;
      } catch (err) {
        if (err && err.code === 'RATE_LIMITED') {
          rateLimited = true;
          break;
        }
        errors++;
      }

      if (i < rows.length - 1) {
        await sleep(REQUEST_DELAY_MS);
      }
    }

    lastAuditSummary = {
      startedAt,
      finishedAt: new Date().toISOString(),
      checked,
      flagged,
      errors,
      rateLimited,
    };

    return lastAuditSummary;
  } finally {
    isAuditRunning = false;
  }
}

async function listTaxonomyAlerts({ status = 'pending', limit = 100 } = {}) {
  const schema = await checkTaxonomySchemaReady();
  if (!schema.ready) {
    return {
      alerts: [],
      counts: { pending: 0, approved: 0, dismissed: 0 },
      isAuditRunning,
      lastAuditSummary,
      schemaReady: false,
      schemaMessage: schema.message,
    };
  }
  const safeStatus = ['pending', 'approved', 'dismissed', 'all'].includes(status) ? status : 'pending';
  const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 100, 1), 500);

  const whereClause = safeStatus === 'all' ? '' : 'WHERE ta.status = $1';
  const params = safeStatus === 'all' ? [safeLimit] : [safeStatus, safeLimit];
  const limitParam = safeStatus === 'all' ? '$1' : '$2';

  const { rows } = await pool.query(
    `SELECT ta.*, s.public_id, s.english_name, s.category
     FROM taxonomy_alerts ta
     JOIN species s ON s.id = ta.species_id
     ${whereClause}
     ORDER BY ta.created_at DESC
     LIMIT ${limitParam}`,
    params
  );

  const countsRes = await pool.query(
    `SELECT status, COUNT(*)::int AS count FROM taxonomy_alerts GROUP BY status`
  );
  const counts = { pending: 0, approved: 0, dismissed: 0 };
  for (const r of countsRes.rows) {
    counts[r.status] = r.count;
  }

  return {
    alerts: rows,
    counts,
    isAuditRunning,
    lastAuditSummary,
    schemaReady: true,
  };
}

async function approveTaxonomyAlert(alertId) {
  const schema = await checkTaxonomySchemaReady();
  if (!schema.ready) {
    const err = new Error(schema.message);
    err.statusCode = 503;
    throw err;
  }
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const alertRes = await client.query(
      `SELECT * FROM taxonomy_alerts WHERE id = $1 FOR UPDATE`,
      [alertId]
    );
    if (alertRes.rows.length === 0) {
      const err = new Error('Taxonomy alert not found');
      err.statusCode = 404;
      throw err;
    }

    const alert = alertRes.rows[0];
    if (alert.status !== 'pending') {
      const err = new Error(`Alert is already ${alert.status}`);
      err.statusCode = 400;
      throw err;
    }

    // Check if another species already uses the suggested scientific name
    const conflictRes = await client.query(
      `SELECT id, public_id FROM species WHERE LOWER(scientific_name) = LOWER($1) AND id <> $2`,
      [alert.suggested_name, alert.species_id]
    );
    if (conflictRes.rows.length > 0) {
      const conflict = conflictRes.rows[0];
      const err = new Error(
        `Cannot apply "${alert.suggested_name}": already exists in FFDB (species #${conflict.public_id || conflict.id})`
      );
      err.statusCode = 409;
      throw err;
    }

    await client.query(
      `UPDATE species
       SET scientific_name = $1, taxonomy_checked_at = NOW(), updated_at = NOW()
       WHERE id = $2`,
      [alert.suggested_name, alert.species_id]
    );

    const newGenus = normalizeText(alert.suggested_name).split(/\s+/)[0] || null;
    await client.query(
      `UPDATE taxonomy
       SET genus = COALESCE($1, genus),
           taxonomic_authority = COALESCE($2, taxonomic_authority),
           authority_year = COALESCE($3, authority_year)
       WHERE species_id = $4`,
      [newGenus, alert.suggested_authority, alert.suggested_year, alert.species_id]
    );

    const updatedAlert = await client.query(
      `UPDATE taxonomy_alerts
       SET status = 'approved', reviewed_at = NOW(), updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [alertId]
    );

    // Dismiss any other pending alerts for this species tied to the old name
    await client.query(
      `UPDATE taxonomy_alerts
       SET status = 'dismissed', reviewed_at = NOW(), updated_at = NOW()
       WHERE species_id = $1 AND id <> $2 AND status = 'pending'`,
      [alert.species_id, alertId]
    );

    await client.query('COMMIT');
    return updatedAlert.rows[0];
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function dismissTaxonomyAlert(alertId) {
  const schema = await checkTaxonomySchemaReady();
  if (!schema.ready) {
    const err = new Error(schema.message);
    err.statusCode = 503;
    throw err;
  }
  const res = await pool.query(
    `UPDATE taxonomy_alerts
     SET status = 'dismissed', reviewed_at = NOW(), updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [alertId]
  );
  if (res.rows.length === 0) {
    const err = new Error('Taxonomy alert not found');
    err.statusCode = 404;
    throw err;
  }
  return res.rows[0];
}

function startTaxonomyAuditScheduler() {
  if (schedulerStarted) return;
  if (process.env.TAXONOMY_AUDIT_ENABLED === 'false' || process.env.NODE_ENV === 'test') {
    return;
  }
  schedulerStarted = true;

  const runSafe = () => {
    runTaxonomyAuditBatch({ limit: DEFAULT_BATCH_SIZE }).catch((err) => {
      console.error('[TaxonomyAudit] Scheduled batch error:', err.message);
    });
  };

  const initialTimer = setTimeout(() => {
    runSafe();
    const interval = setInterval(runSafe, DAILY_INTERVAL_MS);
    if (interval.unref) interval.unref();
  }, STARTUP_DELAY_MS);
  if (initialTimer.unref) initialTimer.unref();
}

module.exports = {
  checkTaxonomySchemaReady,
  runTaxonomyAuditBatch,
  listTaxonomyAlerts,
  approveTaxonomyAlert,
  dismissTaxonomyAlert,
  startTaxonomyAuditScheduler,
};
