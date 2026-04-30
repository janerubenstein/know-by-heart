-- Add mood column to check_ins.
-- Previously the check-in form's mood slider was silently dropped because
-- no destination column existed. This column stores the integer value (1–10)
-- submitted from the Vitals step slider.
--
-- Intentionally named `mood` (not `mood_level`) to match the VitalDataPoint
-- shape used by TrendsCharts and the custom analysis tool.

ALTER TABLE check_ins
  ADD COLUMN IF NOT EXISTS mood INTEGER
  CHECK (mood IS NULL OR (mood BETWEEN 1 AND 10));

-- ── Backfill demo user (user_id: 0b7dea69-0b77-42fd-bd18-25bb2b3875ff) ────────
-- Simulates Maggie's emotional arc across the 17 existing check-ins.

UPDATE check_ins SET mood = 7
  WHERE user_id = '0b7dea69-0b77-42fd-bd18-25bb2b3875ff'
    AND created_at::date <= '2026-04-14';

UPDATE check_ins SET mood = 6
  WHERE user_id = '0b7dea69-0b77-42fd-bd18-25bb2b3875ff'
    AND created_at::date BETWEEN '2026-04-15' AND '2026-04-21';

UPDATE check_ins SET mood = 4
  WHERE user_id = '0b7dea69-0b77-42fd-bd18-25bb2b3875ff'
    AND created_at::date BETWEEN '2026-04-22' AND '2026-04-26';

UPDATE check_ins SET mood = 3
  WHERE user_id = '0b7dea69-0b77-42fd-bd18-25bb2b3875ff'
    AND created_at::date >= '2026-04-27';
