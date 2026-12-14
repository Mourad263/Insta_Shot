package app.instashot.smscapture

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import androidx.core.app.NotificationCompat
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.ForegroundInfo
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.OutOfQuotaPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import app.instashot.ledger.LedgerUnavailableException
import java.util.concurrent.TimeUnit

class InboxWorker(context: Context, params: WorkerParameters) : Worker(context, params) {
  override fun doWork(): Result = try {
    val summary = InboxProcessor.sweep(applicationContext)
    if (summary.remaining > 0 && runAttemptCount < MAX_ATTEMPTS) Result.retry() else Result.success()
  } catch (e: LedgerUnavailableException) {
    SafeLog.event(SafeLog.Event.LEDGER_LOCKED)
    Result.retry()
  } catch (e: Exception) {
    SafeLog.event(SafeLog.Event.WORKER_FAILED)
    if (runAttemptCount < MAX_ATTEMPTS) Result.retry() else Result.failure()
  }

  /** Below API 31 expedited work runs as a short foreground service; the notice has no details. */
  override fun getForegroundInfo(): ForegroundInfo {
    val manager = applicationContext.getSystemService(NotificationManager::class.java)
    if (manager != null && manager.getNotificationChannel(CHANNEL) == null) {
      manager.createNotificationChannel(NotificationChannel(CHANNEL, "Insta Shot", NotificationManager.IMPORTANCE_MIN))
    }
    val notification = NotificationCompat.Builder(applicationContext, CHANNEL)
      .setSmallIcon(android.R.drawable.stat_notify_sync)
      .setContentTitle("Insta Shot")
      .setPriority(NotificationCompat.PRIORITY_MIN)
      .setVisibility(NotificationCompat.VISIBILITY_SECRET)
      .build()
    return ForegroundInfo(NOTIFICATION_ID, notification)
  }

  private companion object {
    const val CHANNEL = "instashot.capture"
    const val NOTIFICATION_ID = 4101
    const val MAX_ATTEMPTS = 5
  }
}

object CaptureScheduler {
  private const val NOW = "instashot.inbox.now"
  private const val PERIODIC = "instashot.inbox.periodic"

  /** Expedited sweep within seconds; falls back to normal work when the expedited quota is spent. */
  fun processNow(context: Context) {
    val request = OneTimeWorkRequestBuilder<InboxWorker>()
      .setExpedited(OutOfQuotaPolicy.RUN_AS_NON_EXPEDITED_WORK_REQUEST)
      .build()
    WorkManager.getInstance(context).enqueueUniqueWork(NOW, ExistingWorkPolicy.APPEND_OR_REPLACE, request)
  }

  /** Safety-net sweep every 15 minutes (WorkManager minimum). */
  fun ensurePeriodic(context: Context) {
    val request = PeriodicWorkRequestBuilder<InboxWorker>(15, TimeUnit.MINUTES).build()
    WorkManager.getInstance(context).enqueueUniquePeriodicWork(PERIODIC, ExistingPeriodicWorkPolicy.KEEP, request)
  }
}
