internal import CoreLocation
internal import Foundation
internal import NitroModules

final class HybridLocation: HybridLocationSpec {
  static func getPermission() throws -> LocationPermission {
    LocationCenter.permission(CLLocationManager().authorizationStatus)
  }

  static func requestPermission() throws -> any Promise<LocationPermission> {
    let promise = Promise___BicingKit__LocationPermission.pending()
    DispatchQueue.main.async {
      LocationCenter.shared.requestPermission { promise.resolve(result: $0) }
    }
    return promise
  }

  static func currentPosition() throws -> any Promise<GeoPosition> {
    let promise = Promise___BicingKit__GeoPosition.pending()
    DispatchQueue.main.async {
      LocationCenter.shared.currentPosition { result in
        switch result {
        case .success(let location):
          promise.resolve(
            result: GeoPosition(
              latitude: location.coordinate.latitude,
              longitude: location.coordinate.longitude,
              accuracy: location.horizontalAccuracy,
              timestamp: location.timestamp.timeIntervalSince1970 * 1000))
        case .failure(let error):
          promise.reject(error: error)
        }
      }
    }
    return promise
  }
}

/// One CLLocationManager for the app, used on the main thread only.
final class LocationCenter: NSObject, CLLocationManagerDelegate {
  static let shared = LocationCenter()

  private let manager = CLLocationManager()
  private var permissionWaiters: [(LocationPermission) -> Void] = []
  private var positionWaiters: [(Result<CLLocation, Error>) -> Void] = []
  private var timeout: DispatchWorkItem?

  override init() {
    super.init()
    manager.delegate = self
    manager.desiredAccuracy = kCLLocationAccuracyNearestTenMeters
  }

  static func permission(_ status: CLAuthorizationStatus) -> LocationPermission {
    switch status {
    case .authorizedAlways, .authorizedWhenInUse: return .granted
    case .notDetermined: return .undetermined
    default: return .denied
    }
  }

  func requestPermission(_ done: @escaping (LocationPermission) -> Void) {
    let current = Self.permission(manager.authorizationStatus)
    guard current == .undetermined else {
      done(current)
      return
    }
    permissionWaiters.append(done)
    manager.requestWhenInUseAuthorization()
  }

  func currentPosition(_ done: @escaping (Result<CLLocation, Error>) -> Void) {
    guard Self.permission(manager.authorizationStatus) == .granted else {
      done(.failure(RuntimeError("Location permission is not granted.")))
      return
    }
    if let last = manager.location, -last.timestamp.timeIntervalSinceNow < 60, last.horizontalAccuracy >= 0, last.horizontalAccuracy < 200 {
      done(.success(last))
      return
    }
    positionWaiters.append(done)
    guard positionWaiters.count == 1 else { return }
    manager.requestLocation()
    let item = DispatchWorkItem { [weak self] in self?.finishPosition(.failure(RuntimeError("No position fix within 15 s."))) }
    timeout = item
    DispatchQueue.main.asyncAfter(deadline: .now() + 15, execute: item)
  }

  private func finishPosition(_ result: Result<CLLocation, Error>) {
    timeout?.cancel()
    timeout = nil
    let waiters = positionWaiters
    positionWaiters = []
    for waiter in waiters { waiter(result) }
  }

  func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
    let current = Self.permission(manager.authorizationStatus)
    guard current != .undetermined else { return }
    let waiters = permissionWaiters
    permissionWaiters = []
    for waiter in waiters { waiter(current) }
  }

  func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
    guard let last = locations.last else { return }
    finishPosition(.success(last))
  }

  func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
    // A transient "unknown" error is followed by a fix; keep waiting until the timeout.
    if let code = (error as? CLError)?.code, code == .locationUnknown { return }
    finishPosition(.failure(error))
  }
}
