// Standalone Hermes runtime for the shared parser (master document, "Shared parser runtime").
// No React Native bridge or UI: one runtime evaluates the parser bundle and answers JSON-in/JSON-out
// calls to globalThis.__instashotParse. Error messages never include message content.
#include <jni.h>

#include <hermes/hermes.h>
#include <jsi/jsi.h>

#include <memory>
#include <string>

using facebook::jsi::Function;
using facebook::jsi::JSIException;
using facebook::jsi::Runtime;
using facebook::jsi::String;
using facebook::jsi::StringBuffer;

namespace {

struct Session {
  std::unique_ptr<Runtime> runtime;
  std::unique_ptr<Function> parse;
};

void throwJava(JNIEnv *env, const char *code) {
  jclass cls = env->FindClass("app/instashot/parserhost/ParserHostException");
  if (cls != nullptr) env->ThrowNew(cls, code);
}

std::string bytesToString(JNIEnv *env, jbyteArray bytes) {
  const jsize length = env->GetArrayLength(bytes);
  std::string out(static_cast<size_t>(length), '\0');
  env->GetByteArrayRegion(bytes, 0, length, reinterpret_cast<jbyte *>(out.data()));
  return out;
}

} // namespace

extern "C" JNIEXPORT jlong JNICALL
Java_app_instashot_parserhost_HermesSession_nativeCreate(JNIEnv *env, jclass, jbyteArray bundle) {
  try {
    auto session = std::make_unique<Session>();
    session->runtime = facebook::hermes::makeHermesRuntime(::hermes::vm::RuntimeConfig::Builder().build());
    Runtime &rt = *session->runtime;
    rt.evaluateJavaScript(std::make_shared<StringBuffer>(bytesToString(env, bundle)), "parser-core.bundle.js");
    session->parse = std::make_unique<Function>(rt.global().getPropertyAsFunction(rt, "__instashotParse"));
    return reinterpret_cast<jlong>(session.release());
  } catch (const JSIException &) {
    throwJava(env, "bundle_failed");
  } catch (const std::exception &) {
    throwJava(env, "runtime_failed");
  }
  return 0;
}

extern "C" JNIEXPORT jbyteArray JNICALL
Java_app_instashot_parserhost_HermesSession_nativeParse(JNIEnv *env, jclass, jlong handle, jbyteArray input) {
  auto *session = reinterpret_cast<Session *>(handle);
  if (session == nullptr) {
    throwJava(env, "closed");
    return nullptr;
  }
  try {
    Runtime &rt = *session->runtime;
    const std::string in = bytesToString(env, input);
    auto arg = String::createFromUtf8(rt, reinterpret_cast<const uint8_t *>(in.data()), in.size());
    const std::string out = session->parse->call(rt, arg).asString(rt).utf8(rt);
    jbyteArray result = env->NewByteArray(static_cast<jsize>(out.size()));
    env->SetByteArrayRegion(result, 0, static_cast<jsize>(out.size()), reinterpret_cast<const jbyte *>(out.data()));
    return result;
  } catch (const JSIException &) {
    throwJava(env, "parse_failed");
  } catch (const std::exception &) {
    throwJava(env, "runtime_failed");
  }
  return nullptr;
}

extern "C" JNIEXPORT void JNICALL
Java_app_instashot_parserhost_HermesSession_nativeDestroy(JNIEnv *, jclass, jlong handle) {
  auto *session = reinterpret_cast<Session *>(handle);
  if (session == nullptr) return;
  session->parse.reset(); // JSI values must be released before their runtime.
  delete session;
}
