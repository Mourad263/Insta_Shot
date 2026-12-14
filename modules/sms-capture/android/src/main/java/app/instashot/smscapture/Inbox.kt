package app.instashot.smscapture

import android.content.Context
import android.os.UserManager
import app.instashot.securekeys.AtomicFiles
import app.instashot.securekeys.SecureKeys
import app.instashot.securekeys.Sealer
import java.io.File
import java.security.MessageDigest
import java.security.PrivateKey
import java.security.PublicKey
import org.json.JSONObject

/** A bank SMS as captured by the receiver, before any parsing. */
data class CapturedSms(
  val sender: String,
  val body: String,
  /** Timestamp from the SMS itself (service-centre time), used for the delivery key and "today". */
  val timestamp: Long,
  val serviceCentre: String?,
) {
  /** Master document, "Identity keys": sender + bank send time + body hash. */
  val deliveryKey: String
    get() = DeliveryKeys.of(sender, timestamp, body)

  fun toJson(): ByteArray = JSONObject()
    .put("v", 1)
    .put("sender", sender)
    .put("body", body)
    .put("timestamp", timestamp)
    .put("serviceCentre", serviceCentre ?: JSONObject.NULL)
    .toString()
    .toByteArray(Charsets.UTF_8)

  companion object {
    fun fromJson(bytes: ByteArray): CapturedSms {
      val o = JSONObject(String(bytes, Charsets.UTF_8))
      return CapturedSms(
        sender = o.getString("sender"),
        body = o.getString("body"),
        timestamp = o.getLong("timestamp"),
        serviceCentre = if (o.isNull("serviceCentre")) null else o.getString("serviceCentre"),
      )
    }
  }
}

object DeliveryKeys {
  fun of(sender: String, timestamp: Long, body: String): String {
    val bodyHash = sha256Hex(body.toByteArray(Charsets.UTF_8))
    return sha256Hex("$sender\n$timestamp\n$bodyHash".toByteArray(Charsets.UTF_8))
  }

  private fun sha256Hex(bytes: ByteArray): String =
    MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it) }
}

/**
 * Durable journal of sealed records. Credential-protected storage normally; device-protected storage
 * before the first unlock after boot. One file per delivery key; written atomically and fsynced.
 */
object Inbox {
  private const val DIR = "inbox"
  private const val SUFFIX = ".sealed"

  fun isUserUnlocked(context: Context): Boolean =
    context.getSystemService(UserManager::class.java)?.isUserUnlocked ?: true

  private fun credentialDir(context: Context) = File(context.applicationContext.filesDir, DIR)
  private fun deviceDir(context: Context) = File(SecureKeys.deviceProtected(context).filesDir, DIR)

  /** Seal and persist. Returns false only if no ingest public key exists yet (setup not done). */
  fun seal(context: Context, sms: CapturedSms, publicKey: PublicKey? = SecureKeys.ingestPublicKey(context)): Boolean {
    if (publicKey == null) return false
    val key = sms.deliveryKey
    val dir = if (isUserUnlocked(context)) credentialDir(context) else deviceDir(context)
    val target = File(dir, key + SUFFIX)
    if (target.exists()) return true // duplicate broadcast of the same delivery
    AtomicFiles.write(target, Sealer.seal(publicKey, sms.toJson(), key.toByteArray(Charsets.UTF_8)))
    return true
  }

  /** All sealed records, oldest first, from both storage areas. Call after first unlock. */
  fun list(context: Context): List<File> =
    listOf(credentialDir(context), deviceDir(context))
      .flatMap { it.listFiles { f -> f.isFile && f.name.endsWith(SUFFIX) }?.toList() ?: emptyList() }
      .sortedBy { it.lastModified() }

  fun count(context: Context): Int = if (isUserUnlocked(context)) list(context).size else 0

  fun deliveryKeyOf(file: File): String = file.name.removeSuffix(SUFFIX)

  fun open(file: File, privateKey: PrivateKey): CapturedSms =
    CapturedSms.fromJson(Sealer.open(privateKey, file.readBytes(), deliveryKeyOf(file).toByteArray(Charsets.UTF_8)))
}
