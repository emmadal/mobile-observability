import Flutter
import UIKit

/// The Flutter plugin exposing the native collectors to the Dart SDK over one
/// MethodChannel, with the same contract as the React Native module.
public class MobileObservabilityPlugin: NSObject, FlutterPlugin {
  private static let warmLaunchEvent = "onWarmLaunch"
  private var channel: FlutterMethodChannel?

  public static func register(with registrar: FlutterPluginRegistrar) {
    ObservabilityRuntime.start()
    let channel = FlutterMethodChannel(
      name: "mobile_observability", binaryMessenger: registrar.messenger())
    let instance = MobileObservabilityPlugin(channel: channel)
    registrar.addMethodCallDelegate(instance, channel: channel)
  }

  init(channel: FlutterMethodChannel) {
    self.channel = channel
    super.init()
    StartupTracker.shared.onWarmLaunch = { [weak channel] durationMs in
      channel?.invokeMethod(Self.warmLaunchEvent, arguments: durationMs)
    }
  }

  public func handle(_ call: FlutterMethodCall, result: @escaping FlutterResult) {
    switch call.method {
    case "getLaunchInfo":
      let tracker = StartupTracker.shared
      var info: [String: Any] = [
        "processStartTime": tracker.processStartMs,
        "prewarmed": tracker.prewarmed,
      ]
      if let cold = tracker.coldLaunchMs { info["coldLaunchMs"] = cold }
      result(info)
    case "getAppInfo":
      result(ObservabilityRuntime.appInfo())
    case "getInstallationId":
      result(ObservabilityRuntime.installationId())
    case "getDeviceState":
      result(DeviceState.shared.snapshot())
    case "getFrameStats":
      result(FrameTracker.shared.snapshot())
    case "stopFrameTracking":
      DispatchQueue.main.async { FrameTracker.shared.stop() }
      result(nil)
    case "setCrashContext":
      if let json = call.arguments as? String {
        CrashReporter.shared.setContext(json)
      }
      result(nil)
    case "persistJsFatal":
      if let json = call.arguments as? String {
        CrashReporter.shared.persistJsFatal(json)
      }
      result(nil)
    case "getPendingReports":
      result(CrashReporter.shared.pendingReports())
    case "deletePendingReports":
      if let arguments = call.arguments as? [String: Any], let ids = arguments["ids"] as? [String] {
        CrashReporter.shared.deletePending(ids)
      }
      result(nil)
    case "storageGet":
      if let arguments = call.arguments as? [String: Any], let key = arguments["key"] as? String {
        result(KeyValueStore.get(key))
      } else {
        result(nil)
      }
    case "storageSet":
      if let arguments = call.arguments as? [String: Any],
        let key = arguments["key"] as? String,
        arguments["value"] is NSNull || arguments["value"] == nil
      {
        KeyValueStore.set(key, nil)
        result(nil)
      } else if let arguments = call.arguments as? [String: Any],
        let key = arguments["key"] as? String,
        let value = arguments["value"] as? String
      {
        KeyValueStore.set(key, value)
        result(nil)
      } else {
        result(FlutterError(code: "invalid_argument", message: "storageSet(key, value?)", details: nil))
      }
    case "triggerTestCrash":
      if let arguments = call.arguments as? [String: Any], let kind = arguments["kind"] as? String {
        CrashReporter.shared.triggerTestCrash(kind)
      }
      result(nil)
    default:
      result(FlutterMethodNotImplemented)
    }
  }
}
