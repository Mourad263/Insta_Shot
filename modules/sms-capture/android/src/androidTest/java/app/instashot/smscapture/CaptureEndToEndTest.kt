package app.instashot.smscapture

import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import app.instashot.ledger.Ledger
import app.instashot.securekeys.SecureKeys
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

/**
 * Seal → sweep (standalone Hermes parser) → SQLCipher commit, with the real keys and the owner's
 * synthetic set. Receiver delivery itself is exercised by tools/emulator-demo.mjs (emulator SMS).
 */
@RunWith(AndroidJUnit4::class)
class CaptureEndToEndTest {
  private val context = InstrumentationRegistry.getInstrumentation().targetContext
  private val corpus = JSONObject(
    InstrumentationRegistry.getInstrumentation().context.assets
      .open("instashot/fixtures/banque-misr.synthetic.json").use { String(it.readBytes(), Charsets.UTF_8) },
  )

  private fun body(id: String): String {
    val fixtures = corpus.getJSONArray("fixtures")
    for (i in 0 until fixtures.length()) if (fixtures.getJSONObject(i).getString("id") == id) return fixtures.getJSONObject(i).getString("body")
    error(id)
  }

  @Before
  fun setUp() {
    // Fresh ledger for this test process.
    context.deleteDatabase(Ledger.DATABASE_NAME)
    assertTrue(SecureKeys.selfTest(context))
    val ledger = Ledger.get(context)
    val accountId = ledger.addTrackedAccount("banque_misr", "1234")
    ledger.confirmFingerprint("banque_misr", accountId, "BanqueMisr", "bm.instapay.credit.ar.v1")
  }

  @Test
  fun ownerSetIsOneTransferOfThreeHundredIncludingReplays() {
    val now = System.currentTimeMillis()
    val set = listOf("incoming_300", "outgoing_42", "card_purchase_100").mapIndexed { i, id ->
      CapturedSms("BanqueMisr", body(id), now + i, null)
    }
    set.forEach { assertTrue(Inbox.seal(context, it)) }
    InboxProcessor.sweep(context)
    var counts = Ledger.get(context).counts()
    assertEquals(1, counts.confirmed)
    assertEquals(30000L, counts.todayTotalPiasters)
    assertEquals(0, Inbox.count(context))

    // Exact replay of the same deliveries (same delivery keys).
    set.forEach { Inbox.seal(context, it) }
    InboxProcessor.sweep(context)
    // Same transfer re-sent later (new delivery key, same bank reference).
    Inbox.seal(context, CapturedSms("BanqueMisr", body("incoming_300"), now + 60_000, null))
    InboxProcessor.sweep(context)

    counts = Ledger.get(context).counts()
    assertEquals(1, counts.confirmed)
    assertEquals(30000L, counts.todayTotalPiasters)

    // Unknown suffix and joined messages go to review and leave the total unchanged.
    Inbox.seal(context, CapturedSms("BanqueMisr", body("incoming_unknown_suffix"), now + 120_000, null))
    Inbox.seal(context, CapturedSms("BanqueMisr", body("incoming_joined_two"), now + 180_000, null))
    InboxProcessor.sweep(context)
    counts = Ledger.get(context).counts()
    assertEquals(2, counts.review)
    assertEquals(30000L, counts.todayTotalPiasters)
  }
}
