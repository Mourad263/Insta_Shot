package app.instashot.ledger

import java.util.concurrent.CopyOnWriteArraySet

/** In-process notification that ledger data changed (no content is passed). */
object LedgerEvents {
  private val listeners = CopyOnWriteArraySet<() -> Unit>()

  fun add(listener: () -> Unit) = listeners.add(listener)
  fun remove(listener: () -> Unit) = listeners.remove(listener)
  internal fun notifyChanged() = listeners.forEach { runCatching { it() } }
}
