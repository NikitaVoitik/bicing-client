internal import AVFoundation
internal import Foundation
internal import NitroModules
internal import NitroUIRenderer
internal import UIKit

/// The back camera with a QR reader. The session starts and stops on its own queue, since `startRunning` blocks;
/// everything the JS side sees (codes, states) is reported on the main thread.
final class HybridNativeScanner: HybridNativeScannerSpec {
  typealias AllowedChildrenType = Never

  let view = ScannerView()
  let layoutNode = LayoutNode()
  var parentReference: (any HybridViewSpec)?
  var gestureRecognizers: [any HybridGestureRecognizerSpec] = []

  private var onCode: (any Callback<String, Void>)?
  private var onState: (any Callback<String, Void>)?

  override init() throws {
    try super.init()
    view.owner = self
  }

  var active = false {
    didSet { if active != oldValue { view.syncCamera() } }
  }

  var torch = false {
    didSet { if torch != oldValue { view.applyTorch() } }
  }

  func setOnCode(callback: (any Callback<String, Void>)?) throws {
    onCode = callback
  }

  func setOnState(callback: (any Callback<String, Void>)?) throws {
    onState = callback
    // A callback set after the camera started still learns where it stands.
    if let state = view.lastState { report(state) }
  }

  fileprivate func found(_ text: String) {
    guard let callback = onCode else { return }
    do {
      try callback.callSync(text)
    } catch {
      UIErrorHandler.report(error)
    }
  }

  fileprivate func report(_ state: String) {
    guard let callback = onState else { return }
    do {
      try callback.callSync(state)
    } catch {
      UIErrorHandler.report(error)
    }
  }
}

final class ScannerView: UIView, AVCaptureMetadataOutputObjectsDelegate {
  weak var owner: HybridNativeScanner?
  fileprivate var lastState: String?

  private let session = AVCaptureSession()
  private let queue = DispatchQueue(label: "bicing.scanner")
  private let preview: AVCaptureVideoPreviewLayer
  private var device: AVCaptureDevice?
  private var configured = false
  private var lastText = ""
  private var lastAt = Date.distantPast

  override init(frame: CGRect) {
    preview = AVCaptureVideoPreviewLayer(session: session)
    super.init(frame: frame)
    backgroundColor = .black
    clipsToBounds = true
    preview.videoGravity = .resizeAspectFill
    layer.addSublayer(preview)
  }

  required init?(coder: NSCoder) {
    fatalError("init(coder:) is not used")
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    CATransaction.begin()
    CATransaction.setDisableActions(true)
    preview.frame = bounds
    CATransaction.commit()
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    syncCamera()
  }

  /// Runs the camera when the view is on screen and asked to; stops it otherwise.
  func syncCamera() {
    let wanted = window != nil && (owner?.active ?? false)
    if wanted { start() } else { stop() }
  }

  private func setState(_ state: String) {
    let send = { [weak self] in
      guard let self, self.lastState != state else { return }
      self.lastState = state
      self.owner?.report(state)
    }
    if Thread.isMainThread { send() } else { DispatchQueue.main.async(execute: send) }
  }

  private func start() {
    switch AVCaptureDevice.authorizationStatus(for: .video) {
    case .authorized:
      break
    case .notDetermined:
      setState("starting")
      AVCaptureDevice.requestAccess(for: .video) { [weak self] granted in
        DispatchQueue.main.async {
          guard let self else { return }
          if granted { self.syncCamera() } else { self.setState("denied") }
        }
      }
      return
    default:
      setState("denied")
      return
    }
    setState("starting")
    queue.async { [weak self] in
      guard let self else { return }
      if self.configured == false {
        guard self.configure() else {
          self.setState("unavailable")
          return
        }
        self.configured = true
      }
      if self.session.isRunning == false { self.session.startRunning() }
      self.setState(self.session.isRunning ? "running" : "unavailable")
      DispatchQueue.main.async { self.applyTorch() }
    }
  }

  private func stop() {
    queue.async { [weak self] in
      guard let self, self.session.isRunning else { return }
      self.session.stopRunning()
      self.setState("stopped")
    }
  }

  /// Back camera in, QR codes out. Runs on `queue`.
  private func configure() -> Bool {
    guard let camera = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .back),
      let input = try? AVCaptureDeviceInput(device: camera)
    else { return false }
    session.beginConfiguration()
    defer { session.commitConfiguration() }
    session.sessionPreset = .high
    guard session.canAddInput(input) else { return false }
    session.addInput(input)
    let output = AVCaptureMetadataOutput()
    guard session.canAddOutput(output) else { return false }
    session.addOutput(output)
    guard output.availableMetadataObjectTypes.contains(.qr) else { return false }
    output.metadataObjectTypes = [.qr]
    output.setMetadataObjectsDelegate(self, queue: .main)
    // A QR sticker is read from a hand's length: focus close, and keep refocusing.
    if (try? camera.lockForConfiguration()) != nil {
      if camera.isFocusModeSupported(.continuousAutoFocus) { camera.focusMode = .continuousAutoFocus }
      if camera.isAutoFocusRangeRestrictionSupported { camera.autoFocusRangeRestriction = .near }
      camera.unlockForConfiguration()
    }
    device = camera
    return true
  }

  func applyTorch() {
    let on = (owner?.torch ?? false) && (owner?.active ?? false)
    queue.async { [weak self] in
      guard let self, let camera = self.device, camera.hasTorch, self.session.isRunning || on == false else { return }
      guard (try? camera.lockForConfiguration()) != nil else { return }
      if on, camera.isTorchModeSupported(.on) {
        try? camera.setTorchModeOn(level: AVCaptureDevice.maxAvailableTorchLevel)
      } else if camera.torchMode != .off {
        camera.torchMode = .off
      }
      camera.unlockForConfiguration()
    }
  }

  func metadataOutput(_ output: AVCaptureMetadataOutput, didOutput metadataObjects: [AVMetadataObject], from connection: AVCaptureConnection) {
    guard owner?.active ?? false else { return }
    for object in metadataObjects {
      guard let code = object as? AVMetadataMachineReadableCodeObject, code.type == .qr, let text = code.stringValue, text.isEmpty == false else { continue }
      let now = Date()
      if text == lastText, now.timeIntervalSince(lastAt) < 2 { return }
      lastText = text
      lastAt = now
      owner?.found(text)
      return
    }
  }
}
