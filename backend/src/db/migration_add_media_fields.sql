-- ============================================================
-- FFDB Migration: Add video_url, audio_url, audio_credit to species table
-- ============================================================

ALTER TABLE species
ADD COLUMN IF NOT EXISTS video_url VARCHAR(500),
ADD COLUMN IF NOT EXISTS audio_url VARCHAR(500),
ADD COLUMN IF NOT EXISTS audio_credit VARCHAR(500);

SELECT 'Migration completed: video_url, audio_url, and audio_credit fields added to species table' AS status;
