package app.instashot.securekeys

import java.io.File
import java.io.FileOutputStream
import java.io.IOException

object AtomicFiles {
  /** Write to a temp file, fsync it, then rename over the target so readers never see a partial file. */
  @Throws(IOException::class)
  fun write(target: File, bytes: ByteArray) {
    target.parentFile?.mkdirs()
    val temp = File(target.parentFile, "${target.name}.tmp")
    FileOutputStream(temp).use { out ->
      out.write(bytes)
      out.flush()
      out.fd.sync()
    }
    if (!temp.renameTo(target)) {
      temp.delete()
      throw IOException("rename_failed")
    }
  }
}
