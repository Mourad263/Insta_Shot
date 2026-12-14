package app.instashot.ledger

import android.content.ContentValues
import android.content.Context
import android.database.Cursor
import android.os.UserManager
import app.instashot.securekeys.SecureKeys
import java.io.File
import java.time.Instant
import java.time.ZoneId
import java.util.UUID
import net.zetetic.database.sqlcipher.SQLiteDatabase
import net.zetetic.database.sqlcipher.SQLiteNotADatabaseException
import org.json.JSONArray

/**
 * The only owner of the SQLCipher database (master document, "Shared parser runtime": JavaScript never
 * runs SQL in the background). Every write that changes totals happens inside one BEGIN IMMEDIATE
 * transaction guarded by unique keys, so retries, duplicate deliveries and concurrent workers end in
 * one record (constitution IV).
 */
class Ledger private constructor(
  private val db: SQLiteDatabase,
  /**
   * The key material SQLCipher holds by reference (SQLiteDatabaseConfiguration.password) and uses to
   * key every new pooled connection (WAL opens more than one). It must stay intact until the pool is
   * closed; it is zeroed in [close] once the database reports it is no longer open.
   */
  private val retainedKeyMaterial: ByteArray,
) {

  companion object {
    const val DATABASE_NAME = "ledger.db"
    private val CAIRO: ZoneId = ZoneId.of("Africa/Cairo")
    private const val LATEST_LIMIT = 20
    private const val REVIEW_LIMIT = 50
    private const val MAX_NICKNAME = 40
    const val ACCOUNT_SUFFIX = "account_suffix"
    const val CARD_SUFFIX = "card_suffix"
    /** Built-in display palette and icon names (spec 004); validated so only known values are stored. */
    val ACCOUNT_COLORS = setOf("green", "blue", "purple", "orange", "red", "gray")
    val ACCOUNT_ICONS = setOf("store", "branch", "online", "personal")

    @Volatile private var shared: Ledger? = null
    private var libraryLoaded = false

    /** Process-wide ledger. Throws [LedgerUnavailableException] before first unlock or without its key. */
    fun get(context: Context): Ledger {
      shared?.let { return it }
      synchronized(this) {
        shared?.let { return it }
        val app = context.applicationContext
        val userManager = app.getSystemService(UserManager::class.java)
        if (userManager != null && !userManager.isUserUnlocked) throw LedgerUnavailableException("user_locked")
        val file = app.getDatabasePath(DATABASE_NAME)
        val key = try {
          SecureKeys.databaseKey(app, databaseExists = file.exists())
        } catch (e: Exception) {
          throw LedgerUnavailableException("key_unavailable")
        }
        try {
          return openFile(file, key).also { shared = it }
        } finally {
          key.fill(0) // openFile keeps its own copy for SQLCipher
        }
      }
    }

    /** Open (or create) a ledger file with a raw 32-byte key. Used by [get] and by tests. */
    fun openFile(file: File, rawKey: ByteArray): Ledger {
      synchronized(this) {
        if (!libraryLoaded) {
          System.loadLibrary("sqlcipher")
          libraryLoaded = true
        }
      }
      file.parentFile?.mkdirs()
      // SQLCipher keeps the array it is given and re-keys each new pooled connection with it, so it
      // gets a dedicated copy that lives as long as the connection pool. The temporary buffer is
      // cleared at once. Error codes never include key material or database content.
      val keyMaterial = rawKeyMaterial(rawKey)
      val retained = keyMaterial.copyOf()
      keyMaterial.fill(0)
      val db = try {
        SQLiteDatabase.openOrCreateDatabase(file, retained, null, null, null)
      } catch (e: Exception) {
        retained.fill(0)
        throw LedgerUnavailableException(openFailureCode(e))
      }
      try {
        // Fails with "file is not a database" when the key is wrong.
        db.rawQuery("SELECT count(*) FROM sqlite_master", NO_ARGS).use { it.moveToFirst() }
        db.enableWriteAheadLogging()
        db.rawQuery("PRAGMA busy_timeout = 5000", NO_ARGS).use { it.moveToFirst() }
        db.execSQL("PRAGMA foreign_keys = ON")
        migrate(db)
      } catch (e: Exception) {
        db.close()
        if (!db.isOpen) retained.fill(0)
        throw if (e is LedgerUnavailableException) e else LedgerUnavailableException(openFailureCode(e))
      }
      return Ledger(db, retained)
    }

    private fun openFailureCode(e: Exception): String =
      if (e is SQLiteNotADatabaseException) "not_a_database" else "open_failed"

    /** SQLCipher raw-key form x'<64 hex>' built directly as bytes (no immutable String copy). */
    private fun rawKeyMaterial(rawKey: ByteArray): ByteArray {
      val hex = "0123456789abcdef"
      val out = ByteArray(3 + rawKey.size * 2)
      out[0] = 'x'.code.toByte()
      out[1] = '\''.code.toByte()
      rawKey.forEachIndexed { i, b ->
        val v = b.toInt() and 0xFF
        out[2 + 2 * i] = hex[v ushr 4].code.toByte()
        out[3 + 2 * i] = hex[v and 0x0F].code.toByte()
      }
      out[out.size - 1] = '\''.code.toByte()
      return out
    }

    private fun migrate(db: SQLiteDatabase) {
      val current = db.version
      if (current > Schema.VERSION) throw LedgerUnavailableException("newer_schema")
      for (target in (current + 1)..Schema.VERSION) {
        db.beginTransaction()
        try {
          Schema.MIGRATIONS[target - 1].forEach { db.execSQL(it.trimIndent()) }
          db.version = target
          db.setTransactionSuccessful()
        } finally {
          db.endTransaction()
        }
      }
    }
  }

  /** Closes the pool; the key copy is zeroed only once no connection can still need it. */
  fun close() {
    db.close()
    if (!db.isOpen) retainedKeyMaterial.fill(0)
  }

  fun isDeliveryProcessed(deliveryKey: String): Boolean =
    db.rawQuery("SELECT 1 FROM ingest_item WHERE delivery_key = ?", arrayOf(deliveryKey)).use { it.moveToFirst() }

  /** Commit one parsed delivery atomically. Safe to call any number of times for the same delivery. */
  fun commit(delivery: Delivery, parsed: ParsedMessage, now: Long = System.currentTimeMillis()): CommitOutcome {
    if (parsed.action == ParsedMessage.Action.DROP) return CommitOutcome.Dropped
    val outcome: CommitOutcome
    db.beginTransactionNonExclusive() // BEGIN IMMEDIATE: the write lock is taken before the checks below.
    try {
      outcome = when {
        isDeliveryProcessed(delivery.deliveryKey) -> CommitOutcome.AlreadyProcessed
        parsed.action == ParsedMessage.Action.IGNORE -> commitIgnored(delivery, parsed)
        else -> commitRecord(delivery, parsed, now)
      }
      db.setTransactionSuccessful()
    } finally {
      db.endTransaction()
    }
    if (outcome is CommitOutcome.Recorded || outcome is CommitOutcome.Attached) LedgerEvents.notifyChanged()
    return outcome
  }

  private fun commitIgnored(delivery: Delivery, parsed: ParsedMessage): CommitOutcome {
    // Ignored types keep no text (master document, "What is kept and what is deleted").
    insertIngest(delivery, parsed, state = "ignored", keepBody = false)
    db.execSQL(
      "INSERT INTO ignored_counter (kind, count) VALUES (?, 1) ON CONFLICT(kind) DO UPDATE SET count = count + 1",
      arrayOf(parsed.ignoredKind ?: "other"),
    )
    return CommitOutcome.Ignored
  }

  private fun commitRecord(delivery: Delivery, parsed: ParsedMessage, now: Long): CommitOutcome {
    val status = parsed.status ?: ParsedMessage.Status.REVIEW
    val bankId = parsed.bankId ?: throw IllegalArgumentException("record_without_bank")
    val existing = parsed.reference?.let { findByReference(bankId, it) }

    if (existing != null) {
      val sameTransfer = existing.amountPiasters == parsed.amountPiasters && existing.destinationId == parsed.destinationId && existing.destinationKind == parsed.destinationKind
      if (sameTransfer) {
        val ingestId = insertIngest(delivery, parsed, state = "committed", keepBody = true)
        insertEvidence(ingestId, existing.id, parsed)
        return CommitOutcome.Attached(existing.id)
      }
      // Same reference, different amount or account: both go to review (anomaly "conflicting reference").
      markConflicting(existing, now)
      val ingestId = insertIngest(delivery, parsed, state = "review", keepBody = true)
      val txnId = insertTxn(
        delivery, parsed, bankId, ParsedMessage.Status.REVIEW, reference = null,
        signals = parsed.signals + "conflicting_reference", now = now,
      )
      insertEvidence(ingestId, txnId, parsed)
      return CommitOutcome.Recorded(txnId, ParsedMessage.Status.REVIEW)
    }

    val ingestId = insertIngest(
      delivery, parsed,
      state = if (status == ParsedMessage.Status.CONFIRMED) "committed" else "review",
      keepBody = true,
    )
    val txnId = insertTxn(delivery, parsed, bankId, status, parsed.reference, parsed.signals, now)
    insertEvidence(ingestId, txnId, parsed)
    return CommitOutcome.Recorded(txnId, status)
  }

  private fun insertIngest(delivery: Delivery, parsed: ParsedMessage, state: String, keepBody: Boolean): String {
    val id = UUID.randomUUID().toString()
    db.insertOrThrow(
      "ingest_item", null,
      ContentValues().apply {
        put("id", id)
        put("delivery_key", delivery.deliveryKey)
        put("source", "sms_android")
        put("sender", delivery.sender)
        if (keepBody) put("raw_body", delivery.body) else putNull("raw_body")
        put("received_at", delivery.receivedAt)
        put("state", state)
        put("parser_bundle_hash", delivery.parserBundleHash)
        put("rule_pack_version", parsed.rulePackVersion)
      },
    )
    return id
  }

  private fun insertTxn(
    delivery: Delivery,
    parsed: ParsedMessage,
    bankId: String,
    status: ParsedMessage.Status,
    reference: String?,
    signals: List<String>,
    now: Long,
  ): String {
    val id = UUID.randomUUID().toString()
    db.insertOrThrow(
      "txn", null,
      ContentValues().apply {
        put("id", id)
        put("bank_id", bankId)
        put("account_id", parsed.accountId)
        put("amount_piasters", parsed.amountPiasters)
        put("currency", "EGP")
        put("occurred_at", delivery.receivedAt)
        put("reference", reference)
        put("status", status.db)
        put("trust", "bank_sms")
        put("signals", JSONArray(signals).toString())
        put("counterparty_name", parsed.counterpartyName)
        put("destination_id", parsed.destinationId)
        put("destination_kind", parsed.destinationKind)
        put("created_at", now)
      },
    )
    return id
  }

  private fun insertEvidence(ingestId: String, txnId: String, parsed: ParsedMessage) {
    db.insertOrThrow(
      "sms_evidence", null,
      ContentValues().apply {
        put("id", UUID.randomUUID().toString())
        put("ingest_item_id", ingestId)
        put("txn_id", txnId)
        put("message_type", parsed.messageType)
        put("template_id", parsed.templateId)
        put("parsed_fields_json", parsed.fieldsJson)
      },
    )
  }

  private fun findByReference(bankId: String, reference: String): TxnRow? =
    db.rawQuery("$TXN_SELECT WHERE bank_id = ? AND reference = ?", arrayOf(bankId, reference)).use {
      if (it.moveToFirst()) it.toTxn() else null
    }

  private fun markConflicting(existing: TxnRow, now: Long) {
    val signals = (existing.signals + "conflicting_reference").distinct()
    db.update(
      "txn",
      ContentValues().apply {
        put("status", ParsedMessage.Status.REVIEW.db)
        put("signals", JSONArray(signals).toString())
        put("edited_at", now)
      },
      "id = ?", arrayOf(existing.id),
    )
  }

  // ---- Accounts and fingerprints -------------------------------------------------------------

  /** Register a tracked account with one account suffix. Idempotent for the same bank, kind and digits. */
  fun addTrackedAccount(bankId: String, last4: String, now: Long = System.currentTimeMillis()): String =
    createAccount(bankId, listOf(Identifier(ACCOUNT_SUFFIX, last4)), now = now)

  /**
   * Create a tracked account (manual setup). Identifiers are digits only (already normalized by the
   * bank rule in the app). An identifier already used by another account of the same bank is
   * rejected: two accounts with the same identifier could never be matched reliably.
   */
  fun createAccount(
    bankId: String,
    identifiers: List<Identifier>,
    nickname: String? = null,
    color: String? = null,
    icon: String? = null,
    now: Long = System.currentTimeMillis(),
  ): String {
    require(identifiers.isNotEmpty()) { "no_identifier" }
    identifiers.forEach(::requireValidIdentifier)
    val id = inTransaction {
      val first = identifiers.first()
      val existing = accountWith(bankId, first)
      val accountId = existing ?: insertAccount(bankId, tracked = true, now)
      if (existing != null) db.execSQL("UPDATE account SET tracked = 1 WHERE id = ?", arrayOf(existing))
      identifiers.distinct().forEach { insertIdentifier(bankId, accountId, it) }
      requireNoActiveConflict(accountId)
      updateDisplay(accountId, nickname, color, icon)
      if (isMonitored(accountId)) identifiers.distinct().forEach { claimPending(accountId, bankId, it, now) }
      accountId
    }
    LedgerEvents.notifyChanged()
    return id
  }

  private fun requireValidIdentifier(identifier: Identifier) {
    require(identifier.kind == ACCOUNT_SUFFIX || identifier.kind == CARD_SUFFIX) { "unsupported_identifier_kind" }
    require(identifier.value.length in 2..16 && identifier.value.all { it in '0'..'9' }) { "invalid_identifier" }
  }

  /**
   * The account owning this bank + kind + value. Owners are unique (checked here and by a database
   * trigger since v3); older data with two owners is never merged: it is rejected as a duplicate.
   */
  private fun accountWith(bankId: String, identifier: Identifier): String? {
    val owners = db.rawQuery(
      """SELECT DISTINCT a.id FROM account a JOIN account_identifier i ON i.account_id = a.id
         WHERE a.bank_id = ? AND i.kind = ? AND i.value = ? LIMIT 2""",
      arrayOf(bankId, identifier.kind, identifier.value),
    ).use { c -> buildList { while (c.moveToNext()) add(c.getString(0)) } }
    if (owners.size > 1) throw IllegalArgumentException("duplicate_identifier")
    return owners.firstOrNull()
  }

  private fun isMonitored(accountId: String): Boolean =
    db.rawQuery("SELECT tracked = 1 AND paused = 0 FROM account WHERE id = ?", arrayOf(accountId))
      .use { it.moveToFirst() && it.getInt(0) == 1 }

  /** A monitored account may not share any bank + kind + value with another monitored account. */
  private fun requireNoActiveConflict(accountId: String) {
    if (!isMonitored(accountId)) return
    val conflict = db.rawQuery(
      """SELECT 1 FROM account a JOIN account_identifier i ON i.account_id = a.id
         JOIN account o ON o.bank_id = a.bank_id AND o.id <> a.id AND o.tracked = 1 AND o.paused = 0
         JOIN account_identifier oi ON oi.account_id = o.id AND oi.kind = i.kind AND oi.value = i.value
         WHERE a.id = ? LIMIT 1""",
      arrayOf(accountId),
    ).use { it.moveToFirst() }
    if (conflict) throw IllegalArgumentException("duplicate_identifier")
  }

  /**
   * Existing unassigned transfers for this identifier move, once and atomically, into the
   * first-message review of the account. Never confirmed here: nothing enters the totals.
   */
  private fun claimPending(accountId: String, bankId: String, identifier: Identifier, now: Long) {
    pendingFor(bankId, identifier).forEach { (txnId, signals) ->
      val held = (signals - "unregistered_destination" + "fingerprint_unconfirmed").distinct()
      db.update(
        "txn",
        ContentValues().apply {
          put("status", "review"); put("account_id", accountId); put("signals", JSONArray(held).toString()); put("edited_at", now)
        },
        "id = ?", arrayOf(txnId),
      )
    }
  }

  private fun insertAccount(bankId: String, tracked: Boolean, now: Long): String {
    val id = UUID.randomUUID().toString()
    db.insertOrThrow("account", null, ContentValues().apply {
      put("id", id); put("bank_id", bankId); put("tracked", if (tracked) 1 else 0); put("created_at", now)
    })
    return id
  }

  /** Adds one identifier; a duplicate on the same account is a no-op, on another account an error. */
  private fun insertIdentifier(bankId: String, accountId: String, identifier: Identifier) {
    val owner = accountWith(bankId, identifier)
    if (owner == accountId) return
    if (owner != null) throw IllegalArgumentException("duplicate_identifier")
    db.insertOrThrow("account_identifier", null, ContentValues().apply {
      put("id", UUID.randomUUID().toString()); put("account_id", accountId)
      put("kind", identifier.kind); put("value", identifier.value)
    })
  }

  fun addIdentifier(accountId: String, identifier: Identifier, now: Long = System.currentTimeMillis()) {
    requireValidIdentifier(identifier)
    inTransaction {
      val bankId = bankOf(accountId)
      insertIdentifier(bankId, accountId, identifier)
      if (isMonitored(accountId)) claimPending(accountId, bankId, identifier, now)
    }
    LedgerEvents.notifyChanged()
  }

  /** Removes one identifier; recorded transactions are untouched. The last one cannot be removed. */
  fun removeIdentifier(accountId: String, identifier: Identifier) {
    inTransaction {
      val count = db.rawQuery("SELECT COUNT(*) FROM account_identifier WHERE account_id = ?", arrayOf(accountId))
        .use { it.moveToFirst(); it.getInt(0) }
      require(count > 1) { "last_identifier" }
      db.delete("account_identifier", "account_id = ? AND kind = ? AND value = ?", arrayOf(accountId, identifier.kind, identifier.value))
    }
    LedgerEvents.notifyChanged()
  }

  private fun bankOf(accountId: String): String =
    db.rawQuery("SELECT bank_id FROM account WHERE id = ?", arrayOf(accountId)).use {
      require(it.moveToFirst()) { "unknown_account" }
      it.getString(0)
    }

  private inline fun <T> inTransaction(block: () -> T): T {
    db.beginTransactionNonExclusive()
    try {
      val result = block()
      db.setTransactionSuccessful()
      return result
    } finally {
      db.endTransaction()
    }
  }

  fun listAccounts(): List<AccountRow> {
    val identifiers = db.rawQuery("SELECT account_id, kind, value FROM account_identifier ORDER BY kind, value", NO_ARGS).use { c ->
      buildList { while (c.moveToNext()) add(c.getString(0) to Identifier(c.getString(1), c.getString(2))) }
    }.groupBy({ it.first }, { it.second })
    return db.rawQuery(
      """SELECT a.id, a.bank_id, a.tracked,
                EXISTS(SELECT 1 FROM fingerprint f WHERE f.account_id = a.id AND f.bank_id = a.bank_id),
                a.alias, a.paused, a.color, a.icon
         FROM account a ORDER BY a.created_at""",
      NO_ARGS,
    ).use { c ->
      buildList {
        while (c.moveToNext()) {
          add(
            AccountRow(
              id = c.getString(0), bankId = c.getString(1), identifiers = identifiers[c.getString(0)].orEmpty(),
              tracked = c.getInt(2) == 1, fingerprintConfirmed = c.getInt(3) == 1, nickname = c.getStringOrNull(4),
              paused = c.getInt(5) == 1, color = c.getStringOrNull(6), icon = c.getStringOrNull(7),
            ),
          )
        }
      }
    }
  }

  // ---- Account discovery (spec 003, typed identifiers in spec 004) ------------------------------

  /**
   * Unknown destinations seen in incoming transfers (held as 'unassigned', outside totals), grouped
   * by bank, identifier kind and value. Identifiers that belong to an existing account are excluded:
   * those are ambiguous or decided already and stay in review.
   */
  fun discoveredAccounts(limit: Int = 20): List<DiscoveredAccount> =
    db.rawQuery(
      """SELECT t.bank_id, t.destination_kind, t.destination_id, COUNT(*), COALESCE(SUM(t.amount_piasters), 0), MAX(t.occurred_at)
         FROM txn t
         WHERE t.status = 'unassigned' AND t.destination_id IS NOT NULL AND t.destination_kind IS NOT NULL
           AND NOT EXISTS (SELECT 1 FROM account a JOIN account_identifier i ON i.account_id = a.id
                           WHERE a.bank_id = t.bank_id AND i.kind = t.destination_kind AND i.value = t.destination_id)
         GROUP BY t.bank_id, t.destination_kind, t.destination_id
         ORDER BY MAX(t.occurred_at) DESC
         LIMIT $limit""",
      NO_ARGS,
    ).use { c ->
      buildList {
        while (c.moveToNext()) {
          add(DiscoveredAccount(c.getString(0), Identifier(c.getString(1), c.getString(2)), c.getInt(3), c.getLong(4), c.getLong(5)))
        }
      }
    }

  /**
   * The merchant chose to monitor a discovered account. Its pending transfers move, once and
   * atomically, into the existing first-message review: choosing an account is not proof that a
   * transfer is genuine, so nothing enters the totals here.
   */
  fun approveDiscoveredAccount(bankId: String, identifier: Identifier, now: Long = System.currentTimeMillis()): String {
    requireValidIdentifier(identifier)
    val accountId = inTransaction {
      val id = accountWith(bankId, identifier)?.also { db.execSQL("UPDATE account SET tracked = 1 WHERE id = ?", arrayOf(it)) }
        ?: insertAccount(bankId, tracked = true, now).also { insertIdentifier(bankId, it, identifier) }
      requireNoActiveConflict(id)
      if (isMonitored(id)) claimPending(id, bankId, identifier, now)
      id
    }
    LedgerEvents.notifyChanged()
    return accountId
  }

  /**
   * The merchant chose to ignore a discovered account. Future messages for it are ignored; its
   * pending transfers are removed with their text (delivery keys stay, so replays remain no-ops).
   */
  fun ignoreDiscoveredAccount(bankId: String, identifier: Identifier, now: Long = System.currentTimeMillis()) {
    requireValidIdentifier(identifier)
    inTransaction {
      val id = accountWith(bankId, identifier) ?: insertAccount(bankId, tracked = false, now).also { insertIdentifier(bankId, it, identifier) }
      db.execSQL("UPDATE account SET tracked = 0 WHERE id = ?", arrayOf(id))
      val pending = pendingFor(bankId, identifier)
      pending.forEach { (txnId, _) ->
        db.execSQL(
          "UPDATE ingest_item SET raw_body = NULL, state = 'ignored' WHERE id IN (SELECT ingest_item_id FROM sms_evidence WHERE txn_id = ?)",
          arrayOf(txnId),
        )
        db.delete("sms_evidence", "txn_id = ?", arrayOf(txnId))
        db.delete("txn", "id = ?", arrayOf(txnId))
      }
      if (pending.isNotEmpty()) {
        db.execSQL(
          "INSERT INTO ignored_counter (kind, count) VALUES ('excluded_account', ?) ON CONFLICT(kind) DO UPDATE SET count = count + excluded.count",
          arrayOf(pending.size),
        )
      }
    }
    LedgerEvents.notifyChanged()
  }

  private fun pendingFor(bankId: String, identifier: Identifier): List<Pair<String, List<String>>> =
    db.rawQuery(
      "SELECT id, signals FROM txn WHERE status = 'unassigned' AND bank_id = ? AND destination_kind = ? AND destination_id = ?",
      arrayOf(bankId, identifier.kind, identifier.value),
    ).use { c -> buildList { while (c.moveToNext()) add(c.getString(0) to parseSignals(c.getString(1))) } }

  /** A display name only; it never changes which transactions belong to the account. */
  fun setAccountNickname(accountId: String, nickname: String?) {
    val value = nickname?.trim()?.take(MAX_NICKNAME)?.ifEmpty { null }
    db.update("account", ContentValues().apply { put("alias", value) }, "id = ?", arrayOf(accountId))
    LedgerEvents.notifyChanged()
  }

  /** Display preferences only: never used for matching, identity or totals. */
  fun setAccountAppearance(accountId: String, color: String?, icon: String?) {
    updateDisplay(accountId, null, color, icon)
    LedgerEvents.notifyChanged()
  }

  private fun updateDisplay(accountId: String, nickname: String?, color: String?, icon: String?) {
    val values = ContentValues()
    nickname?.trim()?.take(MAX_NICKNAME)?.ifEmpty { null }?.let { values.put("alias", it) }
    color?.let { require(it in ACCOUNT_COLORS) { "unsupported_color" }; values.put("color", it) }
    icon?.let { require(it in ACCOUNT_ICONS) { "unsupported_icon" }; values.put("icon", it) }
    if (values.size() > 0) db.update("account", values, "id = ?", arrayOf(accountId))
  }

  /** Pausing keeps all recorded transactions; messages that arrive while paused are not recorded. */
  fun setAccountPaused(accountId: String, paused: Boolean) {
    inTransaction {
      db.update("account", ContentValues().apply { put("paused", if (paused) 1 else 0) }, "id = ?", arrayOf(accountId))
      requireNoActiveConflict(accountId) // resuming must not create two monitored owners
    }
    LedgerEvents.notifyChanged()
  }

  /** Change an ignore decision later (or ignore a monitored account). */
  fun setAccountTracked(accountId: String, tracked: Boolean) {
    inTransaction {
      db.update("account", ContentValues().apply { put("tracked", if (tracked) 1 else 0) }, "id = ?", arrayOf(accountId))
      requireNoActiveConflict(accountId) // reactivating must not create two monitored owners
    }
    LedgerEvents.notifyChanged()
  }

  /** Record that the merchant confirmed a bank/sender/template as genuine for an account. */
  fun confirmFingerprint(bankId: String, accountId: String, senderId: String, templateId: String, now: Long = System.currentTimeMillis()) {
    db.execSQL(
      """INSERT INTO fingerprint (bank_id, account_id, sender_id, template_id, confirmed_at) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(bank_id, account_id) DO UPDATE SET sender_id = excluded.sender_id,
           template_id = excluded.template_id, confirmed_at = excluded.confirmed_at""",
      arrayOf(bankId, accountId, senderId, templateId, now),
    )
  }

  /**
   * The merchant checked a held first message in the bank app. Allowed only when its single review
   * reason was the missing fingerprint; it then becomes confirmed with trust "user_verified".
   */
  fun confirmFirstMessage(txnId: String, now: Long = System.currentTimeMillis()): Boolean {
    db.beginTransactionNonExclusive()
    try {
      val row = db.rawQuery(
        """SELECT t.bank_id, t.account_id, t.signals, t.status, i.sender, e.template_id
           FROM txn t JOIN sms_evidence e ON e.txn_id = t.id JOIN ingest_item i ON i.id = e.ingest_item_id
           WHERE t.id = ? ORDER BY i.received_at LIMIT 1""",
        arrayOf(txnId),
      ).use { c ->
        if (!c.moveToFirst()) null
        else listOf(c.getString(0), c.getStringOrNull(1), c.getString(2), c.getString(3), c.getString(4), c.getStringOrNull(5))
      } ?: return false
      val (bankId, accountId, signals, status, sender, templateId) = row
      if (status != "review" || accountId == null || templateId == null) return false
      if (parseSignals(signals!!) != listOf("fingerprint_unconfirmed")) return false
      confirmFingerprint(bankId!!, accountId, sender!!, templateId, now)
      db.update(
        "txn",
        ContentValues().apply {
          put("status", "confirmed"); put("trust", "user_verified"); put("signals", "[]"); put("edited_at", now)
        },
        "id = ?", arrayOf(txnId),
      )
      db.execSQL(
        "UPDATE ingest_item SET state = 'committed' WHERE id IN (SELECT ingest_item_id FROM sms_evidence WHERE txn_id = ?)",
        arrayOf(txnId),
      )
      db.setTransactionSuccessful()
    } finally {
      db.endTransaction()
    }
    LedgerEvents.notifyChanged()
    return true
  }

  /** Accounts and fingerprints passed to the parser as decision context. */
  fun parseContext(): Pair<List<AccountRow>, List<Map<String, String>>> {
    val fingerprints = db.rawQuery("SELECT bank_id, account_id, sender_id, template_id FROM fingerprint", NO_ARGS).use { c ->
      buildList {
        while (c.moveToNext()) {
          add(mapOf("bankId" to c.getString(0), "accountId" to c.getString(1), "senderId" to c.getString(2), "templateId" to c.getString(3)))
        }
      }
    }
    return listAccounts() to fingerprints
  }

  // ---- Reads for the Home screen ---------------------------------------------------------------

  fun homeSummary(now: Long = System.currentTimeMillis()): HomeSummary {
    val (start, end) = cairoDayBounds(now)
    val (total, count) = db.rawQuery(
      "SELECT COALESCE(SUM(amount_piasters), 0), COUNT(*) FROM txn WHERE status = 'confirmed' AND occurred_at >= ? AND occurred_at < ?",
      arrayOf(start.toString(), end.toString()),
    ).use { it.moveToFirst(); it.getLong(0) to it.getInt(1) }

    val latest = db.rawQuery(
      "$TXN_SELECT WHERE status = 'confirmed' ORDER BY occurred_at DESC, created_at DESC LIMIT $LATEST_LIMIT", NO_ARGS,
    ).use { it.toTxnList() }

    val (reviewCount, reviewSum) = db.rawQuery(
      "SELECT COUNT(*), COALESCE(SUM(amount_piasters), 0) FROM txn WHERE status IN ('review', 'unassigned')", NO_ARGS,
    ).use { it.moveToFirst(); it.getInt(0) to it.getLong(1) }

    val reviewItems = db.rawQuery(
      "$TXN_SELECT WHERE status IN ('review', 'unassigned') ORDER BY occurred_at DESC LIMIT $REVIEW_LIMIT", NO_ARGS,
    ).use { it.toTxnList() }

    return HomeSummary(total, count, latest, reviewCount, reviewSum, reviewItems)
  }

  fun counts(now: Long = System.currentTimeMillis()): LedgerCounts {
    val confirmed = db.rawQuery("SELECT COUNT(*) FROM txn WHERE status = 'confirmed'", NO_ARGS).use { it.moveToFirst(); it.getInt(0) }
    val review = db.rawQuery("SELECT COUNT(*) FROM txn WHERE status IN ('review', 'unassigned')", NO_ARGS).use { it.moveToFirst(); it.getInt(0) }
    val ignored = db.rawQuery("SELECT COALESCE(SUM(count), 0) FROM ignored_counter", NO_ARGS).use { it.moveToFirst(); it.getInt(0) }
    return LedgerCounts(confirmed, review, ignored, homeSummary(now).todayTotalPiasters)
  }

  fun evidenceCount(txnId: String): Int =
    db.rawQuery("SELECT COUNT(*) FROM sms_evidence WHERE txn_id = ?", arrayOf(txnId)).use { it.moveToFirst(); it.getInt(0) }

  private fun cairoDayBounds(now: Long): Pair<Long, Long> {
    val day = Instant.ofEpochMilli(now).atZone(CAIRO).toLocalDate()
    return day.atStartOfDay(CAIRO).toInstant().toEpochMilli() to day.plusDays(1).atStartOfDay(CAIRO).toInstant().toEpochMilli()
  }
}

private val NO_ARGS = emptyArray<String>()

private const val TXN_SELECT =
  "SELECT id, amount_piasters, occurred_at, counterparty_name, destination_id, trust, status, signals, destination_kind FROM txn"

private fun Cursor.getStringOrNull(index: Int): String? = if (isNull(index)) null else getString(index)

private fun Cursor.toTxn(): TxnRow = TxnRow(
  id = getString(0),
  amountPiasters = if (isNull(1)) null else getLong(1),
  occurredAt = getLong(2),
  counterpartyName = getStringOrNull(3),
  destinationId = getStringOrNull(4),
  destinationKind = getStringOrNull(8),
  trust = getString(5),
  status = getString(6),
  signals = parseSignals(getString(7)),
)

private fun Cursor.toTxnList(): List<TxnRow> = buildList { while (moveToNext()) add(toTxn()) }

private fun parseSignals(json: String): List<String> {
  val array = JSONArray(json)
  return List(array.length()) { array.getString(it) }
}

private operator fun <T> List<T>.component6(): T = this[5]
