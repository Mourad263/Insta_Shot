package app.instashot.smscapture

import app.instashot.ledger.ParsedMessage
import org.json.JSONObject

/** Maps the parser host's JSON result (contracts/parser-io.md) to the ledger's commit input. */
object ParsedMapper {
  fun from(result: JSONObject): ParsedMessage {
    val decision = result.getJSONObject("decision")
    val fields = result.getJSONObject("fields")
    val signals = result.getJSONArray("signals")
    return ParsedMessage(
      action = when (decision.getString("action")) {
        "record" -> ParsedMessage.Action.RECORD
        "ignore" -> ParsedMessage.Action.IGNORE
        "drop" -> ParsedMessage.Action.DROP
        else -> throw IllegalArgumentException("unknown_action")
      },
      status = when (decision.optNullableString("status")) {
        "confirmed" -> ParsedMessage.Status.CONFIRMED
        "review" -> ParsedMessage.Status.REVIEW
        "unassigned" -> ParsedMessage.Status.UNASSIGNED
        null -> null
        else -> throw IllegalArgumentException("unknown_status")
      },
      accountId = decision.optNullableString("accountId"),
      ignoredKind = decision.optNullableString("ignoredKind"),
      bankId = result.optNullableString("bankId"),
      messageType = result.getString("messageType"),
      templateId = result.optNullableString("templateId"),
      rulePackVersion = result.optNullableString("rulePackVersion"),
      amountPiasters = if (fields.isNull("amountPiasters")) null else fields.getLong("amountPiasters"),
      reference = fields.optNullableString("reference"),
      counterpartyName = fields.optNullableString("counterpartyName"),
      destinationId = fields.optNullableString("destinationId"),
      destinationKind = fields.optNullableString("destinationKind"),
      signals = List(signals.length()) { signals.getString(it) },
      fieldsJson = JSONObject().put("fields", fields).put("missing", result.optJSONObject("missing") ?: JSONObject()).toString(),
    )
  }

  private fun JSONObject.optNullableString(key: String): String? = if (!has(key) || isNull(key)) null else getString(key)
}
