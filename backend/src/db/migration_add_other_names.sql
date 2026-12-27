-- ============================================================
-- FFDB Migration: Add other_names field to species table
-- Stores comma-separated alternate English/Bengali names.
-- ============================================================

ALTER TABLE species
ADD COLUMN IF NOT EXISTS other_names TEXT;

CREATE INDEX IF NOT EXISTS idx_species_other_names ON species (other_names);

SELECT 'Migration completed: other_names field added to species table' AS status;
