package app.instashot.securekeys

import java.security.KeyPairGenerator
import javax.crypto.AEADBadTagException
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Test

class SealerTest {
  private val keyPair = KeyPairGenerator.getInstance("RSA").apply { initialize(2048) }.generateKeyPair()
  private val otherPair = KeyPairGenerator.getInstance("RSA").apply { initialize(2048) }.generateKeyPair()
  private val plaintext = "تم إضافة تحويل لحظي — synthetic".toByteArray(Charsets.UTF_8)
  private val aad = "delivery-key".toByteArray()

  @Test
  fun roundTrip() {
    val sealed = Sealer.seal(keyPair.public, plaintext, aad)
    assertArrayEquals(plaintext, Sealer.open(keyPair.private, sealed, aad))
  }

  @Test
  fun sealedBytesDoNotContainThePlaintext() {
    val sealed = Sealer.seal(keyPair.public, plaintext, aad)
    assertFalse(String(sealed, Charsets.ISO_8859_1).contains(String(plaintext, Charsets.ISO_8859_1)))
  }

  @Test
  fun wrongPrivateKeyCannotOpen() {
    val sealed = Sealer.seal(keyPair.public, plaintext, aad)
    assertThrows(Exception::class.java) { Sealer.open(otherPair.private, sealed, aad) }
  }

  @Test
  fun tamperedCiphertextIsRejected() {
    val sealed = Sealer.seal(keyPair.public, plaintext, aad)
    sealed[sealed.size - 1] = (sealed[sealed.size - 1].toInt() xor 1).toByte()
    assertThrows(AEADBadTagException::class.java) { Sealer.open(keyPair.private, sealed, aad) }
  }

  @Test
  fun recordIsBoundToItsDeliveryKey() {
    val sealed = Sealer.seal(keyPair.public, plaintext, aad)
    assertThrows(AEADBadTagException::class.java) { Sealer.open(keyPair.private, sealed, "other".toByteArray()) }
  }

  @Test
  fun truncatedOrForeignDataIsRejected() {
    assertThrows(SealedRecordException::class.java) { Sealer.open(keyPair.private, byteArrayOf(1, 2), aad) }
    assertThrows(SealedRecordException::class.java) { Sealer.open(keyPair.private, ByteArray(400), aad) }
  }

  @Test
  fun publicKeyAloneCannotOpen() {
    // Only the private key unwraps the AES key; the public key cannot be used for RSA-OAEP decryption.
    val sealed = Sealer.seal(keyPair.public, plaintext, aad)
    val cipher = javax.crypto.Cipher.getInstance("RSA/ECB/OAEPWithSHA-256AndMGF1Padding")
    assertThrows(Exception::class.java) {
      cipher.init(javax.crypto.Cipher.DECRYPT_MODE, keyPair.public)
      cipher.doFinal(sealed.copyOfRange(5, 5 + 256))
    }
  }
}
