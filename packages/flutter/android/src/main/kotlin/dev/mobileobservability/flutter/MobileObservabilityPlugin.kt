package dev.mobileobservability.flutter

import android.app.Activity
import android.app.Application
import io.flutter.embedding.engine.plugins.FlutterPlugin
import io.flutter.embedding.engine.plugins.activity.ActivityAware
import io.flutter.embedding.engine.plugins.activity.ActivityPluginBinding
import io.flutter.plugin.common.MethodCall
import io.flutter.plugin.common.MethodChannel

/**
 * The Flutter plugin exposing the native collectors to the Dart SDK over one
 * MethodChannel, with the same contract as the React Native module.
 */
class MobileObservabilityPlugin : FlutterPlugin, ActivityAware {
  private var channel: MethodChannel? = null
  private var applicationContext: Application? = null

  override fun onAttachedToEngine(binding: FlutterPlugin.FlutterPluginBinding) {
    applicationContext = binding.applicationContext as? Application
    applicationContext?.let(ObservabilityRuntime::start)
    val channel = MethodChannel(binding.binaryMessenger, "mobile_observability")
    this.channel = channel
    channel.setMethodCallHandler { call, result -> handle(call, result) }
    StartupTracker.onWarmLaunch = { durationMs ->
      channel.invokeMethod("onWarmLaunch", mapOf("durationMs" to durationMs))
    }
  }

  override fun onDetachedFromEngine(binding: FlutterPlugin.FlutterPluginBinding) {
    StartupTracker.onWarmLaunch = null
    channel?.setMethodCallHandler(null)
    channel = null
  }

  private fun handle(call: MethodCall, result: MethodChannel.Result) {
    val application = applicationContext
    if (application == null) {
      result.error("no_context", "Plugin not attached to an Application yet", null)
      return
    }
    when (call.method) {
      "getLaunchInfo" -> result(
        buildMap<String, Any> {
          put("processStartTime", StartupTracker.processStartMs)
          put("prewarmed", StartupTracker.startedInBackground)
          StartupTracker.coldLaunchMs?.let { put("coldLaunchMs", it) }
        },
      )
      "getAppInfo" -> result(ObservabilityRuntime.appInfo(application))
      "getInstallationId" -> result(ObservabilityRuntime.installationId(application))
      "getDeviceState" -> result(ObservabilityRuntime.deviceState.snapshot())
      "getFrameStats" -> result(FrameTracker.snapshot())
      "stopFrameTracking" -> {
        FrameTracker.stop()
        result(null)
      }
      "setCrashContext" -> {
        ObservabilityRuntime.crashReporter.setContext(call.arguments<String>())
        result(null)
      }
      "persistJsFatal" -> {
        ObservabilityRuntime.crashReporter.persistJsFatal(call.arguments<String>())
        result(null)
      }
      "getPendingReports" -> result(ObservabilityRuntime.crashReporter.pendingReports())
      "deletePendingReports" -> {
        ObservabilityRuntime.crashReporter.deletePending(call.arguments<List<String>>().orEmpty())
        result(null)
      }
      "storageGet" -> result(ObservabilityRuntime.keyValueStore.get(call.arguments<String>().orEmpty()))
      "storageSet" -> {
        val arguments = call.arguments<Map<*, *>>()
        val key = arguments?.get("key") as? String
        val value = arguments?.get("value") as? String?
        if (key == null) {
          result.error("invalid_argument", "storageSet expects { key, value }", null)
        } else {
          ObservabilityRuntime.keyValueStore.set(key, value)
          result(null)
        }
      }
      "triggerTestCrash" -> {
        ObservabilityRuntime.crashReporter.triggerTestCrash(call.arguments<String>().orEmpty())
        result(null)
      }
      else -> result.notImplemented()
    }
  }

  // ActivityAware: nothing activity-specific is collected today, but the
  // hooks keep the plugin ready for touch and screen metadata later.
  override fun onAttachedToActivity(binding: ActivityPluginBinding) {}

  override fun onDetachedFromActivityForConfigChanges() {}

  override fun onReattachedToActivityForConfigChanges(binding: ActivityPluginBinding) {}

  override fun onDetachedFromActivity() {}
}
