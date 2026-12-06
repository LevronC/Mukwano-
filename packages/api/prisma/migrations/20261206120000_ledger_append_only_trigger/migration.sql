-- Enforce the append-only ledger in the database: any UPDATE or DELETE on
-- ledger_entries raises an exception. Idempotent, so it is safe on databases
-- where an earlier deploy-time script already installed the same objects.

CREATE OR REPLACE FUNCTION prevent_ledger_entries_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'ledger_entries is append-only';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_prevent_ledger_entries_update ON ledger_entries;
CREATE TRIGGER trg_prevent_ledger_entries_update
  BEFORE UPDATE ON ledger_entries
  FOR EACH ROW EXECUTE FUNCTION prevent_ledger_entries_mutation();

DROP TRIGGER IF EXISTS trg_prevent_ledger_entries_delete ON ledger_entries;
CREATE TRIGGER trg_prevent_ledger_entries_delete
  BEFORE DELETE ON ledger_entries
  FOR EACH ROW EXECUTE FUNCTION prevent_ledger_entries_mutation();
