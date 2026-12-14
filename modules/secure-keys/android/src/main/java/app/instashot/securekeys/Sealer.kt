package app.instashot.securekeys

import java.nio.ByteBuffer
import java.security.PrivateKey
import java.security.PublicKey
import java.security.SecureRandom
import java.security.spec.MGF1ParameterSpec
import javax.crypto.Cipher
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.OAEPParameterSpec
import javax.crypto.spec.PSource
import javax.crypto.spec.SecretKeySpec

class SealedRecordException(code: String) : Exception(code)

/**
 * Public-key sealing of captured messages (master document, "Lifecycle of one message").
 *
 * Format: "IS1" | u16 wrappedKeyLength | RSA-OAEP(wrapped AES key) | 12-byte IV | AES-256-GCM(ciphertext + tag)
 * The associated data (the delivery key) binds a record to its file name.
 *
 * RSA-OAEP uses SHA-256 with MGF1-SHA1: the combination Android Keystore supports for decryption on API 26.
 */
object Sealer {
  private val MAGIC = byteArrayOf('I'.code.toByte(), 'S'.code.toByte(), '1'.code.toByte())
  private const val RSA_TRANSFORMATION = "RSA/ECB/OAEPWithSHA-256AndMGF1Padding"
  private const val GCM_TRANSFORMATION = "AES/GCM/NoPadding"
  private const val IV_BYTES = 12
  private const val TAG_BITS = 128
  private val OAEP_SPEC = OAEPParameterSpec("SHA-256", "MGF1", MGF1ParameterSpec.SHA1, PSource.PSpecified.DEFAULT)

  fun seal(publicKey: PublicKey, plaintext: ByteArray, aad: ByteArray, random: SecureRandom = SecureRandom()): ByteArray {
    val aesKey = ByteArray(32).also(random::nextBytes)
    val iv = ByteArray(IV_BYTES).also(random::nextBytes)
    try {
      val gcm = Cipher.getInstance(GCM_TRANSFORMATION)
      gcm.init(Cipher.ENCRYPT_MODE, SecretKeySpec(aesKey, "AES"), GCMParameterSpec(TAG_BITS, iv))
      gcm.updateAAD(aad)
      val ciphertext = gcm.doFinal(plaintext)

      val rsa = Cipher.getInstance(RSA_TRANSFORMATION)
      rsa.init(Cipher.ENCRYPT_MODE, publicKey, OAEP_SPEC)
      val wrapped = rsa.doFinal(aesKey)

      return ByteBuffer.allocate(MAGIC.size + 2 + wrapped.size + IV_BYTES + ciphertext.size)
        .put(MAGIC)
        .putShort(wrapped.size.toShort())
        .put(wrapped)
        .put(iv)
        .put(ciphertext)
        .array()
    } finally {
      aesKey.fill(0)
    }
  }

  fun open(privateKey: PrivateKey, sealed: ByteArray, aad: ByteArray): ByteArray {
    val buffer = ByteBuffer.wrap(sealed)
    if (sealed.size < MAGIC.size + 2) throw SealedRecordException("truncated")
    val magic = ByteArray(MAGIC.size).also { buffer.get(it) }
    if (!magic.contentEquals(MAGIC)) throw SealedRecordException("bad_magic")
    val wrappedLength = buffer.short.toInt() and 0xFFFF
    if (wrappedLength == 0 || buffer.remaining() < wrappedLength + IV_BYTES + TAG_BITS / 8) {
      throw SealedRecordException("truncated")
    }
    val wrapped = ByteArray(wrappedLength).also { buffer.get(it) }
    val iv = ByteArray(IV_BYTES).also { buffer.get(it) }
    val ciphertext = ByteArray(buffer.remaining()).also { buffer.get(it) }

    val rsa = Cipher.getInstance(RSA_TRANSFORMATION)
    rsa.init(Cipher.DECRYPT_MODE, privateKey, OAEP_SPEC)
    val aesKey = rsa.doFinal(wrapped)
    try {
      val gcm = Cipher.getInstance(GCM_TRANSFORMATION)
      gcm.init(Cipher.DECRYPT_MODE, SecretKeySpec(aesKey, "AES"), GCMParameterSpec(TAG_BITS, iv))
      gcm.updateAAD(aad)
      return gcm.doFinal(ciphertext)
    } finally {
      aesKey.fill(0)
    }
  }
}
