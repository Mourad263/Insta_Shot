package app.instashot.smscapture

import app.instashot.ledger.ParsedMessage
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Test

class CaptureUnitTest {
  private val body = "تم إضافة تحويل لحظي لحسابكم رقم xxx1234 بمبلغ 300 جم"

  @Test
  fun deliveryKeyIsStableAndDependsOnSenderTimeAndBody() {
    val key = DeliveryKeys.of("BanqueMisr", 1000L, body)
    assertEquals(key, DeliveryKeys.of("BanqueMisr", 1000L, body))
    assertEquals(64, key.length)
    assertNotEquals(key, DeliveryKeys.of("BanqueMisr", 1001L, body))
    assertNotEquals(key, DeliveryKeys.of("CIB", 1000L, body))
    assertNotEquals(key, DeliveryKeys.of("BanqueMisr", 1000L, "$body "))
  }

  @Test
  fun deliveryKeyDoesNotContainMessageText() {
    val key = DeliveryKeys.of("BanqueMisr", 1000L, body)
    assertEquals(true, key.all { it in '0'..'9' || it in 'a'..'f' })
  }

  @Test
  fun capturedSmsRoundTripsThroughJsonIncludingArabicAndEmoji() {
    val sms = CapturedSms("BanqueMisr", "$body 🙂", 1_765_218_840_000L, null)
    assertEquals(sms, CapturedSms.fromJson(sms.toJson()))
    assertEquals(sms.deliveryKey, CapturedSms.fromJson(sms.toJson()).deliveryKey)
  }

  private fun parserOutput(action: String, status: String?, amount: Long?) = JSONObject(
    """
    {"ok":true,"parserVersion":"0.1.0","bankId":"banque_misr","rulePackVersion":"v","messageType":"incoming_transfer",
     "templateId":"bm.instapay.credit.ar.v1",
     "fields":{"amountPiasters":${amount ?: "null"},"currency":"EGP","destinationId":"1234","destinationKind":"account_suffix","reference":"90000000001",
               "counterpartyName":"أحمد","textDate":"2026-12-08","textTime":"20:34"},
     "missing":{},"signals":[],
     "decision":{"action":"$action","status":${status?.let { "\"$it\"" } ?: "null"},"accountId":"a1","ignoredKind":null}}
    """,
  )

  @Test
  fun mapsConfirmedRecord() {
    val p = ParsedMapper.from(parserOutput("record", "confirmed", 30000))
    assertEquals(ParsedMessage.Action.RECORD, p.action)
    assertEquals(ParsedMessage.Status.CONFIRMED, p.status)
    assertEquals(30000L, p.amountPiasters)
    assertEquals("90000000001", p.reference)
    assertEquals("a1", p.accountId)
  }

  @Test
  fun keepsMissingAmountAsNull() {
    val p = ParsedMapper.from(parserOutput("record", "review", null))
    assertNull(p.amountPiasters)
  }

  @Test
  fun rejectsUnknownActions() {
    assertThrows(IllegalArgumentException::class.java) { ParsedMapper.from(parserOutput("guess", null, 1)) }
  }
}
