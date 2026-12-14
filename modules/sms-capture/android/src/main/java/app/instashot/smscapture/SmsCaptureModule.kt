package app.instashot.smscapture

import android.Manifest
import android.content.pm.PackageManager
import androidx.core.content.ContextCompat
import app.instashot.parserhost.RulePacks
import app.instashot.securekeys.SecureKeys
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class SmsCaptureModule : Module() {
  private val context get() = appContext.reactContext ?: throw IllegalStateException("no_context")

  override fun definition() = ModuleDefinition {
    Name("InstaShotSmsCapture")

    /** Real capture state: permission, keys, pending inbox and bank enablement in this build. */
    AsyncFunction("getStatus") {
      val ctx = context
      val granted = ContextCompat.checkSelfPermission(ctx, Manifest.permission.RECEIVE_SMS) == PackageManager.PERMISSION_GRANTED
      // Creates the ingest key pair on first open so the receiver can seal from then on.
      val keysReady = SecureKeys.selfTest(ctx)
      mapOf(
        "permission" to if (granted) "granted" else "denied",
        "keysReady" to keysReady,
        "securityLevel" to SecureKeys.securityLevel().name.lowercase(),
        "pendingInbox" to Inbox.count(ctx),
        "bankEnabled" to RulePacks.isBankEnabled(ctx, "banque_misr"),
        "demoBuild" to RulePacks.isDemoBuild(ctx),
      )
    }

    /** App-open sweep (master document: sweeps on unlock, on schedule and on every app open). */
    AsyncFunction("requestSweep") {
      CaptureScheduler.processNow(context)
      CaptureScheduler.ensurePeriodic(context)
      true
    }
  }
}
