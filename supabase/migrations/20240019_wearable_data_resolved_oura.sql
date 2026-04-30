-- Migration: Update wearable_data_resolved view to include Oura Ring as a fourth source.
--
-- Priority order per metric (rationale in comments):
--
--   Resting HR:        apple_health → oura → garmin → whoop
--   HRV:               oura → whoop → garmin → apple_health
--   SpO2:              apple_health → oura → garmin → whoop
--   Steps:             apple_health → garmin → oura → whoop
--   Sleep hours:       oura → whoop → garmin → apple_health
--   Flights climbed:   apple_health → garmin  (Oura doesn't provide this)
--   Respiratory rate:  oura → whoop → garmin → apple_health
--   Skin temp:         oura → whoop → garmin → apple_health
--
-- Run this in the Supabase SQL editor.
-- The view is CREATE OR REPLACE — safe to run multiple times.

CREATE OR REPLACE VIEW public.wearable_data_resolved AS
WITH ranked AS (
  SELECT
    w.*,
    -- Resting HR: apple_health → oura → garmin → whoop
    ROW_NUMBER() OVER (
      PARTITION BY w.user_id, w.date
      ORDER BY
        CASE w.source
          WHEN 'apple_health' THEN 1
          WHEN 'oura'         THEN 2
          WHEN 'garmin'       THEN 3
          WHEN 'whoop'        THEN 4
          ELSE 5
        END
    ) AS rn_resting_hr,
    -- HRV: oura → whoop → garmin → apple_health
    ROW_NUMBER() OVER (
      PARTITION BY w.user_id, w.date
      ORDER BY
        CASE w.source
          WHEN 'oura'         THEN 1
          WHEN 'whoop'        THEN 2
          WHEN 'garmin'       THEN 3
          WHEN 'apple_health' THEN 4
          ELSE 5
        END
    ) AS rn_hrv,
    -- SpO2: apple_health → oura → garmin → whoop
    ROW_NUMBER() OVER (
      PARTITION BY w.user_id, w.date
      ORDER BY
        CASE w.source
          WHEN 'apple_health' THEN 1
          WHEN 'oura'         THEN 2
          WHEN 'garmin'       THEN 3
          WHEN 'whoop'        THEN 4
          ELSE 5
        END
    ) AS rn_spo2,
    -- Steps: apple_health → garmin → oura → whoop
    ROW_NUMBER() OVER (
      PARTITION BY w.user_id, w.date
      ORDER BY
        CASE w.source
          WHEN 'apple_health' THEN 1
          WHEN 'garmin'       THEN 2
          WHEN 'oura'         THEN 3
          WHEN 'whoop'        THEN 4
          ELSE 5
        END
    ) AS rn_steps,
    -- Sleep: oura → whoop → garmin → apple_health
    ROW_NUMBER() OVER (
      PARTITION BY w.user_id, w.date
      ORDER BY
        CASE w.source
          WHEN 'oura'         THEN 1
          WHEN 'whoop'        THEN 2
          WHEN 'garmin'       THEN 3
          WHEN 'apple_health' THEN 4
          ELSE 5
        END
    ) AS rn_sleep,
    -- Flights: apple_health → garmin (Oura doesn't provide flights)
    ROW_NUMBER() OVER (
      PARTITION BY w.user_id, w.date
      ORDER BY
        CASE w.source
          WHEN 'apple_health' THEN 1
          WHEN 'garmin'       THEN 2
          ELSE 5
        END
    ) AS rn_flights,
    -- Respiratory rate: oura → whoop → garmin → apple_health
    ROW_NUMBER() OVER (
      PARTITION BY w.user_id, w.date
      ORDER BY
        CASE w.source
          WHEN 'oura'         THEN 1
          WHEN 'whoop'        THEN 2
          WHEN 'garmin'       THEN 3
          WHEN 'apple_health' THEN 4
          ELSE 5
        END
    ) AS rn_resp,
    -- Skin temp: oura → whoop → garmin → apple_health
    ROW_NUMBER() OVER (
      PARTITION BY w.user_id, w.date
      ORDER BY
        CASE w.source
          WHEN 'oura'         THEN 1
          WHEN 'whoop'        THEN 2
          WHEN 'garmin'       THEN 3
          WHEN 'apple_health' THEN 4
          ELSE 5
        END
    ) AS rn_skin
  FROM public.wearable_data w
  WHERE w.resting_heart_rate IS NOT NULL
     OR w.hrv_ms              IS NOT NULL
     OR w.oxygen_saturation   IS NOT NULL
     OR w.step_count          IS NOT NULL
     OR w.sleep_hours         IS NOT NULL
     OR w.flights_climbed     IS NOT NULL
     OR w.respiratory_rate    IS NOT NULL
     OR w.skin_temp_celsius   IS NOT NULL
     OR w.recovery_score      IS NOT NULL
     OR w.strain_score        IS NOT NULL
)
SELECT
  -- Stable virtual id: hash of user_id + date (no single source row is canonical)
  md5(r.user_id::text || r.date::text)::uuid              AS id,
  r.user_id,
  r.date,
  -- Each metric independently picks its highest-priority non-null source
  (SELECT w2.resting_heart_rate
   FROM ranked w2
   WHERE w2.user_id = r.user_id AND w2.date = r.date
     AND w2.resting_heart_rate IS NOT NULL
   ORDER BY w2.rn_resting_hr LIMIT 1)                     AS resting_heart_rate,
  (SELECT w2.hrv_ms
   FROM ranked w2
   WHERE w2.user_id = r.user_id AND w2.date = r.date
     AND w2.hrv_ms IS NOT NULL
   ORDER BY w2.rn_hrv LIMIT 1)                            AS hrv_ms,
  (SELECT w2.oxygen_saturation
   FROM ranked w2
   WHERE w2.user_id = r.user_id AND w2.date = r.date
     AND w2.oxygen_saturation IS NOT NULL
   ORDER BY w2.rn_spo2 LIMIT 1)                           AS oxygen_saturation,
  (SELECT w2.step_count
   FROM ranked w2
   WHERE w2.user_id = r.user_id AND w2.date = r.date
     AND w2.step_count IS NOT NULL
   ORDER BY w2.rn_steps LIMIT 1)                          AS step_count,
  (SELECT w2.sleep_hours
   FROM ranked w2
   WHERE w2.user_id = r.user_id AND w2.date = r.date
     AND w2.sleep_hours IS NOT NULL
   ORDER BY w2.rn_sleep LIMIT 1)                          AS sleep_hours,
  (SELECT w2.flights_climbed
   FROM ranked w2
   WHERE w2.user_id = r.user_id AND w2.date = r.date
     AND w2.flights_climbed IS NOT NULL
   ORDER BY w2.rn_flights LIMIT 1)                        AS flights_climbed,
  (SELECT w2.respiratory_rate
   FROM ranked w2
   WHERE w2.user_id = r.user_id AND w2.date = r.date
     AND w2.respiratory_rate IS NOT NULL
   ORDER BY w2.rn_resp LIMIT 1)                           AS respiratory_rate,
  (SELECT w2.skin_temp_celsius
   FROM ranked w2
   WHERE w2.user_id = r.user_id AND w2.date = r.date
     AND w2.skin_temp_celsius IS NOT NULL
   ORDER BY w2.rn_skin LIMIT 1)                           AS skin_temp_celsius,
  -- Whoop-only: these are always from the whoop source
  (SELECT w2.recovery_score
   FROM public.wearable_data w2
   WHERE w2.user_id = r.user_id AND w2.date = r.date
     AND w2.source = 'whoop' AND w2.recovery_score IS NOT NULL
   LIMIT 1)                                               AS recovery_score,
  (SELECT w2.strain_score
   FROM public.wearable_data w2
   WHERE w2.user_id = r.user_id AND w2.date = r.date
     AND w2.source = 'whoop' AND w2.strain_score IS NOT NULL
   LIMIT 1)                                               AS strain_score,
  (SELECT w2.sleep_performance_pct
   FROM public.wearable_data w2
   WHERE w2.user_id = r.user_id AND w2.date = r.date
     AND w2.source = 'whoop' AND w2.sleep_performance_pct IS NOT NULL
   LIMIT 1)                                               AS sleep_performance_pct,
  -- List all sources that contributed data for this (user, date)
  (SELECT array_agg(DISTINCT w2.source ORDER BY w2.source)
   FROM public.wearable_data w2
   WHERE w2.user_id = r.user_id AND w2.date = r.date)     AS contributing_sources,
  now()                                                    AS created_at
FROM ranked r
GROUP BY r.user_id, r.date;
