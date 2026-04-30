-- Backfill pro_responses for demo user (Maggie).
--
-- The pro_responses table was never populated because the save path used
-- the wrong column name (`value` instead of `response_value`) and omitted
-- required NOT NULL columns (condition, category, responded_at, created_at).
-- That bug is fixed in actions.ts. This migration backfills the 17 existing
-- check-ins so the Health Status card shows a real score immediately.
--
-- Three items per check-in:
--   cad_A1 — physical_limitation  (SAQ walk-one-block item)
--   cad_B1 — angina_frequency     (SAQ chest-pain frequency item)
--   cad_C1 — quality_of_life      (SAQ bothered-by-heart-disease item)
--
-- Maggie's clinical arc (matches existing mood/energy/stress backfill):
--   STABLE:  created_at::date <= 2026-04-14
--   DRIFT:   created_at::date 2026-04-15 to 2026-04-21
--   CONCERN: created_at::date 2026-04-22 to 2026-04-26
--   ACUTE:   created_at::date >= 2026-04-27

INSERT INTO pro_responses (
  user_id,
  check_in_id,
  condition,
  item_id,
  category,
  subscale,
  response_value,
  response_label,
  responded_at,
  created_at
)
SELECT
  '0b7dea69-0b77-42fd-bd18-25bb2b3875ff'::uuid            AS user_id,
  ci.id                                                    AS check_in_id,
  'CAD'                                                    AS condition,
  item_def.item_id,
  'pro_core'                                               AS category,
  item_def.subscale,
  CASE
    WHEN ci.created_at::date <= '2026-04-14'                           THEN item_def.stable_value
    WHEN ci.created_at::date BETWEEN '2026-04-15' AND '2026-04-21'    THEN item_def.drift_value
    WHEN ci.created_at::date BETWEEN '2026-04-22' AND '2026-04-26'    THEN item_def.concern_value
    ELSE                                                                    item_def.acute_value
  END                                                      AS response_value,
  CASE
    WHEN ci.created_at::date <= '2026-04-14'                           THEN item_def.stable_label
    WHEN ci.created_at::date BETWEEN '2026-04-15' AND '2026-04-21'    THEN item_def.drift_label
    WHEN ci.created_at::date BETWEEN '2026-04-22' AND '2026-04-26'    THEN item_def.concern_label
    ELSE                                                                    item_def.acute_label
  END                                                      AS response_label,
  ci.created_at                                            AS responded_at,
  ci.created_at                                            AS created_at
FROM check_ins ci
CROSS JOIN (VALUES
  -- (item_id, subscale, stable_val, stable_lbl, drift_val, drift_lbl, concern_val, concern_lbl, acute_val, acute_lbl)
  (
    'cad_A1', 'physical_limitation',
    100, 'Not limited at all',
     75, 'A little limited',
     50, 'Moderately limited',
     25, 'Quite a bit limited'
  ),
  (
    'cad_B1', 'angina_frequency',
    100, 'None',
     80, 'Less than once a week',
     40, '1-2 times per week',
     20, '1-3 times per day'
  ),
  (
    'cad_C1', 'quality_of_life',
    100, 'Not at all',
     75, 'A little',
     50, 'Moderately',
     25, 'Quite a bit'
  )
) AS item_def(
  item_id, subscale,
  stable_value,  stable_label,
  drift_value,   drift_label,
  concern_value, concern_label,
  acute_value,   acute_label
)
WHERE ci.user_id = '0b7dea69-0b77-42fd-bd18-25bb2b3875ff'
ON CONFLICT DO NOTHING;


-- ── Part 3: Insert a pro_scores row computed from the backfill ────────────────
--
-- The TypeScript scoring engine (lib/pro/scoring.ts) uses "most recent
-- response per item_id" within each time window. With the backfill above:
--
--   14-day window (Apr 16–29): most recent per item = Apr 29 ACUTE phase
--     cad_A1 = 25, cad_B1 = 20, cad_C1 = 25
--     composite_14d   = (25 + 20 + 25) / 3 = 23.3
--     subscales       = { physical_limitation: 25, angina_frequency: 20, quality_of_life: 25 }
--
--   30-day window (Mar 31–Apr 29): same most-recent = ACUTE phase
--     baseline_30d    = 23.3
--
--   Trend (last 7 vs prior 7):
--     Last 7 (Apr 23–29) → ACUTE  → composite ≈ 23.3
--     Prior 7 (Apr 16–22) → CONCERN → composite ≈ 46.7
--     Delta = 23.3 - 46.7 = -23.4  →  worsening
--
-- items_answered = 3 (cad_A1, cad_B1, cad_C1 all answered in 14-day window)
-- items_total    = 9 (all CAD pro_core items in the bank)
--
-- Delete any stale zero-row score first so the card doesn't show "0 of 9."

DELETE FROM pro_scores
WHERE user_id = '0b7dea69-0b77-42fd-bd18-25bb2b3875ff';

INSERT INTO pro_scores (
  user_id,
  condition,
  computed_at,
  window_start,
  window_end,
  composite_score,
  subscale_scores,
  baseline_subscale_scores_30d,
  items_answered,
  items_total,
  baseline_30d,
  trend_direction
)
VALUES (
  '0b7dea69-0b77-42fd-bd18-25bb2b3875ff',
  'CAD',
  '2026-04-30T00:00:00.000Z',
  '2026-04-16',
  '2026-04-30',
  23.3,
  '{"physical_limitation": 25, "angina_frequency": 20, "quality_of_life": 25}'::jsonb,
  '{"physical_limitation": 25, "angina_frequency": 20, "quality_of_life": 25}'::jsonb,
  3,
  9,
  23.3,
  'worsening'
);


-- ── Verification queries ──────────────────────────────────────────────────────

SELECT
  COUNT(*)                     AS responses_total,
  COUNT(DISTINCT item_id)      AS unique_items,
  COUNT(DISTINCT check_in_id)  AS check_ins_with_responses
FROM pro_responses
WHERE user_id = '0b7dea69-0b77-42fd-bd18-25bb2b3875ff';

SELECT
  composite_score,
  subscale_scores,
  items_answered,
  items_total,
  baseline_30d,
  trend_direction,
  window_start,
  window_end
FROM pro_scores
WHERE user_id = '0b7dea69-0b77-42fd-bd18-25bb2b3875ff'
ORDER BY computed_at DESC
LIMIT 3;
