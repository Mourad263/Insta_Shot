package app.instashot.ledger

import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import java.io.File
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class LedgerTest {
  private val context = InstrumentationRegistry.getInstrumentation().targetContext
  private lateinit var file: File
  private val key = ByteArray(32) { it.toByte() }
  private lateinit var ledger: Ledger
  private lateinit var accountId: String
  private val now = 1_765_300_000_000L // 2026-12-09 in Cairo

  @Before
  fun setUp() {
    file = File(context.cacheDir, "ledger-test-${System.nanoTime()}.db")
    ledger = Ledger.openFile(file, key)
    accountId = ledger.addTrackedAccount("banque_misr", "1234", now)
  }

  @After
  fun tearDown() {
    ledger.close()
    file.parentFile?.listFiles { f -> f.name.startsWith(file.name) }?.forEach { it.delete() }
  }

  private fun delivery(key: String, at: Long = now) =
    Delivery(deliveryKey = key, sender = "BanqueMisr", body = "synthetic body", receivedAt = at, parserBundleHash = "test")

  private fun incoming(reference: String? = "90000000001", amount: Long = 30000, status: ParsedMessage.Status = ParsedMessage.Status.CONFIRMED, signals: List<String> = emptyList()) =
    ParsedMessage(
      action = ParsedMessage.Action.RECORD, status = status, accountId = accountId, ignoredKind = null,
      bankId = "banque_misr", messageType = "incoming_transfer", templateId = "bm.instapay.credit.ar.v1",
      rulePackVersion = "test", amountPiasters = amount, reference = reference, counterpartyName = "اسم",
      destinationId = "1234", destinationKind = "account_suffix", signals = signals, fieldsJson = "{}",
    )

  private fun ignored(kind: String) = ParsedMessage(
    action = ParsedMessage.Action.IGNORE, status = null, accountId = null, ignoredKind = kind, bankId = "banque_misr",
    messageType = kind, templateId = null, rulePackVersion = "test", amountPiasters = null, reference = null,
    counterpartyName = null, destinationId = null, destinationKind = null, signals = emptyList(), fieldsJson = "{}",
  )

  @Test
  fun wrongKeyCannotOpenTheDatabase() {
    ledger.close()
    assertThrows(LedgerUnavailableException::class.java) { Ledger.openFile(file, ByteArray(32) { 7 }) }
    ledger = Ledger.openFile(file, key)
  }

  /**
   * Regression: SQLCipher re-keys every new pooled connection with the password array it was given.
   * Zeroing that array after the first open made later WAL connections fail with
   * SQLiteNotADatabaseException ("file is not a database").
   */
  @Test
  fun walPooledConnectionsAndReopenKeepWorkingWithTheSameKey() {
    ledger.commit(delivery("wal-1"), incoming(), now)
    val pool = Executors.newFixedThreadPool(4)
    val start = CountDownLatch(1)
    // Concurrent reads force the WAL pool to open additional connections after the first open.
    val reads = (1..8).map {
      pool.submit<Long> {
        start.await()
        var total = 0L
        repeat(25) { total = ledger.homeSummary(now).todayTotalPiasters }
        total
      }
    }
    start.countDown()
    reads.forEach { assertEquals(30000L, it.get(30, TimeUnit.SECONDS)) }
    pool.shutdown()

    // Reopen the same file with the same caller key (the caller's array must not be cleared by openFile).
    ledger.close()
    ledger = Ledger.openFile(file, key)
    repeat(10) { assertEquals(30000L, ledger.homeSummary(now).todayTotalPiasters) }
    assertTrue(key.any { it != 0.toByte() })
  }

  @Test
  fun wrongKeyIsMappedToANonSensitiveCode() {
    ledger.close()
    val error = assertThrows(LedgerUnavailableException::class.java) { Ledger.openFile(file, ByteArray(32) { 9 }) }
    assertTrue(error.message == "not_a_database" || error.message == "open_failed")
    ledger = Ledger.openFile(file, key)
  }

  // ---- Account discovery and management (spec 003) ----

  private fun unknownTransfer(deliveryKey: String, last4: String, reference: String, bank: String = "banque_misr") =
    ledger.commit(
      delivery(deliveryKey),
      incoming(reference = reference, status = ParsedMessage.Status.UNASSIGNED, signals = listOf("unregistered_destination"))
        .copy(accountId = null, destinationId = last4, destinationKind = "account_suffix", bankId = bank),
      now,
    )

  @Test
  fun unknownDestinationsAreDiscoveredGroupedAndOutsideTotals() {
    unknownTransfer("u1", "4321", "90000000101")
    unknownTransfer("u2", "4321", "90000000102")
    unknownTransfer("u3", "5678", "90000000103")
    unknownTransfer("u4", "4321", "90000000104", bank = "other_bank") // same suffix, different bank
    unknownTransfer("u5", "1234", "90000000105") // suffix of the existing account: ambiguous, stays in review
    val found = ledger.discoveredAccounts().map { "${it.bankId}:${it.identifier.value}:${it.pendingCount}" }.sorted()
    assertEquals(listOf("banque_misr:4321:2", "banque_misr:5678:1", "other_bank:4321:1"), found)
    assertEquals(0L, ledger.homeSummary(now).todayTotalPiasters)
  }

  @Test
  fun approvingKeepsFirstMessageReviewAndMovesPendingExactlyOnce() {
    unknownTransfer("u1", "4321", "90000000201")
    unknownTransfer("u2", "4321", "90000000202")
    val id = ledger.approveDiscoveredAccount("banque_misr", Identifier("account_suffix", "4321"), now)
    assertEquals(id, ledger.approveDiscoveredAccount("banque_misr", Identifier("account_suffix", "4321"), now)) // idempotent
    val s = ledger.homeSummary(now)
    assertEquals(0L, s.todayTotalPiasters) // selecting an account is not proof the transfer is genuine
    val held = s.reviewItems.filter { it.destinationId == "4321" }
    assertEquals(2, held.size)
    assertTrue(held.all { it.signals == listOf("fingerprint_unconfirmed") })
    assertTrue(ledger.discoveredAccounts().isEmpty())
    // The existing first-message confirmation is what adds it to the total, once.
    assertTrue(ledger.confirmFirstMessage(held.first().id, now))
    assertEquals(30000L, ledger.homeSummary(now).todayTotalPiasters)
  }

  @Test
  fun ignoringRemovesPendingRowsKeepsReplaysIdempotentAndStopsRediscovery() {
    unknownTransfer("u1", "9999", "90000000301")
    ledger.ignoreDiscoveredAccount("banque_misr", Identifier("account_suffix", "9999"), now)
    assertTrue(ledger.discoveredAccounts().isEmpty())
    assertEquals(0, ledger.homeSummary(now).reviewCount)
    assertTrue(ledger.isDeliveryProcessed("u1")) // a replay of the same delivery stays a no-op
    val ignored = ledger.listAccounts().single { it.identifiers.any { id -> id.value == "9999" } }
    assertFalse(ignored.tracked)
    ledger.setAccountTracked(ignored.id, true) // the decision can change later
    assertTrue(ledger.listAccounts().single { it.identifiers.any { id -> id.value == "9999" } }.monitored)
  }

  @Test
  fun pauseAndNicknameNeverChangeRecordedTransactions() {
    ledger.commit(delivery("c1"), incoming(), now)
    ledger.setAccountNickname(accountId, "  حساب المحل  ")
    ledger.setAccountPaused(accountId, true)
    val account = ledger.listAccounts().single()
    assertEquals("حساب المحل", account.nickname)
    assertTrue(account.paused)
    assertFalse(account.monitored)
    assertEquals(30000L, ledger.homeSummary(now).todayTotalPiasters)
    ledger.setAccountNickname(accountId, "   ")
    assertEquals(null, ledger.listAccounts().single().nickname)
  }

  @Test
  fun reopeningRunsMigrationsWithoutLosingConfirmedTransactions() {
    ledger.commit(delivery("m1"), incoming(), now)
    ledger.close()
    ledger = Ledger.openFile(file, key) // already at v2: migrate() is a no-op, data intact
    assertEquals(30000L, ledger.homeSummary(now).todayTotalPiasters)
    assertFalse(ledger.listAccounts().single().paused)
  }

  // ---- Typed identifiers, cards, display preferences and migration (spec 004) ----

  @Test
  fun manualAccountWithCardsAndAppearanceMatchesByKind() {
    val id = ledger.createAccount(
      "synthetic_bank",
      listOf(Identifier("account_suffix", "0042"), Identifier("card_suffix", "1332"), Identifier("card_suffix", "123")),
      nickname = "حساب المحل", color = "blue", icon = "store", now = now,
    )
    val row = ledger.listAccounts().single { it.id == id }
    assertEquals(listOf("account_suffix:0042", "card_suffix:123", "card_suffix:1332"), row.identifiers.map { "${it.kind}:${it.value}" })
    assertEquals("حساب المحل", row.nickname)
    assertEquals("blue", row.color)
    assertEquals("store", row.icon)
    ledger.setAccountAppearance(id, "orange", "online")
    assertEquals("orange", ledger.listAccounts().single { it.id == id }.color)
    assertThrows(IllegalArgumentException::class.java) { ledger.setAccountAppearance(id, "#ff0000", null) }
  }

  @Test
  fun duplicateIdentifiersAreRejectedAndTheLastOneCannotBeRemoved() {
    val id = ledger.createAccount("synthetic_bank", listOf(Identifier("card_suffix", "1332")), now = now)
    ledger.addIdentifier(id, Identifier("card_suffix", "1332")) // same account: no-op
    assertEquals(1, ledger.listAccounts().single { it.id == id }.identifiers.size)
    assertThrows(IllegalArgumentException::class.java) { // another account of the same bank: ambiguous
      ledger.createAccount("synthetic_bank", listOf(Identifier("card_suffix", "1332")), now = now)
    }
    // Same digits as a different kind, or at a different bank, are separate identifiers.
    ledger.addIdentifier(id, Identifier("account_suffix", "1332"))
    ledger.createAccount("banque_misr", listOf(Identifier("account_suffix", "1332")), now = now)
    assertThrows(IllegalArgumentException::class.java) { ledger.addIdentifier(id, Identifier("iban", "1332")) }
    assertThrows(IllegalArgumentException::class.java) { ledger.addIdentifier(id, Identifier("card_suffix", "13a2")) }

    ledger.removeIdentifier(id, Identifier("account_suffix", "1332"))
    assertThrows(IllegalArgumentException::class.java) { ledger.removeIdentifier(id, Identifier("card_suffix", "1332")) }
  }

  @Test
  fun removingAnIdentifierKeepsRecordedTransactions() {
    ledger.addIdentifier(accountId, Identifier("account_suffix", "5678"))
    ledger.commit(delivery("h1"), incoming(), now)
    ledger.removeIdentifier(accountId, Identifier("account_suffix", "1234"))
    assertEquals(30000L, ledger.homeSummary(now).todayTotalPiasters)
    assertEquals("1234", ledger.homeSummary(now).latest.single().destinationId) // history keeps its destination
  }

  /** A database created by an older app version (schema 1 or 2) with confirmed, pending and dedup rows. */
  private fun legacyDatabase(version: Int, seed: (net.zetetic.database.sqlcipher.SQLiteDatabase) -> Unit = {}): File {
    val f = File(context.cacheDir, "ledger-v$version-${System.nanoTime()}.db")
    val password = ("x'" + key.joinToString("") { "%02x".format(it) } + "'").toByteArray()
    net.zetetic.database.sqlcipher.SQLiteDatabase.openOrCreateDatabase(f, password, null, null, null).use { db ->
      Schema.MIGRATIONS.take(version).flatten().forEach { db.execSQL(it.trimIndent()) }
      db.version = version
      db.execSQL("INSERT INTO account (id, bank_id, alias, tracked, created_at) VALUES ('old', 'banque_misr', 'حساب المحل', 1, 1)")
      db.execSQL("INSERT INTO account_identifier (id, account_id, kind, value) VALUES ('i1', 'old', 'account_last4', '0042')")
      db.execSQL("INSERT INTO fingerprint (bank_id, account_id, sender_id, template_id, confirmed_at) VALUES ('banque_misr', 'old', 'BanqueMisr', 'bm.instapay.credit.ar.v1', 1)")
      db.execSQL("INSERT INTO ingest_item (id, delivery_key, source, sender, raw_body, received_at, state, parser_bundle_hash) VALUES ('g1', 'dk-old', 'sms_android', 'BanqueMisr', 'synthetic', $now, 'committed', 'h')")
      db.execSQL("INSERT INTO txn (id, bank_id, account_id, amount_piasters, currency, occurred_at, reference, status, trust, signals, account_last4, created_at) VALUES ('t-old', 'banque_misr', 'old', 30000, 'EGP', $now, '90000000999', 'confirmed', 'bank_sms', '[]', '0042', $now)")
      db.execSQL("INSERT INTO sms_evidence (id, ingest_item_id, txn_id, message_type, template_id, parsed_fields_json) VALUES ('e1', 'g1', 't-old', 'incoming_transfer', 'bm.instapay.credit.ar.v1', '{}')")
      db.execSQL("INSERT INTO txn (id, bank_id, account_id, amount_piasters, currency, occurred_at, reference, status, trust, signals, account_last4, created_at) VALUES ('t-rev', 'banque_misr', 'old', 5000, 'EGP', $now, '90000000998', 'review', 'bank_sms', '[\"fingerprint_unconfirmed\"]', '0042', $now)")
      seed(db)
    }
    return f
  }

  private fun rawOpen(f: File): net.zetetic.database.sqlcipher.SQLiteDatabase =
    net.zetetic.database.sqlcipher.SQLiteDatabase.openOrCreateDatabase(
      f, ("x'" + key.joinToString("") { "%02x".format(it) } + "'").toByteArray(), null, null, null,
    )

  private fun deleteDatabase(f: File) {
    f.parentFile?.listFiles { x -> x.name.startsWith(f.name) }?.forEach { it.delete() }
  }

  private fun assertLegacyDataPreserved(f: File) {
    val upgraded = Ledger.openFile(f, key)
    try {
      val account = upgraded.listAccounts().single { it.id == "old" }
      assertEquals(listOf(Identifier("account_suffix", "0042")), account.identifiers) // leading zeros kept
      assertEquals("حساب المحل", account.nickname)
      assertTrue(account.fingerprintConfirmed)
      assertFalse(account.paused)
      val s = upgraded.homeSummary(now)
      assertEquals(30000L, s.todayTotalPiasters) // confirmed total unchanged
      assertEquals("0042", s.latest.single().destinationId)
      assertEquals("account_suffix", s.latest.single().destinationKind)
      assertEquals(listOf(5000L), s.reviewItems.filter { it.status == "review" }.map { it.amountPiasters }) // pending review kept, outside totals
      assertTrue(upgraded.isDeliveryProcessed("dk-old"))
      // The same delivery replayed after the upgrade is still a no-op.
      assertEquals(CommitOutcome.AlreadyProcessed, upgraded.commit(delivery("dk-old"), incoming(), now))
    } finally {
      upgraded.close()
    }
  }

  @Test
  fun upgradesAVersion1DatabaseWithoutLosingData() {
    val f = legacyDatabase(1)
    try { assertLegacyDataPreserved(f) } finally { deleteDatabase(f) }
  }

  @Test
  fun upgradesAVersion2DatabaseWithoutLosingData() {
    val f = legacyDatabase(2)
    try { assertLegacyDataPreserved(f) } finally { deleteDatabase(f) }
  }

  @Test
  fun aFailedUpgradeRollsBackCompletelyAndCanBeRetried() {
    // A column the v3 step adds after rebuilding the identifier table: the step fails midway.
    val f = legacyDatabase(2) { it.execSQL("ALTER TABLE account ADD COLUMN color TEXT") }
    try {
      assertThrows(LedgerUnavailableException::class.java) { Ledger.openFile(f, key) }
      rawOpen(f).use { db ->
        assertEquals(2, db.version)
        db.rawQuery("SELECT kind, value FROM account_identifier", emptyArray<String>()).use {
          assertTrue(it.moveToFirst()); assertEquals("account_last4", it.getString(0)); assertEquals("0042", it.getString(1))
        }
        db.rawQuery("SELECT COUNT(*) FROM sqlite_master WHERE name = 'account_identifier_v3'", emptyArray<String>()).use {
          it.moveToFirst(); assertEquals(0, it.getInt(0))
        }
        db.rawQuery("SELECT COUNT(*), SUM(amount_piasters) FROM txn WHERE account_last4 = '0042'", emptyArray<String>()).use {
          it.moveToFirst(); assertEquals(2, it.getInt(0)); assertEquals(35000L, it.getLong(1))
        }
        db.execSQL("ALTER TABLE account DROP COLUMN color") // remove the obstacle
      }
      assertLegacyDataPreserved(f) // the whole step runs again from the start
    } finally {
      deleteDatabase(f)
    }
  }

  @Test
  fun conflictingLegacyIdentifiersAreNeverMergedOrReactivated() {
    val f = legacyDatabase(2) {
      it.execSQL("INSERT INTO account (id, bank_id, tracked, paused, created_at) VALUES ('twin', 'banque_misr', 1, 1, 2)")
      it.execSQL("INSERT INTO account_identifier (id, account_id, kind, value) VALUES ('i2', 'twin', 'account_last4', '0042')")
    }
    try {
      val upgraded = Ledger.openFile(f, key)
      try {
        assertThrows(IllegalArgumentException::class.java) { upgraded.setAccountPaused("twin", false) }
        assertTrue(upgraded.listAccounts().single { it.id == "twin" }.paused) // rolled back
        upgraded.setAccountTracked("old", false)
        upgraded.setAccountPaused("twin", false) // allowed once the other owner is no longer monitored
        assertThrows(IllegalArgumentException::class.java) { upgraded.setAccountTracked("old", true) }
        assertThrows(IllegalArgumentException::class.java) { // never merged into either account
          upgraded.createAccount("banque_misr", listOf(Identifier("account_suffix", "0042")), now = now)
        }
        assertEquals(2, upgraded.listAccounts().size)
      } finally {
        upgraded.close()
      }
      // Storage itself refuses a new owner for the same bank + kind + value.
      rawOpen(f).use { db ->
        db.execSQL("INSERT INTO account (id, bank_id, tracked, created_at) VALUES ('n', 'banque_misr', 1, 3)")
        assertThrows(Exception::class.java) {
          db.execSQL("INSERT INTO account_identifier (id, account_id, kind, value) VALUES ('i3', 'n', 'account_suffix', '0042')")
        }
        db.execSQL("INSERT INTO account_identifier (id, account_id, kind, value) VALUES ('i4', 'n', 'card_suffix', '0042')") // other kind
      }
    } finally {
      deleteDatabase(f)
    }
  }

  @Test
  fun storageRejectsASecondOwnerEvenWithoutTheLedgerApi() {
    ledger.close()
    rawOpen(file).use { db ->
      db.execSQL("INSERT INTO account (id, bank_id, tracked, created_at) VALUES ('x', 'banque_misr', 1, 1)")
      assertThrows(Exception::class.java) {
        db.execSQL("INSERT INTO account_identifier (id, account_id, kind, value) VALUES ('ix', 'x', 'account_suffix', '1234')")
      }
      db.execSQL("INSERT INTO account_identifier (id, account_id, kind, value) VALUES ('iy', 'x', 'account_suffix', '5678')")
      assertThrows(Exception::class.java) { db.execSQL("UPDATE account_identifier SET value = '1234' WHERE id = 'iy'") }
    }
    ledger = Ledger.openFile(file, key)
  }

  @Test
  fun fiveEarlyTransfersMoveToReviewOnceWhenTheAccountIsAddedManually() {
    (1..5).forEach { unknownTransfer("u$it", "4321", "9000000040$it") }
    unknownTransfer("u6", "8765", "90000000416")
    assertEquals(5, ledger.homeSummary(now).reviewItems.count { it.destinationId == "4321" && it.status == "unassigned" })
    val id = ledger.createAccount("banque_misr", listOf(Identifier("account_suffix", "4321")), now = now)
    assertEquals(id, ledger.createAccount("banque_misr", listOf(Identifier("account_suffix", "4321")), now = now)) // idempotent
    var s = ledger.homeSummary(now)
    assertEquals(0L, s.todayTotalPiasters) // never confirmed automatically
    assertEquals(6, s.reviewCount) // nothing lost or duplicated
    val held = s.reviewItems.filter { it.destinationId == "4321" }
    assertEquals(5, held.size)
    assertEquals(5, held.map { it.id }.toSet().size)
    assertTrue(held.all { it.status == "review" && it.signals == listOf("fingerprint_unconfirmed") }) // first-message confirmation still required
    ledger.addIdentifier(id, Identifier("account_suffix", "8765"), now)
    s = ledger.homeSummary(now)
    assertEquals(6, s.reviewItems.count { it.status == "review" })
    assertTrue(ledger.discoveredAccounts().isEmpty())
    assertTrue(ledger.confirmFirstMessage(held.first().id, now))
    assertEquals(30000L, ledger.homeSummary(now).todayTotalPiasters)
    assertEquals(5, ledger.homeSummary(now).reviewCount)
  }

  @Test
  fun concurrentClaimsOfTheSameIdentifierLeaveExactlyOneOwner() {
    val a = ledger.createAccount("synthetic_bank", listOf(Identifier("account_suffix", "1111")), now = now)
    val b = ledger.createAccount("synthetic_bank", listOf(Identifier("account_suffix", "2222")), now = now)
    val pool = Executors.newFixedThreadPool(2)
    val start = CountDownLatch(1)
    val futures = listOf(a, b).map { id ->
      pool.submit<Boolean> {
        start.await()
        runCatching { ledger.addIdentifier(id, Identifier("card_suffix", "3333"), now) }.isSuccess
      }
    }
    start.countDown()
    val results = futures.map { it.get(10, TimeUnit.SECONDS) }
    pool.shutdown()
    assertEquals(1, results.count { it })
    assertEquals(1, ledger.listAccounts().count { row -> row.identifiers.contains(Identifier("card_suffix", "3333")) })
  }

  @Test
  fun digitsMovedToAnotherAccountNeverMoveItsHistory() {
    ledger.commit(delivery("h1"), incoming(), now) // confirmed, account A, suffix 1234
    ledger.commit(delivery("h2"), incoming(reference = "90000000502", status = ParsedMessage.Status.REVIEW), now)
    ledger.addIdentifier(accountId, Identifier("account_suffix", "5678"), now)
    ledger.removeIdentifier(accountId, Identifier("account_suffix", "1234"))
    val other = ledger.createAccount("banque_misr", listOf(Identifier("account_suffix", "1234")), now = now)
    assertEquals(30000L, ledger.homeSummary(now).todayTotalPiasters)
    ledger.close()
    rawOpen(file).use { db ->
      db.rawQuery("SELECT status, account_id FROM txn ORDER BY status", emptyArray<String>()).use { c ->
        val rows = buildList { while (c.moveToNext()) add(c.getString(0) to c.getString(1)) }
        assertEquals(listOf("confirmed" to accountId, "review" to accountId), rows)
      }
    }
    ledger = Ledger.openFile(file, key)
    assertTrue(ledger.listAccounts().any { it.id == other })
  }

  @Test
  fun upgradesAPopulatedVersion2DatabaseKeepingIdsRelationsTotalsAndDecisions() {
    val f = legacyDatabase(2) { db ->
      db.execSQL("INSERT INTO account (id, bank_id, alias, tracked, paused, created_at) VALUES ('p', 'banque_misr', 'الفرع', 1, 1, 2)")
      db.execSQL("INSERT INTO account_identifier (id, account_id, kind, value) VALUES ('ip', 'p', 'account_last4', '0077')")
      db.execSQL("INSERT INTO account (id, bank_id, tracked, created_at) VALUES ('ig', 'banque_misr', 0, 3)")
      db.execSQL("INSERT INTO account_identifier (id, account_id, kind, value) VALUES ('iig', 'ig', 'account_last4', '0099')")
      db.execSQL("INSERT INTO ingest_item (id, delivery_key, source, sender, raw_body, received_at, state, parser_bundle_hash) VALUES ('g3', 'dk-un', 'sms_android', 'BanqueMisr', 'synthetic', $now, 'committed', 'h')")
      db.execSQL("INSERT INTO txn (id, bank_id, account_id, amount_piasters, currency, occurred_at, reference, status, trust, signals, account_last4, created_at) VALUES ('t-un', 'banque_misr', NULL, 7000, 'EGP', $now, '90000000997', 'unassigned', 'bank_sms', '[\"unregistered_destination\"]', '0555', $now)")
    }
    try {
      assertLegacyDataPreserved(f)
      val upgraded = Ledger.openFile(f, key)
      try {
        val rows = upgraded.listAccounts().associateBy { it.id }
        assertEquals(setOf("old", "p", "ig"), rows.keys)
        assertEquals(listOf(Identifier("account_suffix", "0077")), rows.getValue("p").identifiers)
        assertEquals("الفرع", rows.getValue("p").nickname)
        assertTrue(rows.getValue("p").paused)
        assertTrue(rows.getValue("old").monitored)
        assertFalse(rows.getValue("ig").tracked)
        assertEquals(listOf(Identifier("account_suffix", "0099")), rows.getValue("ig").identifiers)
        val found = upgraded.discoveredAccounts().single()
        assertEquals(Identifier("account_suffix", "0555"), found.identifier)
        assertEquals(7000L, found.knownAmountPiasters)
        assertTrue(upgraded.isDeliveryProcessed("dk-un"))
      } finally {
        upgraded.close()
      }
      rawOpen(f).use { db ->
        db.rawQuery("SELECT id, account_id, destination_id, destination_kind FROM txn ORDER BY id", emptyArray<String>()).use { c ->
          val rows = buildList { while (c.moveToNext()) add(listOf(c.getString(0), c.getString(1), c.getString(2), c.getString(3))) }
          assertEquals(
            listOf(
              listOf("t-old", "old", "0042", "account_suffix"),
              listOf("t-rev", "old", "0042", "account_suffix"),
              listOf("t-un", null, "0555", "account_suffix"),
            ),
            rows,
          )
        }
      }
    } finally {
      deleteDatabase(f)
    }
  }

  @Test
  fun databaseFileIsNotPlaintextSqlite() {
    val header = file.readBytes().copyOfRange(0, 16).toString(Charsets.US_ASCII)
    assertFalse(header.startsWith("SQLite format 3"))
  }

  @Test
  fun sameDeliveryTwiceIsOneTransaction() {
    assertTrue(ledger.commit(delivery("d1"), incoming(), now) is CommitOutcome.Recorded)
    assertEquals(CommitOutcome.AlreadyProcessed, ledger.commit(delivery("d1"), incoming(), now))
    val s = ledger.homeSummary(now)
    assertEquals(30000L, s.todayTotalPiasters)
    assertEquals(1, s.todayCount)
  }

  @Test
  fun sameReferenceInTwoDeliveriesIsOneTransactionWithTwoEvidenceLinks() {
    val first = ledger.commit(delivery("d1"), incoming(), now) as CommitOutcome.Recorded
    val second = ledger.commit(delivery("d2", now + 60_000), incoming(), now)
    assertEquals(CommitOutcome.Attached(first.txnId), second)
    assertEquals(2, ledger.evidenceCount(first.txnId))
    assertEquals(30000L, ledger.homeSummary(now).todayTotalPiasters)
  }

  @Test
  fun sameReferenceDifferentAmountSendsBothToReview() {
    ledger.commit(delivery("d1"), incoming(), now)
    ledger.commit(delivery("d2"), incoming(amount = 99900), now)
    val s = ledger.homeSummary(now)
    assertEquals(0L, s.todayTotalPiasters)
    assertEquals(2, s.reviewCount)
    assertTrue(s.reviewItems.all { "conflicting_reference" in it.signals })
  }

  @Test
  fun ignoredMessagesKeepNoTextAndCountOncePerDelivery() {
    ledger.commit(delivery("o1"), ignored("outgoing_transfer"), now)
    ledger.commit(delivery("o1"), ignored("outgoing_transfer"), now)
    ledger.commit(delivery("p1"), ignored("card_purchase"), now)
    val counts = ledger.counts(now)
    assertEquals(2, counts.ignored)
    assertEquals(0, counts.confirmed)
    assertEquals(0L, counts.todayTotalPiasters)
  }

  @Test
  fun ownerSyntheticSetGivesOneTransferAndThreeHundredPounds() {
    repeat(2) { round -> // second round = replay of the same deliveries
      ledger.commit(delivery("in-300"), incoming(), now)
      ledger.commit(delivery("out-42"), ignored("outgoing_transfer"), now)
      ledger.commit(delivery("card-100"), ignored("card_purchase"), now)
      val s = ledger.homeSummary(now)
      assertEquals("round $round", 1, s.todayCount)
      assertEquals("round $round", 30000L, s.todayTotalPiasters)
    }
  }

  @Test
  fun reviewItemsNeverCountInTotals() {
    ledger.commit(delivery("r1"), incoming(reference = null, status = ParsedMessage.Status.REVIEW, signals = listOf("unexpected_structure")), now)
    ledger.commit(delivery("r2"), incoming(reference = "90000000005", status = ParsedMessage.Status.UNASSIGNED, signals = listOf("unregistered_destination")), now)
    val s = ledger.homeSummary(now)
    assertEquals(0L, s.todayTotalPiasters)
    assertEquals(2, s.reviewCount)
  }

  @Test
  fun twoThreadsCommittingTheSameDeliveryCreateOneTransaction() {
    val pool = Executors.newFixedThreadPool(4)
    val start = CountDownLatch(1)
    val futures = (1..4).map { pool.submit<CommitOutcome> { start.await(); ledger.commit(delivery("race"), incoming(), now) } }
    start.countDown()
    val outcomes = futures.map { it.get(10, TimeUnit.SECONDS) }
    pool.shutdown()
    assertEquals(1, outcomes.count { it is CommitOutcome.Recorded })
    assertEquals(1, ledger.homeSummary(now).todayCount)
  }

  @Test
  fun firstMessageConfirmationOnlyForFingerprintHeldItems() {
    val held = ledger.commit(delivery("f1"), incoming(status = ParsedMessage.Status.REVIEW, signals = listOf("fingerprint_unconfirmed")), now) as CommitOutcome.Recorded
    val other = ledger.commit(delivery("f2"), incoming(reference = "90000000009", status = ParsedMessage.Status.REVIEW, signals = listOf("invalid_reference")), now) as CommitOutcome.Recorded
    assertFalse(ledger.confirmFirstMessage(other.txnId, now))
    assertTrue(ledger.confirmFirstMessage(held.txnId, now))
    val s = ledger.homeSummary(now)
    assertEquals(30000L, s.todayTotalPiasters)
    assertEquals("user_verified", s.latest.single().trust)
    assertTrue(ledger.listAccounts().single().fingerprintConfirmed)
  }

  @Test
  fun todayUsesTheCairoCalendarDay() {
    val yesterday = now - 24 * 60 * 60 * 1000L
    ledger.commit(delivery("old"), incoming(reference = "90000000010"), now)
    ledger.commit(delivery("older", yesterday), incoming(reference = "90000000011"), now)
    val s = ledger.homeSummary(now)
    assertEquals(30000L, s.todayTotalPiasters)
    assertEquals(2, s.latest.size)
  }

  @Test
  fun addTrackedAccountIsIdempotentAndValidates() {
    assertEquals(accountId, ledger.addTrackedAccount("banque_misr", "1234", now))
    assertThrows(IllegalArgumentException::class.java) { ledger.addTrackedAccount("banque_misr", "12a4", now) }
  }
}
