package app.instashot.parserhost

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/**
 * Runs the shared TypeScript parser in a standalone Hermes runtime. Builds the request from a message,
 * the rule packs and the ledger context (contracts/parser-io.md) and returns the parsed JSON result.
 */
class ParserHost private constructor(private val assets: ParserAssets) : AutoCloseable {
  private val session = HermesSession(assets.bundle)

  val bundleHash: String get() = assets.bundleHash
  val enabledBankIds: List<String> get() = assets.enabledBankIds

  fun parse(sender: String, body: String, receivedAt: Long, accounts: JSONArray, fingerprints: JSONArray): JSONObject {
    val request = JSONObject()
      .put("message", JSONObject().put("sender", sender).put("body", body).put("receivedAt", receivedAt))
      .put("rulePacks", assets.rulePacks)
      .put(
        "context",
        JSONObject()
          .put("enabledBankIds", JSONArray(assets.enabledBankIds))
          .put("accounts", accounts)
          .put("fingerprints", fingerprints),
      )
    val result = JSONObject(session.parse(request.toString()))
    if (!result.optBoolean("ok", false)) throw ParserHostException(result.optString("error", "parse_failed"))
    return result
  }

  /** Raw JSON-in/JSON-out call, used by the engine-parity test. */
  fun parseRaw(inputJson: String): String = session.parse(inputJson)

  override fun close() = session.close()

  companion object {
    fun open(context: Context): ParserHost = ParserHost(RulePacks.load(context))
  }
}
