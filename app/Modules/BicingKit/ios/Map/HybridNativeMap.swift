internal import Foundation
internal import MapKit
internal import NitroModules
internal import NitroUIRenderer
internal import UIKit

final class HybridNativeMap: HybridNativeMapSpec {
  typealias AllowedChildrenType = Never

  let view = MapContainer()
  let layoutNode = LayoutNode()
  var parentReference: (any HybridViewSpec)?
  var gestureRecognizers: [any HybridGestureRecognizerSpec] = []

  private let map = MKMapView()
  private let coordinator = MapCoordinator()
  private var stations: [String: StationAnnotation] = [:]
  private var style = PinStyle()
  private var needsRestyle = false
  /// Group badges handed out, to redraw their sums when counts change (MapKit keeps cluster annotations to itself).
  private let clusterViews = NSHashTable<StationClusterView>.weakObjects()
  private var onSelect: (any Callback<String, Void>)?
  private var onRegionChange: (any Callback<MapRegion, Void>)?

  override init() throws {
    try super.init()
    view.clipsToBounds = true
    view.map = map
    map.showsCompass = false
    map.isPitchEnabled = false
    map.pointOfInterestFilter = MKPointOfInterestFilter(including: [.publicTransport, .park])
    map.register(StationPinView.self, forAnnotationViewWithReuseIdentifier: StationPinView.reuseId)
    map.register(StationClusterView.self, forAnnotationViewWithReuseIdentifier: StationClusterView.reuseId)
    // Central Barcelona until JavaScript moves the map, set once the map has a size (see `MapContainer`).
    view.pendingRegion = MKCoordinateRegion(
      center: CLLocationCoordinate2D(latitude: 41.3887, longitude: 2.1700), span: MKCoordinateSpan(latitudeDelta: 0.035, longitudeDelta: 0.035))
    map.delegate = coordinator
    view.addSubview(map)
    coordinator.owner = self
  }

  deinit {
    map.delegate = nil
  }

  var mode: String = "bikes" {
    didSet { if mode != oldValue { needsRestyle = true } }
  }

  var bikeType: String = "any" {
    didSet { if bikeType != oldValue { needsRestyle = true } }
  }

  var palette: String = "" {
    didSet { if palette != oldValue { needsRestyle = true } }
  }

  var selectedId: String = "" {
    didSet {
      guard selectedId != oldValue else { return }
      ungroupTried = nil
      var hidden: [StationAnnotation] = []
      for id in [oldValue, selectedId] where id.isEmpty == false {
        guard let station = stations[id] else { continue }
        station.selected = id == selectedId
        if station.selected, needsReAdd(station) {
          hidden.append(station)
        } else if let pin = map.view(for: station) as? StationPinView {
          // Restyled in place: size, `clusteringIdentifier` and priority. Removing and adding it again would make
          // MapKit group the stations around it afresh, which splits neighbouring groups with no zoom.
          pin.configure()
        }
      }
      // A station folded into a group (or hidden by a collision) has no view of its own to change: only adding the
      // annotation again takes it out. Its view is configured afresh, as selected, in `viewFor`.
      guard hidden.isEmpty == false else { return }
      map.removeAnnotations(hidden)
      map.addAnnotations(hidden)
    }
  }

  /// The selected station that was last taken out of a group by `viewFor`, so it is tried once per selection.
  private var ungroupTried: String?

  /// Whether `station` has no view of its own on the map: it is in a group, hidden by a collision, or off screen.
  private func needsReAdd(_ station: StationAnnotation) -> Bool {
    if map.view(for: station) == nil { return true }
    return map.annotations.contains { annotation in
      guard let cluster = annotation as? MKClusterAnnotation else { return false }
      return cluster.memberAnnotations.contains { $0 === station }
    }
  }

  /// Takes the selected station out of a group MapKit put it in after it was restyled in place.
  private func ungroup(_ station: StationAnnotation) {
    guard station.selected, stations[station.id] === station else { return }
    map.removeAnnotation(station)
    map.addAnnotation(station)
  }

  /// Comma-separated station ids.
  var favouriteIds: String = "" {
    didSet {
      guard favouriteIds != oldValue else { return }
      favourites = Set(favouriteIds.split(separator: ",").map { String($0) })
      var changed: [StationAnnotation] = []
      for station in stations.values where station.favourite != favourites.contains(station.id) {
        station.favourite.toggle()
        changed.append(station)
      }
      for station in changed {
        (map.view(for: station) as? StationPinView)?.configure()
      }
    }
  }

  private var favourites = Set<String>()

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
    DispatchQueue.main.async { [view, map] in
      // Not laid out yet: the container sets it, unanimated, with the first size.
      if map.bounds.isEmpty {
        view.pendingRegion = target
      } else {
        view.pendingRegion = nil
        map.setRegion(target, animated: animated)
      }
    }
  }

  // Runs after a commit has set every prop: a mode, bike-type or colour change is one pass over the rings.
  func afterUpdate() {
    guard needsRestyle else { return }
    needsRestyle = false
    let next = PinStyle.from(palette: palette, docks: mode == "docks", bikeType: BikeType(rawValue: bikeType) ?? .any)
    var sameColours = next
    sameColours.docks = style.docks
    sameColours.bikeType = style.bikeType
    let coloursChanged = sameColours != style
    style = next
    var changed: [StationAnnotation] = []
    for station in stations.values where station.restyle(style) || coloursChanged { changed.append(station) }
    redraw(changed)
  }

  /// `id,lat,lon` per line. Stations kept by id keep their counts and their annotation.
  func setStations(stations text: String) throws {
    var seen = Set<String>()
    var added: [StationAnnotation] = []
    for line in text.split(separator: "\n", omittingEmptySubsequences: true) {
      let fields = line.split(separator: ",", omittingEmptySubsequences: false)
      guard fields.count >= 3, let lat = Double(fields[1]), let lon = Double(fields[2]) else { continue }
      let id = String(fields[0])
      seen.insert(id)
      let coordinate = CLLocationCoordinate2D(latitude: lat, longitude: lon)
      if let existing = stations[id] {
        if existing.coordinate.latitude != lat || existing.coordinate.longitude != lon { existing.coordinate = coordinate }
      } else {
        let station = StationAnnotation(id: id, coordinate: coordinate)
        station.selected = id == selectedId
        station.favourite = favourites.contains(id)
        station.restyle(style)
        stations[id] = station
        added.append(station)
      }
    }
    let gone = stations.values.filter { seen.contains($0.id) == false }
    for station in gone { stations.removeValue(forKey: station.id) }
    if gone.isEmpty == false { map.removeAnnotations(gone) }
    if added.isEmpty == false { map.addAnnotations(added) }
  }

  /// `id,bikes,electric,docks,inService` per line, only the stations whose counts changed.
  func updateCounts(counts text: String) throws {
    var changed: [StationAnnotation] = []
    for line in text.split(separator: "\n", omittingEmptySubsequences: true) {
      let fields = line.split(separator: ",", omittingEmptySubsequences: false)
      guard fields.count >= 5, let station = stations[String(fields[0])] else { continue }
      let next = StationCounts(bikes: Int(fields[1]) ?? 0, electric: Int(fields[2]) ?? 0, docks: Int(fields[3]) ?? 0, inService: fields[4] == "1", known: true)
      guard next != station.counts else { continue }
      station.counts = next
      if station.restyle(style) { changed.append(station) }
    }
    redraw(changed)
  }

  /// Redraws the rings of `changed` that have a view (the ones on screen), and the group rings, which sum their members.
  private func redraw(_ changed: [StationAnnotation]) {
    guard changed.isEmpty == false else { return }
    for station in changed {
      guard let pin = map.view(for: station) as? StationPinView else { continue }
      pin.style = style
      pin.configure()
    }
    for view in clusterViews.allObjects where view.annotation != nil {
      view.style = style
      view.configure()
    }
  }

  fileprivate func viewFor(_ annotation: MKAnnotation) -> MKAnnotationView? {
    if annotation is MKUserLocation { return nil }
    if let cluster = annotation as? MKClusterAnnotation {
      // In case MapKit kept the identifier a selected view had before it was restyled in place and grouped it anyway
      // on a later pass (a zoom): take it back out, once, after this pass.
      if let selected = cluster.memberAnnotations.first(where: { ($0 as? StationAnnotation)?.selected == true }) as? StationAnnotation,
        ungroupTried != selected.id
      {
        ungroupTried = selected.id
        DispatchQueue.main.async { [weak self] in self?.ungroup(selected) }
      }
      let view = map.dequeueReusableAnnotationView(withIdentifier: StationClusterView.reuseId, for: cluster)
      if let badge = view as? StationClusterView {
        badge.style = style
        badge.configure()
        clusterViews.add(badge)
      }
      return view
    }
    guard let station = annotation as? StationAnnotation else { return nil }
    let view = map.dequeueReusableAnnotationView(withIdentifier: StationPinView.reuseId, for: station)
    if let pin = view as? StationPinView {
      pin.style = style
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

/// The map's host view. It lays the map out itself and gives it its first region only once it has a real size: MapKit
/// fits a region to the view's size, and a region set on a zero-sized map has no zoom level to fit (a cold launch once
/// came up with a blank map; see the commit that added this).
final class MapContainer: UIView {
  weak var map: MKMapView?
  /// The region to show once the map has a size: Barcelona at first, or the last one JavaScript asked for before then.
  var pendingRegion: MKCoordinateRegion?

  override func layoutSubviews() {
    super.layoutSubviews()
    guard let map = map else { return }
    if map.frame != bounds { map.frame = bounds }
    guard bounds.isEmpty == false, let region = pendingRegion else { return }
    pendingRegion = nil
    map.setRegion(region, animated: false)
  }
}

/// MKMapViewDelegate, kept apart so the hybrid object needs no NSObject base.
private final class MapCoordinator: NSObject, MKMapViewDelegate {
  weak var owner: HybridNativeMap?

  func mapView(_ mapView: MKMapView, viewFor annotation: MKAnnotation) -> MKAnnotationView? {
    owner?.viewFor(annotation)
  }

  /// The user's location dot (MapKit's own view, as `viewFor` returns nil for it) is raised to `.max`, so the selected
  /// station's ring, one below, never covers it.
  func mapView(_ mapView: MKMapView, didAdd views: [MKAnnotationView]) {
    for view in views where view.annotation is MKUserLocation {
      view.zPriority = .max
    }
  }

  func mapView(_ mapView: MKMapView, didSelect annotation: MKAnnotation) {
    owner?.didSelect(annotation)
  }

  func mapView(_ mapView: MKMapView, regionDidChangeAnimated animated: Bool) {
    owner?.regionChanged()
  }
}
