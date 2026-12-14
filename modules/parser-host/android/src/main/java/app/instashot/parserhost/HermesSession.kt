package app.instashot.parserhost

class ParserHostException(code: String) : Exception(code)

/** One standalone Hermes runtime with the parser bundle loaded. Not thread-safe; calls are serialized. */
class HermesSession(bundle: ByteArray) : AutoCloseable {
  private var handle: Long = nativeCreate(bundle)

  @Synchronized
  fun parse(inputJson: String): String {
    check(handle != 0L) { "closed" }
    return String(nativeParse(handle, inputJson.toByteArray(Charsets.UTF_8)), Charsets.UTF_8)
  }

  @Synchronized
  override fun close() {
    if (handle != 0L) {
      nativeDestroy(handle)
      handle = 0L
    }
  }

  private companion object {
    init {
      System.loadLibrary("instashot_parserhost")
    }

    @JvmStatic external fun nativeCreate(bundle: ByteArray): Long
    @JvmStatic external fun nativeParse(handle: Long, input: ByteArray): ByteArray
    @JvmStatic external fun nativeDestroy(handle: Long)
  }
}
