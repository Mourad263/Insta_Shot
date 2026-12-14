package app.instashot.parserhost

import android.content.Context
import java.io.FileNotFoundException
import java.security.MessageDigest
import org.json.JSONArray
import org.json.JSONObject

/** Rule packs and parser bundle shipped as assets, plus the debug-only development overlay. */
data class ParserAssets(
  val bundle: ByteArray,
  val bundleHash: String,
  val rulePacks: JSONArray,
  val enabledBankIds: List<String>,
  val demoBuild: Boolean,
)

object RulePacks {
  const val BUNDLE_ASSET = "instashot/parser-core.bundle.js"
  val RULE_PACK_ASSETS = listOf("instashot/rulepacks/banque-misr.json")

  /** Present only in debug builds (modules/sms-capture/android/src/debug/assets). */
  const val DEV_OVERLAY_ASSET = "instashot/rulepack-dev-overlay.json"

  private class Packs(val merged: JSONArray, val enabled: List<String>, val demoBuild: Boolean, val senderIds: Set<String>)

  @Volatile private var cachedPacks: Packs? = null
  @Volatile private var cached: ParserAssets? = null

  private fun packs(context: Context): Packs {
    cachedPacks?.let { return it }
    val assets = context.applicationContext.assets
    val packs = JSONArray(RULE_PACK_ASSETS.map { path -> JSONObject(assets.open(path).use { String(it.readBytes(), Charsets.UTF_8) }) })
    val overlay = try {
      JSONObject(assets.open(DEV_OVERLAY_ASSET).use { String(it.readBytes(), Charsets.UTF_8) })
    } catch (e: FileNotFoundException) {
      null
    }
    val (merged, enabled) = applyOverlay(packs, overlay)
    return Packs(merged, enabled, overlay != null, senderIdsOf(merged)).also { cachedPacks = it }
  }

  fun load(context: Context): ParserAssets {
    cached?.let { return it }
    val p = packs(context)
    val bundle = context.applicationContext.assets.open(BUNDLE_ASSET).use { it.readBytes() }
    return ParserAssets(bundle, sha256(bundle), p.merged, p.enabled, p.demoBuild).also { cached = it }
  }

  /** Lower-cased bank sender IDs. Assets are readable before first unlock, so the receiver can filter. */
  fun bankSenderIds(context: Context): Set<String> = packs(context).senderIds

  fun isBankEnabled(context: Context, bankId: String): Boolean = bankId in packs(context).enabled

  fun isDemoBuild(context: Context): Boolean = packs(context).demoBuild

  fun senderIdsOf(packs: JSONArray): Set<String> = buildSet {
    for (i in 0 until packs.length()) {
      val ids = packs.getJSONObject(i).getJSONArray("senderIds")
      for (j in 0 until ids.length()) add(ids.getString(j).trim().lowercase())
    }
  }

  /**
   * Banks are enabled for automatic recording when their pack says productionEnabled. A development
   * overlay may add demo sender IDs and enable a bank for development; it exists only in debug builds.
   */
  fun applyOverlay(packs: JSONArray, overlay: JSONObject?): Pair<JSONArray, List<String>> {
    val merged = JSONArray()
    val enabled = mutableListOf<String>()
    for (i in 0 until packs.length()) {
      val pack = JSONObject(packs.getJSONObject(i).toString())
      val bankId = pack.getString("bankId")
      val dev = overlay?.optJSONObject(bankId)
      if (dev != null) {
        val senders = pack.getJSONArray("senderIds")
        val extra = dev.optJSONArray("extraSenderIds") ?: JSONArray()
        for (j in 0 until extra.length()) senders.put(extra.getString(j))
      }
      if (pack.optBoolean("productionEnabled", false) || dev?.optBoolean("enabledForDevelopment", false) == true) {
        enabled += bankId
      }
      merged.put(pack)
    }
    return merged to enabled
  }

  fun sha256(bytes: ByteArray): String =
    MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it) }
}
