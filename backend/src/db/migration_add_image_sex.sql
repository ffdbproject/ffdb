-- ============================================================
-- FFDB Migration: Add `sex` field to images table
-- Optional specimen sex per image: 'male', 'female', 'both', or NULL
-- ============================================================

ALTER TABLE images
ADD COLUMN IF NOT EXISTS sex VARCHAR(20);

SELECT 'Migration completed: sex field added to images table' AS status;
