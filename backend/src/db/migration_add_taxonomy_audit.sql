-- ============================================================
-- FFDB Migration: Add taxonomy audit tracking & alerts table
-- ============================================================

ALTER TABLE species
ADD COLUMN IF NOT EXISTS taxonomy_checked_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_species_taxonomy_checked_at
ON species (taxonomy_checked_at ASC NULLS FIRST);

CREATE TABLE IF NOT EXISTS taxonomy_alerts (
    id                  SERIAL PRIMARY KEY,
    species_id          INTEGER NOT NULL REFERENCES species(id) ON DELETE CASCADE,
    current_name        VARCHAR(255) NOT NULL,
    suggested_name      VARCHAR(255) NOT NULL,
    suggested_authority VARCHAR(255),
    suggested_year      INTEGER,
    source              VARCHAR(50) NOT NULL DEFAULT 'gbif',
    external_key        VARCHAR(100),
    match_confidence    INTEGER,
    status              VARCHAR(20) NOT NULL DEFAULT 'pending'
                        CHECK (status IN ('pending', 'approved', 'dismissed')),
    reviewed_at         TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_taxonomy_alert_species_suggested UNIQUE (species_id, suggested_name)
);

CREATE INDEX IF NOT EXISTS idx_taxonomy_alerts_status ON taxonomy_alerts (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_taxonomy_alerts_species_id ON taxonomy_alerts (species_id);

-- Grant privileges to application DB user (replace if your DB user differs)
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE taxonomy_alerts TO "creativ5_ffdb_userr";
GRANT USAGE, SELECT, UPDATE ON SEQUENCE taxonomy_alerts_id_seq TO "creativ5_ffdb_userr";

SELECT 'Migration completed: taxonomy_checked_at and taxonomy_alerts added' AS status;
