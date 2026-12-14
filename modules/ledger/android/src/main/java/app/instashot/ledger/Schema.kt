package app.instashot.ledger

/** Schema per specs/001-android-sms-ledger/data-model.md. Index = target user_version - 1. */
internal object Schema {
  val MIGRATIONS: List<List<String>> = listOf(
    listOf(
      """
      CREATE TABLE account (
        id TEXT PRIMARY KEY,
        bank_id TEXT NOT NULL,
        alias TEXT,
        tracked INTEGER NOT NULL CHECK (tracked IN (0, 1)),
        created_at INTEGER NOT NULL
      )
      """,
      """
      CREATE TABLE account_identifier (
        id TEXT PRIMARY KEY,
        account_id TEXT NOT NULL REFERENCES account(id) ON DELETE CASCADE,
        kind TEXT NOT NULL CHECK (kind IN ('account_last4')),
        value TEXT NOT NULL CHECK (length(value) = 4 AND value GLOB '[0-9][0-9][0-9][0-9]'),
        UNIQUE (kind, value, account_id)
      )
      """,
      """
      CREATE TABLE fingerprint (
        bank_id TEXT NOT NULL,
        account_id TEXT NOT NULL REFERENCES account(id) ON DELETE CASCADE,
        sender_id TEXT NOT NULL,
        template_id TEXT NOT NULL,
        confirmed_at INTEGER NOT NULL,
        PRIMARY KEY (bank_id, account_id)
      )
      """,
      """
      CREATE TABLE ingest_item (
        id TEXT PRIMARY KEY,
        delivery_key TEXT NOT NULL UNIQUE,
        source TEXT NOT NULL,
        sender TEXT NOT NULL,
        raw_body TEXT,
        received_at INTEGER NOT NULL,
        state TEXT NOT NULL CHECK (state IN ('committed', 'ignored', 'review')),
        parser_bundle_hash TEXT NOT NULL,
        rule_pack_version TEXT
      )
      """,
      """
      CREATE TABLE txn (
        id TEXT PRIMARY KEY,
        bank_id TEXT NOT NULL,
        account_id TEXT REFERENCES account(id),
        amount_piasters INTEGER CHECK (amount_piasters IS NULL OR amount_piasters > 0),
        currency TEXT NOT NULL DEFAULT 'EGP',
        occurred_at INTEGER NOT NULL,
        reference TEXT,
        status TEXT NOT NULL CHECK (status IN ('confirmed', 'review', 'unassigned')),
        trust TEXT NOT NULL CHECK (trust IN ('bank_sms', 'user_verified')),
        signals TEXT NOT NULL DEFAULT '[]',
        counterparty_name TEXT,
        account_last4 TEXT,
        created_at INTEGER NOT NULL,
        edited_at INTEGER,
        CHECK (status <> 'confirmed' OR amount_piasters IS NOT NULL)
      )
      """,
      "CREATE UNIQUE INDEX txn_bank_reference ON txn (bank_id, reference) WHERE reference IS NOT NULL",
      "CREATE INDEX txn_status_time ON txn (status, occurred_at)",
      """
      CREATE TABLE sms_evidence (
        id TEXT PRIMARY KEY,
        ingest_item_id TEXT NOT NULL UNIQUE REFERENCES ingest_item(id),
        txn_id TEXT NOT NULL REFERENCES txn(id),
        message_type TEXT NOT NULL,
        template_id TEXT,
        parsed_fields_json TEXT NOT NULL
      )
      """,
      """
      CREATE TABLE ignored_counter (
        kind TEXT PRIMARY KEY,
        count INTEGER NOT NULL
      )
      """,
    ),
    // v2 (spec 003): pause monitoring per account. Additive only; existing rows keep monitoring on.
    listOf("ALTER TABLE account ADD COLUMN paused INTEGER NOT NULL DEFAULT 0"),
    // v3 (spec 004): typed identifiers (account or card suffix, bank-specific lengths), display
    // preferences and the destination kind on transactions. The identifier table is rebuilt to
    // relax its v1 CHECK; every row, id and value is copied. Runs in one transaction (see migrate()).
    listOf(
      """
      CREATE TABLE account_identifier_v3 (
        id TEXT PRIMARY KEY,
        account_id TEXT NOT NULL REFERENCES account(id) ON DELETE CASCADE,
        kind TEXT NOT NULL CHECK (kind IN ('account_suffix', 'card_suffix')),
        value TEXT NOT NULL CHECK (length(value) BETWEEN 2 AND 16 AND value NOT GLOB '*[^0-9]*'),
        UNIQUE (kind, value, account_id)
      )
      """,
      "INSERT INTO account_identifier_v3 (id, account_id, kind, value) SELECT id, account_id, 'account_suffix', value FROM account_identifier",
      "DROP TABLE account_identifier",
      "ALTER TABLE account_identifier_v3 RENAME TO account_identifier",
      "ALTER TABLE account ADD COLUMN color TEXT",
      "ALTER TABLE account ADD COLUMN icon TEXT",
      "ALTER TABLE txn RENAME COLUMN account_last4 TO destination_id",
      "ALTER TABLE txn ADD COLUMN destination_kind TEXT",
      "UPDATE txn SET destination_kind = 'account_suffix' WHERE destination_id IS NOT NULL",
      // One owner per bank + kind + value, enforced by storage (rows from older versions are kept as
      // they are; matching sends any remaining ambiguity to review).
      """
      CREATE TRIGGER account_identifier_one_owner_insert BEFORE INSERT ON account_identifier
      WHEN EXISTS (SELECT 1 FROM account_identifier i JOIN account a ON a.id = i.account_id
                   JOIN account n ON n.id = NEW.account_id
                   WHERE a.bank_id = n.bank_id AND i.kind = NEW.kind AND i.value = NEW.value AND i.account_id <> NEW.account_id)
      BEGIN SELECT RAISE(ABORT, 'duplicate_identifier'); END
      """,
      """
      CREATE TRIGGER account_identifier_one_owner_update BEFORE UPDATE OF account_id, kind, value ON account_identifier
      WHEN EXISTS (SELECT 1 FROM account_identifier i JOIN account a ON a.id = i.account_id
                   JOIN account n ON n.id = NEW.account_id
                   WHERE a.bank_id = n.bank_id AND i.kind = NEW.kind AND i.value = NEW.value
                     AND i.account_id <> NEW.account_id AND i.id <> OLD.id)
      BEGIN SELECT RAISE(ABORT, 'duplicate_identifier'); END
      """,
    ),
  )

  val VERSION: Int get() = MIGRATIONS.size
}
