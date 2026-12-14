package app.instashot.securekeys

import android.content.Context
import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyInfo
import android.security.keystore.KeyProperties
import java.io.File
import java.security.KeyFactory
import java.security.KeyPairGenerator
import java.security.KeyStore
import java.security.PrivateKey
import java.security.PublicKey
import java.security.SecureRandom
import java.security.spec.X509EncodedKeySpec
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

class KeyUnavailableException(code: String) : Exception(code)

enum class SecurityLevel { HARDWARE, SOFTWARE, UNKNOWN }

/**
 * Keys from the master document "Encrypted storage and background processing":
 * - ingest key pair: Keystore RSA-2048 (OAEP), non-exportable private key, no user-authentication flag,
 *   usable after first unlock; public key copied to device-protected storage so the receiver can seal
 *   before first unlock.
 * - database key: 32 random bytes wrapped by a non-exportable Keystore AES-256-GCM key, stored in
 *   credential-protected storage (usable after first unlock).
 */
object SecureKeys {
  private const val KEYSTORE = "AndroidKeyStore"
  private const val INGEST_ALIAS = "instashot.ingest.rsa.v1"
  private const val DB_WRAP_ALIAS = "instashot.db.wrap.v1"
  private const val PUBLIC_KEY_FILE = "keys/ingest_public.der"
  private const val DB_KEY_FILE = "keys/db_key.wrapped"

  private fun keyStore(): KeyStore = KeyStore.getInstance(KEYSTORE).apply { load(null) }

  /** Device-protected context: readable before the first unlock after boot. */
  fun deviceProtected(context: Context): Context =
    context.applicationContext.createDeviceProtectedStorageContext()

  /** Create the ingest key pair once and publish its public key. Requires first unlock. */
  @Synchronized
  fun ensureIngestKeyPair(context: Context): PublicKey {
    val ks = keyStore()
    if (!ks.containsAlias(INGEST_ALIAS)) {
      val generator = KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_RSA, KEYSTORE)
      generator.initialize(
        KeyGenParameterSpec.Builder(INGEST_ALIAS, KeyProperties.PURPOSE_DECRYPT)
          .setKeySize(2048)
          .setDigests(KeyProperties.DIGEST_SHA256)
          .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_RSA_OAEP)
          .setUserAuthenticationRequired(false)
          .build(),
      )
      generator.generateKeyPair()
    }
    val publicKey = ks.getCertificate(INGEST_ALIAS)?.publicKey ?: throw KeyUnavailableException("ingest_public_missing")
    val file = File(deviceProtected(context).filesDir, PUBLIC_KEY_FILE)
    if (!file.exists() || !file.readBytes().contentEquals(publicKey.encoded)) {
      AtomicFiles.write(file, publicKey.encoded)
    }
    return publicKey
  }

  /** Public key for sealing. Works before first unlock (device-protected copy). Null until set up. */
  fun ingestPublicKey(context: Context): PublicKey? {
    val file = File(deviceProtected(context).filesDir, PUBLIC_KEY_FILE)
    if (!file.exists()) return null
    return KeyFactory.getInstance("RSA").generatePublic(X509EncodedKeySpec(file.readBytes()))
  }

  fun ingestPrivateKey(): PrivateKey =
    keyStore().getKey(INGEST_ALIAS, null) as? PrivateKey ?: throw KeyUnavailableException("ingest_private_missing")

  /**
   * The SQLCipher raw key. Created on first use only when no database exists yet; if a database exists
   * but its wrapped key or Keystore key is gone, this throws instead of silently creating a new ledger.
   */
  @Synchronized
  fun databaseKey(context: Context, databaseExists: Boolean): ByteArray {
    val file = File(context.applicationContext.filesDir, DB_KEY_FILE)
    val ks = keyStore()
    if (file.exists()) {
      val wrapKey = ks.getKey(DB_WRAP_ALIAS, null) as? SecretKey ?: throw KeyUnavailableException("db_wrap_missing")
      val data = file.readBytes()
      if (data.size <= 12) throw KeyUnavailableException("db_key_corrupt")
      val cipher = Cipher.getInstance("AES/GCM/NoPadding")
      cipher.init(Cipher.DECRYPT_MODE, wrapKey, GCMParameterSpec(128, data.copyOfRange(0, 12)))
      return cipher.doFinal(data, 12, data.size - 12)
    }
    if (databaseExists) throw KeyUnavailableException("db_key_missing")

    if (!ks.containsAlias(DB_WRAP_ALIAS)) {
      val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE)
      generator.init(
        KeyGenParameterSpec.Builder(DB_WRAP_ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
          .setKeySize(256)
          .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
          .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
          .setUserAuthenticationRequired(false)
          .build(),
      )
      generator.generateKey()
    }
    val wrapKey = ks.getKey(DB_WRAP_ALIAS, null) as SecretKey
    val rawKey = ByteArray(32).also(SecureRandom()::nextBytes)
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.ENCRYPT_MODE, wrapKey)
    AtomicFiles.write(file, cipher.iv + cipher.doFinal(rawKey))
    return rawKey
  }

  /** Round trip through the real Keystore keys; automatic import stays off if this fails. */
  fun selfTest(context: Context): Boolean = try {
    val publicKey = ensureIngestKeyPair(context)
    val probe = ByteArray(32).also(SecureRandom()::nextBytes)
    val aad = "self-test".toByteArray()
    Sealer.open(ingestPrivateKey(), Sealer.seal(publicKey, probe, aad), aad).contentEquals(probe)
  } catch (e: Exception) {
    false
  }

  fun securityLevel(): SecurityLevel = try {
    val key = keyStore().getKey(INGEST_ALIAS, null) as? PrivateKey
    if (key == null) {
      SecurityLevel.UNKNOWN
    } else {
      val info = KeyFactory.getInstance(key.algorithm, KEYSTORE).getKeySpec(key, KeyInfo::class.java)
      levelOf(info)
    }
  } catch (e: Exception) {
    SecurityLevel.UNKNOWN
  }

  @Suppress("DEPRECATION")
  private fun levelOf(info: KeyInfo): SecurityLevel =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      when (info.securityLevel) {
        KeyProperties.SECURITY_LEVEL_TRUSTED_ENVIRONMENT, KeyProperties.SECURITY_LEVEL_STRONGBOX -> SecurityLevel.HARDWARE
        KeyProperties.SECURITY_LEVEL_SOFTWARE -> SecurityLevel.SOFTWARE
        else -> SecurityLevel.UNKNOWN
      }
    } else {
      if (info.isInsideSecureHardware) SecurityLevel.HARDWARE else SecurityLevel.SOFTWARE
    }
}
