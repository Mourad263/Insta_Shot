package app.instashot.parserhost

import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith

/**
 * Engine parity (constitution VII): every synthetic fixture parsed by standalone Hermes on the device
 * must give the expected classification, the same expectations the Node corpus test checks.
 */
@RunWith(AndroidJUnit4::class)
class ParserHostParityTest {
  private val context = InstrumentationRegistry.getInstrumentation().targetContext
  private val testAssets = InstrumentationRegistry.getInstrumentation().context.assets

  @Test
  fun allFixturesMatchExpectedResults() {
    val corpus = JSONObject(testAssets.open("instashot/fixtures/banque-misr.synthetic.json").use { String(it.readBytes(), Charsets.UTF_8) })
    val pack = JSONObject(context.assets.open("instashot/rulepacks/banque-misr.json").use { String(it.readBytes(), Charsets.UTF_8) })
    ParserHost.open(context).use { host ->
      val fixtures = corpus.getJSONArray("fixtures")
      for (i in 0 until fixtures.length()) {
        val f = fixtures.getJSONObject(i)
        val input = JSONObject()
          .put("message", JSONObject().put("sender", f.getString("sender")).put("body", f.getString("body")).put("receivedAt", 0))
          .put("rulePacks", JSONArray().put(pack))
          .put("context", corpus.getJSONObject("context"))
        val out = JSONObject(host.parseRaw(input.toString()))
        val expected = f.getJSONObject("expected")
        val id = f.getString("id")
        assertEquals(id, expected.getString("messageType"), out.getString("messageType"))
        assertEquals(id, expected.getString("action"), out.getJSONObject("decision").getString("action"))
        if (expected.has("status")) assertEquals(id, expected.getString("status"), out.getJSONObject("decision").getString("status"))
        assertEquals(id, expected.getJSONArray("signals").toString(), out.getJSONArray("signals").toString())
        val fields = expected.optJSONObject("fields") ?: JSONObject()
        for (key in fields.keys()) {
          assertEquals("$id.$key", fields.get(key).toString(), out.getJSONObject("fields").get(key).toString())
        }
      }
    }
  }

  @Test
  fun badInputNeverThrows() {
    ParserHost.open(context).use { host ->
      assertEquals("invalid_input", JSONObject(host.parseRaw("not json")).getString("error"))
    }
  }
}
