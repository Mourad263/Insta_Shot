package app.instashot.ledger

import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private class LedgerUnavailable(code: String) : CodedException("ERR_LEDGER_UNAVAILABLE", code, null)

class LedgerModule : Module() {
  private fun ledger(): Ledger {
    val context = appContext.reactContext ?: throw LedgerUnavailable("no_context")
    return try {
      Ledger.get(context)
    } catch (e: LedgerUnavailableException) {
      throw LedgerUnavailable(e.message ?: "unavailable")
    }
  }

  private val onChanged: () -> Unit = { sendEvent("onLedgerChanged", emptyMap<String, Any>()) }

  override fun definition() = ModuleDefinition {
    Name("InstaShotLedger")

    Events("onLedgerChanged")
    OnStartObserving("onLedgerChanged") { LedgerEvents.add(onChanged) }
    OnStopObserving("onLedgerChanged") { LedgerEvents.remove(onChanged) }

    AsyncFunction("getHomeSummary") {
      val s = ledger().homeSummary()
      mapOf(
        "todayTotalPiasters" to s.todayTotalPiasters,
        "todayCount" to s.todayCount,
        "latest" to s.latest.map { it.toMap() },
        "review" to mapOf(
          "count" to s.reviewCount,
          "knownAmountPiasters" to s.reviewKnownAmountPiasters,
          "items" to s.reviewItems.map { it.toMap() + ("confirmable" to (it.signals == listOf("fingerprint_unconfirmed"))) },
        ),
      )
    }

    AsyncFunction("listAccounts") {
      ledger().listAccounts().map {
        mapOf(
          "id" to it.id, "bankId" to it.bankId, "identifiers" to it.identifiers.map(Identifier::toMap), "tracked" to it.tracked,
          "fingerprintConfirmed" to it.fingerprintConfirmed, "nickname" to it.nickname, "paused" to it.paused,
          "color" to it.color, "icon" to it.icon,
        )
      }
    }

    AsyncFunction("getDiscoveredAccounts") {
      ledger().discoveredAccounts().map {
        mapOf(
          "bankId" to it.bankId, "identifier" to it.identifier.toMap(), "pendingCount" to it.pendingCount,
          "knownAmountPiasters" to it.knownAmountPiasters, "latestAt" to it.latestAt,
        )
      }
    }

    AsyncFunction("approveDiscoveredAccount") { bankId: String, kind: String, value: String ->
      guarded { ledger().approveDiscoveredAccount(bankId, Identifier(kind, value)) }
    }
    AsyncFunction("ignoreDiscoveredAccount") { bankId: String, kind: String, value: String ->
      guarded { ledger().ignoreDiscoveredAccount(bankId, Identifier(kind, value)) }
    }
    AsyncFunction("createAccount") { bankId: String, identifiers: List<Map<String, String>>, nickname: String?, color: String?, icon: String? ->
      guarded { ledger().createAccount(bankId, identifiers.map(::identifierOf), nickname, color, icon) }
    }
    AsyncFunction("addIdentifier") { accountId: String, kind: String, value: String ->
      guarded { ledger().addIdentifier(accountId, Identifier(kind, value)) }
    }
    AsyncFunction("removeIdentifier") { accountId: String, kind: String, value: String ->
      guarded { ledger().removeIdentifier(accountId, Identifier(kind, value)) }
    }
    AsyncFunction("setAccountAppearance") { accountId: String, color: String?, icon: String? ->
      guarded { ledger().setAccountAppearance(accountId, color, icon) }
    }
    AsyncFunction("setAccountNickname") { accountId: String, nickname: String? -> ledger().setAccountNickname(accountId, nickname) }
    AsyncFunction("setAccountPaused") { accountId: String, paused: Boolean -> guarded { ledger().setAccountPaused(accountId, paused) } }
    AsyncFunction("setAccountTracked") { accountId: String, tracked: Boolean -> guarded { ledger().setAccountTracked(accountId, tracked) } }


    AsyncFunction("confirmFirstMessage") { txnId: String ->
      ledger().confirmFirstMessage(txnId)
    }
  }
}

/** Validation failures reach JS as a stable code (e.g. duplicate_identifier, last_identifier). */
private inline fun <T> guarded(block: () -> T): T = try {
  block()
} catch (e: IllegalArgumentException) {
  throw CodedException("ERR_ACCOUNT_REJECTED", e.message ?: "rejected", null)
}

private fun Identifier.toMap(): Map<String, String> = mapOf("kind" to kind, "value" to value)

private fun identifierOf(map: Map<String, String>): Identifier =
  Identifier(map["kind"] ?: throw CodedException("ERR_ACCOUNT_REJECTED", "invalid_identifier", null), map["value"] ?: "")

private fun TxnRow.toMap(): Map<String, Any?> = mapOf(
  "id" to id,
  "amountPiasters" to amountPiasters,
  "occurredAt" to occurredAt,
  "counterpartyName" to counterpartyName,
  "destinationId" to destinationId,
  "destinationKind" to destinationKind,
  "trust" to trust,
  "status" to status,
  "signals" to signals,
)
