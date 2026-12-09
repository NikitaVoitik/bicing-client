internal import Foundation
internal import MapKit
internal import NitroModules
internal import NitroUIRenderer
internal import UIKit

final class HybridNativeMap: HybridNativeMapSpec {
  typealias AllowedChildrenType = Never

  let view = UIView()
  let layoutNode = LayoutNode()
  var parentReference: (any HybridViewSpec)?
  var gestureRecognizers: [any HybridGestureRecognizerSpec] = []

  private let map = MKMapView()
  private let coordinator = MapCoordinator()
  private var stations: [String: StationAnnotation] = [:]
  private var needsPins = false
  private var onSelect: (any Callback<String, Void>)?
  private var onRegionChange: (any Callback<MapRegion, Void>)?

  override init() throws {
    try super.init()
    view.clipsToBounds = true
    map.frame = view.bounds
    map.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    map.showsCompass = false
    map.isPitchEnabled = false
    map.pointOfInterestFilter = MKPointOfInterestFilter(including: [.publicTransport, .park])
    map.register(StationPinView.self, forAnnotationViewWithReuseIdentifier: StationPinView.reuseId)
    map.register(StationClusterView.self, forAnnotationViewWithReuseIdentifier: StationClusterView.reuseId)
    // Central Barcelona until JavaScript moves the map.
    map.setRegion(
      MKCoordinateRegion(center: CLLocationCoordinate2D(latitude: 41.3887, longitude: 2.1700), span: MKCoordinateSpan(latitudeDelta: 0.035, longitudeDelta: 0.035)),
      animated: false)
    map.delegate = coordinator
    view.addSubview(map)
    coordinator.owner = self
  }

  deinit {
    map.delegate = nil
  }

  var pins: String = "[]" {
    didSet {
      if pins != oldValue { needsPins = true }
    }
  }

  var selectedId: String = "" {
    didSet {
      guard selectedId != oldValue else { return }
      for id in [oldValue, selectedId] where id.isEmpty == false {
        guard let station = stations[id], let pin = map.view(for: station) as? StationPinView else { continue }
        pin.setBig(id == selectedId)
      }
    }
  }

  var showsUserLocation = false {
    didSet { map.showsUserLocation = showsUserLocation }
  }

  var colorScheme: String = "" {
    didSet {
      map.overrideUserInterfaceStyle = colorScheme == "dark" ? .dark : colorScheme == "light" ? .light : .unspecified
    }
  }

  func setOnSelect(callback: (any Callback<String, Void>)?) throws {
    onSelect = callback
  }

  func setOnRegionChange(callback: (any Callback<MapRegion, Void>)?) throws {
    onRegionChange = callback
  }

  func setRegion(region: MapRegion, animated: Bool) throws {
    let target = MKCoordinateRegion(
      center: CLLocationCoordinate2D(latitude: region.latitude, longitude: region.longitude),
      span: MKCoordinateSpan(latitudeDelta: max(0.002, region.latitudeDelta), longitudeDelta: max(0.002, region.longitudeDelta)))
    DispatchQueue.main.async { [map] in map.setRegion(target, animated: animated) }
  }

  // Runs after a commit has set every prop.
  func afterUpdate() {
    guard needsPins else { return }
    needsPins = false
    applyPins()
  }

  private func applyPins() {
    guard let data = pins.data(using: .utf8), let specs = try? JSONDecoder().decode([MapPinSpec].self, from: data) else { return }
    var seen = Set<String>()
    var added: [StationAnnotation] = []
    var changed = false
    for spec in specs {
      seen.insert(spec.id)
      if let existing = stations[spec.id] {
        guard existing.spec != spec else { continue }
        existing.update(spec)
        changed = true
        (map.view(for: existing) as? StationPinView)?.configure()
      } else {
        let station = StationAnnotation(spec)
        stations[spec.id] = station
        added.append(station)
      }
    }
    let gone = stations.values.filter { seen.contains($0.id) == false }
    for station in gone { stations.removeValue(forKey: station.id) }
    if gone.isEmpty == false { map.removeAnnotations(gone) }
    if added.isEmpty == false { map.addAnnotations(added) }
    if changed {
      // Group badges show the sum of their members: redraw the ones on screen.
      for annotation in map.annotations {
        guard let cluster = annotation as? MKClusterAnnotation else { continue }
        (map.view(for: cluster) as? StationClusterView)?.configure()
      }
    }
  }

  fileprivate func viewFor(_ annotation: MKAnnotation) -> MKAnnotationView? {
    if annotation is MKUserLocation { return nil }
    if let cluster = annotation as? MKClusterAnnotation {
      let view = map.dequeueReusableAnnotationView(withIdentifier: StationClusterView.reuseId, for: cluster)
      (view as? StationClusterView)?.configure()
      return view
    }
    guard let station = annotation as? StationAnnotation else { return nil }
    let view = map.dequeueReusableAnnotationView(withIdentifier: StationPinView.reuseId, for: station)
    if let pin = view as? StationPinView {
      pin.setBig(station.id == selectedId)
      pin.configure()
    }
    return view
  }

  fileprivate func didSelect(_ annotation: MKAnnotation) {
    map.deselectAnnotation(annotation, animated: false)
    if let cluster = annotation as? MKClusterAnnotation {
      let padding = UIEdgeInsets(top: 80, left: 60, bottom: 220, right: 60)
      map.showAnnotations(cluster.memberAnnotations, animated: true)
      map.setVisibleMapRect(map.visibleMapRect, edgePadding: padding, animated: true)
      return
    }
    guard let station = annotation as? StationAnnotation, let callback = onSelect else { return }
    do {
      try callback.callSync(station.id)
    } catch {
      UIErrorHandler.report(error)
    }
  }

  fileprivate func regionChanged() {
    guard let callback = onRegionChange else { return }
    let region = map.region
    do {
      try callback.callSync(
        MapRegion(latitude: region.center.latitude, longitude: region.center.longitude, latitudeDelta: region.span.latitudeDelta, longitudeDelta: region.span.longitudeDelta))
    } catch {
      UIErrorHandler.report(error)
    }
  }
}

/// MKMapViewDelegate, kept apart so the hybrid object needs no NSObject base.
private final class MapCoordinator: NSObject, MKMapViewDelegate {
  weak var owner: HybridNativeMap?

  func mapView(_ mapView: MKMapView, viewFor annotation: MKAnnotation) -> MKAnnotationView? {
    owner?.viewFor(annotation)
  }

  func mapView(_ mapView: MKMapView, didSelect annotation: MKAnnotation) {
    owner?.didSelect(annotation)
  }

  func mapView(_ mapView: MKMapView, regionDidChangeAnimated animated: Bool) {
    owner?.regionChanged()
  }
}
