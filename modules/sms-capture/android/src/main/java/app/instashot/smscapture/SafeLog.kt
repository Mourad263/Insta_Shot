package app.instashot.smscapture

import android.util.Log

/**
 * The only logging entry point for capture, ledger and parser code (constitution IX). It accepts
 * fixed event codes and counts only, so SMS text, senders, names, references, account digits and
 * amounts cannot reach logcat. tools/check-logs.mjs fails the build on any other Log call.
 */
object SafeLog {
  enum class Event {
    SEALED,
    SEAL_NO_KEY,
    SEAL_FAILED,
    NON_BANK_DROPPED,
    SWEEP_STARTED,
    SWEEP_DONE,
    RECORD_OPEN_FAILED,
    PARSE_FAILED,
    LEDGER_LOCKED,
    WORKER_FAILED,
  }

  fun event(event: Event, count: Int? = null) {
    Log.i("InstaShot", if (count == null) event.name else "${event.name} n=$count")
  }
}
