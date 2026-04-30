-- Migration: index on reports.provider_user_id for fast provider queries.
-- The column and INSERT policy were added in 20240017_provider_report_insert.sql.

CREATE INDEX IF NOT EXISTS idx_reports_provider
  ON public.reports (provider_user_id);
