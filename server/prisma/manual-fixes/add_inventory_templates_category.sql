-- Asset taxonomy: categorise inventory templates (asset types).
-- Additive + idempotent. Existing rows default to 'other'.
-- Categories: vehicle | tool | device | ppe | access | other
ALTER TABLE inventory_templates
  ADD COLUMN IF NOT EXISTS category text DEFAULT 'other';
