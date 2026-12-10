internal import Foundation
internal import NitroModules
internal import NitroUIRenderer
internal import UIKit

final class HybridNativeField: HybridNativeFieldSpec {
  typealias AllowedChildrenType = Never

  let view = UITextField()
  let layoutNode = LayoutNode()
  var parentReference: (any HybridViewSpec)?
  var gestureRecognizers: [any HybridGestureRecognizerSpec] = []

  private let relay = FieldRelay()
  private var onChangeText: (any Callback<String, Void>)?
  private var onSubmit: (any Callback<(), Void>)?

  override init() throws {
    try super.init()
    view.borderStyle = .none
    view.backgroundColor = .clear
    view.clearButtonMode = .whileEditing
    view.font = UIFont.systemFont(ofSize: 16, weight: .medium)
    view.delegate = relay
    relay.owner = self
    view.addTarget(relay, action: #selector(FieldRelay.changed), for: .editingChanged)
  }

  var placeholder: String = "" {
    didSet { applyPlaceholder() }
  }

  var secure = false {
    didSet { view.isSecureTextEntry = secure }
  }

  var keyboard: String = "default" {
    didSet {
      switch keyboard {
      case "email":
        view.keyboardType = .emailAddress
        view.autocapitalizationType = .none
        view.autocorrectionType = .no
      case "number":
        view.keyboardType = .numberPad
        view.autocorrectionType = .no
      case "code":
        // Letters and digits as printed: no capitals added, no corrections, no spelling marks.
        view.keyboardType = .asciiCapable
        view.autocapitalizationType = .none
        view.autocorrectionType = .no
        view.spellCheckingType = .no
        view.smartDashesType = .no
      default:
        view.keyboardType = .default
      }
    }
  }

  var contentType: String = "" {
    didSet {
      switch contentType {
      case "username":
        view.textContentType = .username
        view.autocapitalizationType = .none
        view.autocorrectionType = .no
      case "password":
        view.textContentType = .password
        view.autocapitalizationType = .none
        view.autocorrectionType = .no
      case "oneTimeCode":
        view.textContentType = .oneTimeCode
      default:
        view.textContentType = nil
      }
    }
  }

  var returnKey: String = "default" {
    didSet {
      switch returnKey {
      case "next": view.returnKeyType = .next
      case "go": view.returnKeyType = .go
      case "done": view.returnKeyType = .done
      default: view.returnKeyType = .default
      }
    }
  }

  var textColor: String = "#000000" {
    didSet { view.textColor = UIColor(hex: textColor) }
  }

  var placeholderColor: String = "#888888" {
    didSet { applyPlaceholder() }
  }

  var fontSize: Double = 16 {
    didSet {
      view.font = UIFont.systemFont(ofSize: CGFloat(fontSize), weight: .medium)
      applyPlaceholder()
    }
  }

  private func applyPlaceholder() {
    view.attributedPlaceholder = NSAttributedString(
      string: placeholder,
      attributes: [.foregroundColor: UIColor(hex: placeholderColor), .font: UIFont.systemFont(ofSize: CGFloat(fontSize), weight: .regular)])
  }

  func setOnChangeText(callback: (any Callback<String, Void>)?) throws {
    onChangeText = callback
  }

  func setOnSubmit(callback: (any Callback<(), Void>)?) throws {
    onSubmit = callback
  }

  func setText(text: String) throws {
    view.text = text
  }

  func focus() throws {
    DispatchQueue.main.async { [view] in _ = view.becomeFirstResponder() }
  }

  func blur() throws {
    DispatchQueue.main.async { [view] in _ = view.resignFirstResponder() }
  }

  fileprivate func changed() {
    guard let callback = onChangeText else { return }
    do {
      try callback.callSync(view.text ?? "")
    } catch {
      UIErrorHandler.report(error)
    }
  }

  fileprivate func submitted() {
    guard let callback = onSubmit else { return }
    do {
      try callback.callSync()
    } catch {
      UIErrorHandler.report(error)
    }
  }
}

/// UITextField's target and delegate, kept apart so the hybrid object needs no NSObject base.
private final class FieldRelay: NSObject, UITextFieldDelegate {
  weak var owner: HybridNativeField?

  @objc func changed() {
    owner?.changed()
  }

  func textFieldShouldReturn(_ textField: UITextField) -> Bool {
    owner?.submitted()
    return false
  }

  func textFieldShouldClear(_ textField: UITextField) -> Bool {
    // The clear button empties the field without an editingChanged event.
    DispatchQueue.main.async { [weak self] in self?.owner?.changed() }
    return true
  }
}
