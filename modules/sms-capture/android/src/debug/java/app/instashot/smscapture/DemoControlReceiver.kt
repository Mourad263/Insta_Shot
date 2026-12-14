package app.instashot.smscapture

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import app.instashot.ledger.Ledger
import app.instashot.securekeys.SecureKeys

/**
 * DEBUG BUILDS ONLY (src/debug). Lets tools/emulator-demo.mjs do the merchant's one-time setup for the
 * synthetic demo sender and read ledger counts. It never inserts transactions: every transaction in the
 * demo comes from an SMS delivered through SmsReceiver.
 */
class DemoControlReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val pending = goAsync()
    Thread {
      try {
        pending.resultData = when (intent.action) {
          ACTION_SETUP -> setup(context)
          ACTION_STATUS -> status(context)
          else -> "error=unknown_action"
        }
      } catch (e: Exception) {
        pending.resultData = "error=${e.javaClass.simpleName}:${e.message}"
      } finally {
        pending.finish()
      }
    }.start()
  }

  private fun setup(context: Context): String {
    if (!SecureKeys.selfTest(context)) return "error=keys_unavailable"
    val ledger = Ledger.get(context)
    val accountId = ledger.addTrackedAccount(BANK_ID, DEMO_LAST4)
    ledger.confirmFingerprint(BANK_ID, accountId, DEMO_SENDER, TEMPLATE_ID)
    CaptureScheduler.ensurePeriodic(context)
    return "setup=ok account_last4=$DEMO_LAST4 sender=$DEMO_SENDER"
  }

  private fun status(context: Context): String {
    val c = Ledger.get(context).counts()
    return "confirmed=${c.confirmed} review=${c.review} ignored=${c.ignored} " +
      "today_total_piasters=${c.todayTotalPiasters} pending_inbox=${Inbox.count(context)}"
  }

  private companion object {
    const val ACTION_SETUP = "app.instashot.demo.SETUP"
    const val ACTION_STATUS = "app.instashot.demo.STATUS"
    const val BANK_ID = "banque_misr"
    const val DEMO_SENDER = "15550001001"
    const val DEMO_LAST4 = "1234"
    const val TEMPLATE_ID = "bm.instapay.credit.ar.v1"
  }
}
