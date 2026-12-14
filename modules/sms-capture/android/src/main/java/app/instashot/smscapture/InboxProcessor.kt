package app.instashot.smscapture

import android.content.Context
import app.instashot.ledger.AccountRow
import app.instashot.ledger.Delivery
import app.instashot.ledger.Ledger
import app.instashot.parserhost.ParserHost
import app.instashot.securekeys.SecureKeys
import org.json.JSONArray
import org.json.JSONObject

/**
 * One sweep over the sealed inbox (master document, "Lifecycle of one message", steps 3–5):
 * open → parse in standalone Hermes → commit in one transaction → delete the file only afterwards.
 * Crash at any point leaves the file; the next sweep finds the committed delivery key and only deletes.
 */
object InboxProcessor {
  data class Summary(val processed: Int, val remaining: Int)

  @Synchronized
  fun sweep(context: Context): Summary {
    val files = Inbox.list(context)
    if (files.isEmpty()) return Summary(0, 0)
    SafeLog.event(SafeLog.Event.SWEEP_STARTED, files.size)
    val ledger = Ledger.get(context) // throws LedgerUnavailableException before first unlock
    val privateKey = SecureKeys.ingestPrivateKey()
    var processed = 0
    var remaining = 0
    ParserHost.open(context).use { host ->
      for (file in files) {
        val deliveryKey = Inbox.deliveryKeyOf(file)
        if (ledger.isDeliveryProcessed(deliveryKey)) {
          file.delete() // committed earlier, file deletion failed or crashed before it
          continue
        }
        val sms = try {
          Inbox.open(file, privateKey)
        } catch (e: Exception) {
          SafeLog.event(SafeLog.Event.RECORD_OPEN_FAILED)
          remaining++
          continue
        }
        val parsed = try {
          val (accounts, fingerprints) = ledger.parseContext()
          ParsedMapper.from(host.parse(sms.sender, sms.body, sms.timestamp, accountsJson(accounts), fingerprintsJson(fingerprints)))
        } catch (e: Exception) {
          SafeLog.event(SafeLog.Event.PARSE_FAILED)
          remaining++
          continue
        }
        ledger.commit(Delivery(deliveryKey, sms.sender, sms.body, sms.timestamp, host.bundleHash), parsed)
        file.delete()
        processed++
      }
    }
    SafeLog.event(SafeLog.Event.SWEEP_DONE, processed)
    return Summary(processed, remaining)
  }

  private fun accountsJson(accounts: List<AccountRow>): JSONArray = JSONArray(
    accounts.map {
      JSONObject()
        .put("id", it.id)
        .put("bankId", it.bankId)
        .put("tracked", it.monitored) // paused or ignored accounts are not recorded automatically
        .put("identifiers", JSONArray(it.identifiers.map { id -> JSONObject().put("kind", id.kind).put("value", id.value) }))
    },
  )

  private fun fingerprintsJson(fingerprints: List<Map<String, String>>): JSONArray =
    JSONArray(fingerprints.map { JSONObject(it) })
}
