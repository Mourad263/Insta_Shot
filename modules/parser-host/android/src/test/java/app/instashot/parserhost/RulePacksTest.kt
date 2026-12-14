package app.instashot.parserhost

import java.io.File
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class RulePacksTest {
  // Same files the Gradle build copies into the APK assets.
  private val repo = generateSequence(File("").absoluteFile) { it.parentFile }.first { File(it, "pnpm-workspace.yaml").exists() }
  private val pack = JSONObject(File(repo, "packages/bank-rules/rulepacks/banque-misr.json").readText())
  private val overlay = JSONObject(File(repo, "modules/sms-capture/android/src/debug/assets/instashot/rulepack-dev-overlay.json").readText())

  private fun senders(packs: JSONArray): List<String> {
    val ids = packs.getJSONObject(0).getJSONArray("senderIds")
    return List(ids.length()) { ids.getString(it) }
  }

  @Test
  fun releaseBuildWithoutOverlayHasNoDemoSenderAndNoEnabledBank() {
    val (merged, enabled) = RulePacks.applyOverlay(JSONArray().put(pack), null)
    assertEquals(listOf("BanqueMisr"), senders(merged))
    assertTrue(enabled.isEmpty())
  }

  @Test
  fun debugOverlayAddsDemoSenderAndEnablesForDevelopment() {
    val (merged, enabled) = RulePacks.applyOverlay(JSONArray().put(pack), overlay)
    assertEquals(listOf("BanqueMisr", "15550001001"), senders(merged))
    assertEquals(listOf("banque_misr"), enabled)
  }

  @Test
  fun overlayDoesNotMutateTheShippedPack() {
    RulePacks.applyOverlay(JSONArray().put(pack), overlay)
    assertFalse(senders(JSONArray().put(pack)).contains("15550001001"))
  }

  @Test
  fun sha256IsHex() {
    assertEquals("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855", RulePacks.sha256(ByteArray(0)))
  }
}
