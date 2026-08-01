-- Dedupe WhiteFleet catalogue rows in document_library (global = true, company_id IS NULL)
-- when multiple rows share the same normalized title (trim, collapse spaces, lower case).
-- Keeps the smallest id per name group; re-points forks, role refs, user submissions; then deletes duplicates.
--
-- Run in Supabase SQL Editor (or psql) after a backup. Review the preview SELECTs first.
-- Safe to run once; re-running finds no rows in tmp_mapping if already clean.

BEGIN;

CREATE TEMP TABLE tmp_doc_global_dedupe_mapping (
  from_id BIGINT NOT NULL PRIMARY KEY,
  to_id   BIGINT NOT NULL
);

INSERT INTO tmp_doc_global_dedupe_mapping (from_id, to_id)
WITH grouped AS (
  SELECT
    id,
    lower(trim(regexp_replace(coalesce(name, ''), '\s+', ' ', 'g'))) AS norm_name
  FROM document_library
  WHERE global IS TRUE
    AND company_id IS NULL
),
keepers AS (
  SELECT norm_name, min(id) AS keeper_id
  FROM grouped
  GROUP BY norm_name
  HAVING count(*) > 1
    AND norm_name <> ''
)
SELECT g.id AS from_id, k.keeper_id AS to_id
FROM grouped g
INNER JOIN keepers k ON g.norm_name = k.norm_name
WHERE g.id <> k.keeper_id;

-- Preview (optional: run SELECT * FROM tmp_doc_global_dedupe_mapping; before DELETE step)

-- 1) Company forks: point to canonical global id
UPDATE document_library dl
SET source_global_document_id = m.to_id
FROM tmp_doc_global_dedupe_mapping m
WHERE dl.source_global_document_id = m.from_id;

-- 2) Role requirements
UPDATE roles_details rd
SET ref_id = m.to_id
FROM tmp_doc_global_dedupe_mapping m
WHERE rd.ref_table = 'document_library'
  AND rd.ref_id = m.from_id;

-- 2b) Same role may have ended up with two rows for the same document after merge
DELETE FROM roles_details rd
WHERE rd.id IN (
  SELECT id
  FROM (
    SELECT
      id,
      row_number() OVER (
        PARTITION BY role_id, ref_table, ref_id
        ORDER BY id
      ) AS rn
    FROM roles_details
    WHERE ref_table = 'document_library'
      AND ref_id IS NOT NULL
  ) d
  WHERE d.rn > 1
);

-- 3) User submissions
UPDATE user_documents ud
SET document_library_id = m.to_id
FROM tmp_doc_global_dedupe_mapping m
WHERE ud.document_library_id = m.from_id;

-- 3b) Keep one row per (user_id, document_library_id); prefer higher id
DELETE FROM user_documents ud1
USING user_documents ud2
WHERE ud1.user_id IS NOT DISTINCT FROM ud2.user_id
  AND ud1.document_library_id = ud2.document_library_id
  AND ud1.document_library_id IS NOT NULL
  AND ud1.id < ud2.id;

-- 4) Remove duplicate catalogue rows
DELETE FROM document_library dl
USING tmp_doc_global_dedupe_mapping m
WHERE dl.id = m.from_id;

COMMIT;
