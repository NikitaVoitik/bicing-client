internal import Foundation
internal import NitroModules
internal import NitroUIRenderer
internal import Security
internal import UIKit

final class HybridDevice: HybridDeviceSpec {
  // MARK: Keychain

  private static let service = "dev.talialabs.bicing.vault"

  private static func query(_ key: String) -> [String: Any] {
    [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: key]
  }

  static func secureGet(key: String) throws -> String {
    var search = query(key)
    search[kSecReturnData as String] = true
    search[kSecMatchLimit as String] = kSecMatchLimitOne
    var item: CFTypeRef?
    guard SecItemCopyMatching(search as CFDictionary, &item) == errSecSuccess, let data = item as? Data else { return "" }
    return String(data: data, encoding: .utf8) ?? ""
  }

  static func secureSet(key: String, value: String) throws -> Bool {
    // This device only, readable once the phone has been unlocked after a restart: never in a backup, never migrated.
    let attributes: [String: Any] = [
      kSecValueData as String: Data(value.utf8),
      kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
    ]
    var status = SecItemUpdate(query(key) as CFDictionary, attributes as CFDictionary)
    if status == errSecItemNotFound {
      let item = query(key).merging(attributes) { _, new in new }
      status = SecItemAdd(item as CFDictionary, nil)
    }
    return status == errSecSuccess
  }

  static func secureRemove(key: String) throws {
    SecItemDelete(query(key) as CFDictionary)
  }

  // MARK: Device

  static func modelIdentifier() throws -> String {
    #if targetEnvironment(simulator)
      if let simulated = ProcessInfo.processInfo.environment["SIMULATOR_MODEL_IDENTIFIER"] { return simulated }
    #endif
    var info = utsname()
    uname(&info)
    let bytes = withUnsafeBytes(of: &info.machine) { Array($0) }
    let end = bytes.firstIndex(of: 0) ?? bytes.count
    return String(decoding: bytes[0..<end], as: UTF8.self)
  }

  static func fontScale() throws -> Double {
    let scaled = UIFontMetrics(forTextStyle: .body).scaledValue(for: 100, compatibleWith: UIScreen.main.traitCollection)
    return Double(scaled) / 100
  }

  // MARK: Foreground

  private static var onActiveChange: (any Callback<Bool, Void>)?
  private static var observers: [NSObjectProtocol] = []
  private static var active = true

  static func isActive() throws -> Bool {
    if Thread.isMainThread { return UIApplication.shared.applicationState == .active }
    return active
  }

  static func setOnActiveChange(callback: (any Callback<Bool, Void>)?) throws {
    onActiveChange = callback
    guard observers.isEmpty else { return }
    let center = NotificationCenter.default
    let tell: (Bool) -> Void = { value in
      active = value
      guard let callback = onActiveChange else { return }
      do {
        try callback.callSync(value)
      } catch {
        UIErrorHandler.report(error)
      }
    }
    observers = [
      center.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { _ in tell(true) },
      center.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { _ in tell(false) },
    ]
  }

  // MARK: Haptics

  private static let selections = UISelectionFeedbackGenerator()
  private static var impacts: [Int: UIImpactFeedbackGenerator] = [:]

  static func hapticSelection() throws {
    DispatchQueue.main.async {
      selections.selectionChanged()
      selections.prepare()
    }
  }

  static func hapticImpact(strength: Double) throws {
    let level = max(0, min(2, Int(strength.rounded())))
    DispatchQueue.main.async {
      let generator: UIImpactFeedbackGenerator
      if let cached = impacts[level] {
        generator = cached
      } else {
        let style: UIImpactFeedbackGenerator.FeedbackStyle = level == 0 ? .light : level == 1 ? .medium : .heavy
        generator = UIImpactFeedbackGenerator(style: style)
        impacts[level] = generator
      }
      generator.impactOccurred()
      generator.prepare()
    }
  }
}
