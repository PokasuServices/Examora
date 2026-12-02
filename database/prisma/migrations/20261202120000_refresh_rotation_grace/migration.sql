-- A rotated refresh token remembers its successor, so a refresh that lost a race
-- can still succeed for a few seconds while the successor is live (ADR-0039).
ALTER TABLE "refresh_tokens" ADD COLUMN "replaced_by_id" UUID;
