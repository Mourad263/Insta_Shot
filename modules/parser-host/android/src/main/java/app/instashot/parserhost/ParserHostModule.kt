package app.instashot.parserhost

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class ParserHostModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("InstaShotParserHost")

    /** Diagnostics only: which parser bundle and banks this build ships. No message content. */
    AsyncFunction("getInfo") {
      val assets = RulePacks.load(appContext.reactContext ?: throw IllegalStateException("no_context"))
      mapOf("bundleHash" to assets.bundleHash, "enabledBankIds" to assets.enabledBankIds, "demoBuild" to assets.demoBuild)
    }
  }
}
