package app.instashot.ledger

/** One captured SMS delivery, already opened from its sealed inbox record. */
data class Delivery(
  val deliveryKey: String,
  val sender: String,
  val body: String,
  val receivedAt: Long,
  val parserBundleHash: String,
)

/** The parser's verdict for a delivery (contracts/parser-io.md), mapped by the capture worker. */
data class ParsedMessage(
  val action: Action,
  val status: Status?,
  val accountId: String?,
  val ignoredKind: String?,
  val bankId: String?,
  val messageType: String,
  val templateId: String?,
  val rulePackVersion: String?,
  val amountPiasters: Long?,
  val reference: String?,
  val counterpartyName: String?,
  /** Normalized destination digits (string, leading zeros kept) and their kind. */
  val destinationId: String?,
  val destinationKind: String?,
  val signals: List<String>,
  /** Parsed fields and missing-field reasons as JSON, stored with the evidence (encrypted DB). */
  val fieldsJson: String,
) {
  enum class Action { RECORD, IGNORE, DROP }
  enum class Status(val db: String) { CONFIRMED("confirmed"), REVIEW("review"), UNASSIGNED("unassigned") }
}

sealed interface CommitOutcome {
  /** Delivery key already in the ledger: nothing written. */
  data object AlreadyProcessed : CommitOutcome
  data object Dropped : CommitOutcome
  data object Ignored : CommitOutcome
  data class Recorded(val txnId: String, val status: ParsedMessage.Status) : CommitOutcome
  /** Same bank reference as an existing transaction: added as evidence, totals unchanged. */
  data class Attached(val txnId: String) : CommitOutcome
}

data class TxnRow(
  val id: String,
  val amountPiasters: Long?,
  val occurredAt: Long,
  val counterpartyName: String?,
  val destinationId: String?,
  val destinationKind: String?,
  val trust: String,
  val status: String,
  val signals: List<String>,
)

data class HomeSummary(
  val todayTotalPiasters: Long,
  val todayCount: Int,
  val latest: List<TxnRow>,
  val reviewCount: Int,
  val reviewKnownAmountPiasters: Long,
  val reviewItems: List<TxnRow>,
)

/** A destination identifier: kind is "account_suffix" or "card_suffix"; value is digits only. */
data class Identifier(val kind: String, val value: String)

data class AccountRow(
  val id: String,
  val bankId: String,
  val identifiers: List<Identifier>,
  /** false = the merchant chose to ignore this account. */
  val tracked: Boolean,
  val fingerprintConfirmed: Boolean,
  val nickname: String? = null,
  val paused: Boolean = false,
  val color: String? = null,
  val icon: String? = null,
) {
  /** Only active accounts may be matched for automatic recording. */
  val monitored: Boolean get() = tracked && !paused
}

/** An unknown destination seen in incoming transfers, waiting for the merchant's choice. */
data class DiscoveredAccount(
  val bankId: String,
  val identifier: Identifier,
  val pendingCount: Int,
  val knownAmountPiasters: Long,
  val latestAt: Long,
)

data class LedgerCounts(
  val confirmed: Int,
  val review: Int,
  val ignored: Int,
  val todayTotalPiasters: Long,
)

class LedgerUnavailableException(code: String) : Exception(code)
