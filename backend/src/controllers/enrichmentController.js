// ============================================================
// Enrichment Controller — admin endpoints to enrich species data
// Uses `enrichmentService` to fetch external data and persists
// useful fields into the local DB (description, habitat, taxonomy,
// images, coords).
// Protected by `adminAuth` route middleware.
// ============================================================

const { pool } = require('../config/db');
const { enrichByScientificName } = require('../services/enrichmentService');
const { normalizeImageUrl } = require('../utils/normalize');
const redisClient = require('../utils/redisClient');

async function getEnrichmentData(id) {
  if (!/^[0-9]+$/.test(id)) {
    const error = new Error('Invalid species id');
    error.statusCode = 400;
    throw error;
  }

  const speciesResult = await pool.query(
    'SELECT id, scientific_name FROM species WHERE id = $1',
    [id]
  );
  if (speciesResult.rows.length === 0) {
    const error = new Error(`Species ${id} not found`);
    error.statusCode = 404;
    throw error;
  }

  const name = speciesResult.rows[0].scientific_name;
  if (!name) {
    const error = new Error('Species missing scientific_name, cannot enrich');
    error.statusCode = 400;
    throw error;
  }

  return enrichByScientificName(name);
}

async function previewSpeciesEnrichment(req, res) {
  try {
    const enriched = await getEnrichmentData(req.params.id);
    res.json({
      success: true,
      data: {
        english_name: enriched.english_name || null,
        bengali_name: enriched.bengali_name || null,
        conservation_status: enriched.conservation_status || null,
        conservation_status_year: enriched.conservation_status_year || null,
        description: enriched.description || null,
        habitat: enriched.habitat || null,
        references: enriched.references || null,
        taxonomy: enriched.taxonomy || null,
        external_links: enriched.external_links || {},
        coords: Array.isArray(enriched.coords) ? enriched.coords.slice(0, 10) : [],
        images: Array.isArray(enriched.images) ? enriched.images.slice(0, 8) : [],
        audio_url: enriched.audio_url || null,
        audio_credit: enriched.audio_credit || null,
        video_url: enriched.video_url || null,
        sources: enriched.sources || [],
      },
    });
  } catch (err) {
    console.error('[Enrich] Preview failed:', err.message);
    res.status(err.statusCode || 500).json({
      success: false,
      message: err.statusCode ? err.message : 'Enrichment preview failed',
    });
  }
}

async function enrichSpeciesById(req, res, next) {
  let client;
  try {
    client = await pool.connect();
    const { id } = req.params;
    console.log(`[Enrich] Starting enrichment for species ${id}`);

    if (!/^[0-9]+$/.test(id)) {
      return res.status(400).json({ success: false, message: 'Invalid species id' });
    }

    const spRes = await client.query(
      'SELECT id, scientific_name, english_name, bengali_name, conservation_status, conservation_status_year, description, habitat, "references", location_coordinates FROM species WHERE id = $1',
      [id]
    );
    if (spRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: `Species ${id} not found` });
    }

    const species = spRes.rows[0];
    const name = species.scientific_name;
    console.log(`[Enrich] Species name: "${name}"`);

    if (!name) {
      return res.status(400).json({ success: false, message: 'Species missing scientific_name, cannot enrich' });
    }

    let enriched = { description: null, habitat: null, taxonomy: null, images: [], coords: [], sources: [] };
    try {
      enriched = await enrichByScientificName(name);
      console.log(`[Enrich] Got enrichment data:`, {
        hasDesc: !!enriched.description,
        hasHabitat: !!enriched.habitat,
        hasTaxonomy: !!enriched.taxonomy,
        imageCount: enriched.images.length,
        coordCount: enriched.coords.length,
      });
    } catch (fetchErr) {
      console.error(`[Enrich] Fetch failed but continuing gracefully:`, fetchErr.message);
    }

    await client.query('BEGIN');

    const updates = {};

    if (enriched.english_name && (!species.english_name || species.english_name.trim() === '')) {
      updates.english_name = enriched.english_name;
      await client.query('UPDATE species SET english_name = $1 WHERE id = $2', [enriched.english_name, id]);
    }

    if (enriched.bengali_name && (!species.bengali_name || species.bengali_name.trim() === '')) {
      updates.bengali_name = enriched.bengali_name;
      await client.query('UPDATE species SET bengali_name = $1 WHERE id = $2', [enriched.bengali_name, id]);
    }

    if (enriched.conservation_status && (!species.conservation_status || species.conservation_status.trim() === '')) {
      updates.conservation_status = enriched.conservation_status;
      await client.query('UPDATE species SET conservation_status = $1 WHERE id = $2', [enriched.conservation_status, id]);
    }

    if (enriched.conservation_status_year && !species.conservation_status_year) {
      updates.conservation_status_year = enriched.conservation_status_year;
      await client.query('UPDATE species SET conservation_status_year = $1 WHERE id = $2', [enriched.conservation_status_year, id]);
    }

    if (enriched.description && (!species.description || species.description.trim() === '')) {
      updates.description = enriched.description;
      await client.query('UPDATE species SET description = $1 WHERE id = $2', [enriched.description, id]);
      console.log('[Enrich] Added description');
    }

    if (enriched.habitat && (!species.habitat || species.habitat.trim() === '')) {
      updates.habitat = enriched.habitat;
      await client.query('UPDATE species SET habitat = $1 WHERE id = $2', [enriched.habitat, id]);
      console.log('[Enrich] Added habitat');
    }

    if (enriched.references && (!species.references || species.references.trim() === '')) {
      updates.references = true;
      await client.query('UPDATE species SET "references" = $1 WHERE id = $2', [enriched.references, id]);
      console.log('[Enrich] Added references');
    }

    if (enriched.audio_url && (!species.audio_url || species.audio_url.trim() === '')) {
      try {
        await client.query('SAVEPOINT sp_enrich_audio');
        await client.query(
          'UPDATE species SET audio_url = $1, audio_credit = COALESCE(NULLIF(audio_credit, \'\'), $2) WHERE id = $3',
          [enriched.audio_url, enriched.audio_credit || null, id]
        );
        await client.query('RELEASE SAVEPOINT sp_enrich_audio');
        updates.audio_url = enriched.audio_url;
        console.log('[Enrich] Added audio');
      } catch (audioErr) {
        await client.query('ROLLBACK TO SAVEPOINT sp_enrich_audio');
        console.warn('[Enrich] Audio update skipped (run migration_add_media_fields.sql if missing columns):', audioErr.message);
      }
    }

    if (enriched.video_url && (!species.video_url || species.video_url.trim() === '')) {
      try {
        await client.query('SAVEPOINT sp_enrich_video');
        await client.query('UPDATE species SET video_url = $1 WHERE id = $2', [enriched.video_url, id]);
        await client.query('RELEASE SAVEPOINT sp_enrich_video');
        updates.video_url = enriched.video_url;
        console.log('[Enrich] Added video');
      } catch (videoErr) {
        await client.query('ROLLBACK TO SAVEPOINT sp_enrich_video');
        console.warn('[Enrich] Video update skipped (run migration_add_media_fields.sql if missing columns):', videoErr.message);
      }
    }

    if (enriched.taxonomy && typeof enriched.taxonomy === 'object') {
      await client.query(
        `INSERT INTO taxonomy (species_id, kingdom, phylum, class, "order", family, genus, taxonomic_authority, authority_year)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (species_id) DO UPDATE SET
           kingdom             = COALESCE(NULLIF(taxonomy.kingdom, ''), EXCLUDED.kingdom),
           phylum              = COALESCE(NULLIF(taxonomy.phylum, ''), EXCLUDED.phylum),
           class               = COALESCE(NULLIF(taxonomy.class, ''), EXCLUDED.class),
           "order"             = COALESCE(NULLIF(taxonomy."order", ''), EXCLUDED."order"),
           family              = COALESCE(NULLIF(taxonomy.family, ''), EXCLUDED.family),
           genus               = COALESCE(NULLIF(taxonomy.genus, ''), EXCLUDED.genus),
           taxonomic_authority = COALESCE(NULLIF(taxonomy.taxonomic_authority, ''), EXCLUDED.taxonomic_authority),
           authority_year      = COALESCE(taxonomy.authority_year, EXCLUDED.authority_year)`,
        [
          id,
          enriched.taxonomy.kingdom || null,
          enriched.taxonomy.phylum || null,
          enriched.taxonomy.class || null,
          enriched.taxonomy.order || null,
          enriched.taxonomy.family || null,
          enriched.taxonomy.genus || null,
          enriched.taxonomy.taxonomic_authority || null,
          enriched.taxonomy.authority_year || null,
        ]
      );
      updates.taxonomy_added = true;
      console.log('[Enrich] Upserted taxonomy');
    }

    const existingCoords = Array.isArray(species.location_coordinates) ? species.location_coordinates : [];
    if ((!existingCoords || existingCoords.length === 0) && Array.isArray(enriched.coords) && enriched.coords.length > 0) {
      const limited = enriched.coords.slice(0, 10);
      await client.query('UPDATE species SET location_coordinates = $1 WHERE id = $2', [JSON.stringify(limited), id]);
      updates.coords_added = limited.length;
      console.log(`[Enrich] Added ${limited.length} coordinates`);
    }

    if (enriched.external_links && Object.keys(enriched.external_links).length > 0) {
      // Get existing to merge, preserving non-empty manually curated links
      const existingLinksRes = await client.query('SELECT external_links FROM species WHERE id = $1', [id]);
      const existingLinks = existingLinksRes.rows[0]?.external_links || {};
      const cleanExisting = Object.fromEntries(
        Object.entries(existingLinks).filter(([, val]) => typeof val === 'string' && val.trim() !== '')
      );
      const newLinks = { ...enriched.external_links, ...cleanExisting };
      await client.query('UPDATE species SET external_links = $1 WHERE id = $2', [JSON.stringify(newLinks), id]);
      updates.external_links_added = true;
      console.log('[Enrich] Added external links');
    }

    let imagesAdded = 0;
    if (Array.isArray(enriched.images) && enriched.images.length > 0) {
      const existingPrimaryRes = await client.query(
        'SELECT id FROM images WHERE species_id = $1 AND is_primary = TRUE LIMIT 1',
        [id]
      );
      let hasPrimary = existingPrimaryRes.rows.length > 0;
      const images = enriched.images.slice(0, 8);
      for (const img of images) {
        if (!img || !img.url) continue;
        
        // Normalize HTTP URLs to HTTPS for mobile compatibility
        const normalizedUrl = normalizeImageUrl(img.url);
        if (normalizedUrl !== img.url) {
          console.log(`[Enrich] Normalized image URL from HTTP to HTTPS`);
        }
        
        if (String(normalizedUrl).length > 500) {
          console.log(`[Enrich] Skipping image URL (too long): ${String(normalizedUrl).substring(0, 100)}...`);
          continue;
        }

        try {
          const exists = await client.query('SELECT id, sex FROM images WHERE species_id = $1 AND image_url = $2', [id, normalizedUrl]);
          if (exists.rows.length === 0) {
            const makePrimary = !hasPrimary;
            await client.query(
              'INSERT INTO images (species_id, image_url, image_credit, sex, is_primary) VALUES ($1, $2, $3, $4, $5)',
              [id, normalizedUrl, img.image_credit || img.source || null, img.sex || null, makePrimary]
            );
            if (makePrimary) hasPrimary = true;
            imagesAdded += 1;
          } else {
            if (img.image_credit) {
              await client.query(
                `UPDATE images
                 SET image_credit = $1
                 WHERE id = $2
                   AND (
                     image_credit IS NULL
                     OR image_credit = ''
                     OR image_credit ILIKE '%Wikipedia Community%'
                     OR image_credit ILIKE '%Wikimedia Foundation%'
                     OR image_credit ILIKE '%Unknown author%'
                   )`,
                [img.image_credit, exists.rows[0].id]
              );
            }
            if (img.sex && !exists.rows[0].sex) {
              await client.query('UPDATE images SET sex = $1 WHERE id = $2', [img.sex, exists.rows[0].id]);
            }
          }
        } catch (imgErr) {
          console.error('[Enrich] Failed to insert image:', imgErr.message);
        }
      }
      console.log(`[Enrich] Added ${imagesAdded} images`);
    }

    await client.query('COMMIT');
    console.log(`[Enrich] Committed transaction for species ${id}`);

    // Invalidate cached species entries if Redis is active
    try {
      const pidRes = await pool.query('SELECT public_id FROM species WHERE id = $1', [id]);
      const publicId = pidRes.rows[0]?.public_id;
      await redisClient.del(`species:${id}`);
      if (publicId) {
        await redisClient.del(`species:${publicId}`);
      }
    } catch (cacheErr) {
      console.warn('[Enrich] Cache invalidation skipped:', cacheErr.message);
    }

    res.json({
      success: true,
      message: 'Enrichment completed',
      data: {
        species_id: id,
        english_name_added: Boolean(updates.english_name),
        bengali_name_added: Boolean(updates.bengali_name),
        conservation_status_added: Boolean(updates.conservation_status),
        description_added: Boolean(updates.description),
        habitat_added: Boolean(updates.habitat),
        taxonomy_added: Boolean(updates.taxonomy_added),
        references_added: Boolean(updates.references),
        audio_added: Boolean(updates.audio_url),
        video_added: Boolean(updates.video_url),
        audio_url: updates.audio_url || enriched.audio_url || null,
        audio_credit: enriched.audio_credit || null,
        video_url: updates.video_url || enriched.video_url || null,
        coords_added: updates.coords_added || 0,
        images_added: imagesAdded,
        sources: enriched.sources || [],
      },
    });
  } catch (err) {
    console.error('[Enrich] CAUGHT ERROR:', err.message);
    console.error('[Enrich] Stack:', err.stack);
    if (client) {
      await client.query('ROLLBACK').catch(() => {});
    }
    res.status(500).json({
      success: false,
      message: 'Enrichment failed',
      // Only expose error details in development to prevent information leakage
      ...(process.env.NODE_ENV !== 'production' && {
        error: err.message,
        details: err.stack,
      }),
    });
  } finally {
    if (client) {
      client.release();
    }
  }
}

module.exports = { enrichSpeciesById, previewSpeciesEnrichment };
