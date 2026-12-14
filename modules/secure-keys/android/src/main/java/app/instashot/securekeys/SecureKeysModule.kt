package app.instashot.securekeys

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class SecureKeysModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("InstaShotSecureKeys")

    AsyncFunction("getSecurityLevel") {
      SecureKeys.securityLevel().name.lowercase()
    }
  }
}
