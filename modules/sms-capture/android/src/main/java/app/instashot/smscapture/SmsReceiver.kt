package app.instashot.smscapture

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony
import app.instashot.parserhost.RulePacks

/**
 * Manifest receiver for SMS_RECEIVED (master document, "Bank SMS on Android"). Direct Boot aware.
 * Order of work: rebuild multipart → drop non-bank senders in memory → seal and persist → schedule.
 * Nothing is parsed here; the original SMS is never modified (no WRITE_SMS).
 */
class SmsReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
    val parts = Telephony.Sms.Intents.getMessagesFromIntent(intent)?.filterNotNull().orEmpty()
    if (parts.isEmpty()) return
    val sender = parts[0].originatingAddress?.trim().orEmpty()
    if (sender.isEmpty() || sender.lowercase() !in RulePacks.bankSenderIds(context)) {
      SafeLog.event(SafeLog.Event.NON_BANK_DROPPED)
      return
    }
    val sms = CapturedSms(
      sender = sender,
      body = parts.joinToString("") { it.messageBody.orEmpty() },
      timestamp = parts[0].timestampMillis,
      serviceCentre = parts[0].serviceCenterAddress,
    )
    try {
      if (!Inbox.seal(context, sms)) {
        SafeLog.event(SafeLog.Event.SEAL_NO_KEY)
        return
      }
      SafeLog.event(SafeLog.Event.SEALED)
    } catch (e: Exception) {
      SafeLog.event(SafeLog.Event.SEAL_FAILED)
      return
    }
    // WorkManager lives in credential storage; before first unlock the boot/unlock receiver schedules.
    if (Inbox.isUserUnlocked(context)) CaptureScheduler.processNow(context)
  }
}

/** First unlock after boot (BOOT_COMPLETED is sent once credential storage is available). */
class UnlockReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    when (intent.action) {
      Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_USER_UNLOCKED, Intent.ACTION_MY_PACKAGE_REPLACED -> {
        CaptureScheduler.processNow(context)
        CaptureScheduler.ensurePeriodic(context)
      }
    }
  }
}
