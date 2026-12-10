internal import MapKit
internal import UIKit

/// The layers of one ring: a filled centre with the one drop shadow, the track (free docks), and two arcs (mechanical
/// then e-bike, or free docks alone in docks mode). The arcs share the track's full-circle path and are cut with
/// `strokeStart` / `strokeEnd`, so a count change sets four numbers and rebuilds no path. Paths change only with size.
final class RingLayers {
  /// Holds the layers and the number, so the whole ring fades as one (MapKit animates the annotation view's own alpha).
  let view = UIView()
  let disc = CAShapeLayer()
  let track = CAShapeLayer()
  let first = CAShapeLayer()
  let second = CAShapeLayer()
  let text = UILabel()
  private var size: CGFloat = 0
  private var lineWidth: CGFloat = 0
  private var dash: [NSNumber] = []

  /// Fraction of the circle each non-empty arc is at least, so one bike in a 30-dock rack still shows.
  static let minimumArc: CGFloat = 0.07
  /// Fraction of the circle left blank at each end of an arc, where two arcs meet.
  static let gap: CGFloat = 0.012

  init(in host: UIView) {
    view.isUserInteractionEnabled = false
    view.backgroundColor = .clear
    disc.shadowColor = UIColor.black.cgColor
    disc.shadowOpacity = 0.25
    disc.shadowRadius = 2
    disc.shadowOffset = CGSize(width: 0, height: 1)
    for arc in [track, first, second] {
      arc.fillColor = nil
      arc.lineCap = .butt
    }
    view.layer.addSublayer(disc)
    view.layer.addSublayer(track)
    view.layer.addSublayer(first)
    view.layer.addSublayer(second)
    text.textAlignment = .center
    text.adjustsFontSizeToFitWidth = true
    text.minimumScaleFactor = 0.6
    text.baselineAdjustment = .alignCenters
    view.addSubview(text)
    host.addSubview(view)
  }

  /// Sizes the layers for a ring `size` points wide drawn with `lineWidth` arcs. Free when nothing changed.
  func layout(size: CGFloat, lineWidth: CGFloat) {
    guard size != self.size || lineWidth != self.lineWidth else { return }
    self.size = size
    self.lineWidth = lineWidth
    let bounds = CGRect(x: 0, y: 0, width: size, height: size)
    view.frame = bounds
    let centre = CGPoint(x: size / 2, y: size / 2)
    let discPath = UIBezierPath(ovalIn: bounds.insetBy(dx: 0.5, dy: 0.5)).cgPath
    disc.frame = bounds
    disc.path = discPath
    disc.shadowPath = discPath
    // Clockwise from 12 o'clock, so strokeEnd 0.25 ends at 3 o'clock.
    let radius = size / 2 - lineWidth / 2 - 1
    let ring = UIBezierPath(arcCenter: centre, radius: radius, startAngle: -.pi / 2, endAngle: 1.5 * .pi, clockwise: true).cgPath
    for arc in [track, first, second] {
      arc.frame = bounds
      arc.path = ring
      arc.lineWidth = lineWidth
    }
    let circumference = 2 * CGFloat.pi * radius
    dash = [NSNumber(value: Double(circumference / 12 * 0.55)), NSNumber(value: Double(circumference / 12 * 0.45))]
    let inset = lineWidth + 3
    text.frame = bounds.insetBy(dx: inset, dy: inset)
  }

  /// Draws `look` with `style`'s colours. `inverted`: a group of stations, drawn with an ink centre and a light number.
  func apply(_ look: RingLook, style: PinStyle, font: UIFont, inverted: Bool) {
    CATransaction.begin()
    CATransaction.setDisableActions(true)
    defer { CATransaction.commit() }

    view.alpha = look.dim ? 0.55 : 1
    disc.fillColor = (inverted ? style.ink : style.disc).cgColor
    let quiet = look.level == .empty || look.dim
    track.strokeColor = (quiet ? style.outline : style.track).cgColor
    track.lineDashPattern = look.level == .empty ? dash : nil
    text.font = font
    text.text = look.label
    text.textColor = inverted ? style.disc : quiet ? style.outline : style.ink

    // The arcs' colours say what kind they count, as the legend does (green mechanical or free docks, blue e-bikes),
    // never how many: the number in the centre says that, and the arc's length shows how full the rack is.
    let kindColor = style.plenty

    guard look.dim == false else {
      first.isHidden = true
      second.isHidden = true
      return
    }
    if look.showsDocks {
      setArcs(first: (look.docks, kindColor), second: nil, total: look.docks + look.mechanical + look.electric)
      return
    }
    // The arc of a kind the number does not count is drawn muted; the e-bike arc keeps its blue otherwise.
    let mechanicalColor = look.bikeType == .ebike ? style.outline.withAlphaComponent(0.55) : kindColor
    let electricColor = look.bikeType == .mechanical ? style.ebike.withAlphaComponent(0.4) : style.ebike
    setArcs(first: (look.mechanical, mechanicalColor), second: (look.electric, electricColor), total: look.mechanical + look.electric + look.docks)
  }

  private func setArcs(first a: (Int, UIColor), second b: (Int, UIColor)?, total: Int) {
    let capacity = CGFloat(max(1, total))
    var start: CGFloat = 0
    let parts: [(CAShapeLayer, (Int, UIColor)?)] = [(first, a), (second, b)]
    for (layer, part) in parts {
      guard let part = part, part.0 > 0 else {
        layer.isHidden = true
        continue
      }
      let (count, color) = part
      let length = max(CGFloat(count) / capacity, Self.minimumArc)
      let end = min(1, start + length)
      // A full ring needs no gap; otherwise leave a sliver at both ends so the two arcs read apart.
      let full = start == 0 && end >= 1
      layer.isHidden = false
      layer.strokeStart = full ? 0 : start + Self.gap
      layer.strokeEnd = full ? 1 : max(start + Self.gap, end - Self.gap)
      layer.strokeColor = color.cgColor
      start = end
    }
  }
}

/// A station: a ring of its dock rack (mechanical arc in green, e-bike arc in blue, grey track for free docks) with the
/// count of the owner's bike type in the centre.
final class StationPinView: MKAnnotationView {
  static let reuseId = "station"
  static let clusterId = "stations"

  private static let fonts = (
    small: UIFont.monospacedDigitSystemFont(ofSize: 13, weight: .bold),
    smallWide: UIFont.monospacedDigitSystemFont(ofSize: 11.5, weight: .bold),
    tiny: UIFont.monospacedDigitSystemFont(ofSize: 10.5, weight: .semibold),
    big: UIFont.monospacedDigitSystemFont(ofSize: 20, weight: .bold)
  )

  /// Between `.defaultHigh` (a station with a number) and `.required` (the selected one).
  static let favouritePriority = MKFeatureDisplayPriority(rawValue: 900)
  /// Above other stations, below the selected one.
  static let favouriteZ = MKAnnotationViewZPriority(rawValue: MKAnnotationViewZPriority.defaultUnselected.rawValue + 1)
  /// Above every other station, below the user's location dot, which the map raises to `.max`.
  static let selectedZ = MKAnnotationViewZPriority(rawValue: MKAnnotationViewZPriority.max.rawValue - 1)

  private lazy var ring = RingLayers(in: self)
  /// Set by the map before `configure`: the style every ring shares.
  var style = PinStyle()

  override init(annotation: MKAnnotation?, reuseIdentifier: String?) {
    super.init(annotation: annotation, reuseIdentifier: reuseIdentifier)
    clusteringIdentifier = Self.clusterId
    collisionMode = .circle
    backgroundColor = .clear
    configure()
  }

  required init?(coder: NSCoder) { nil }

  override var annotation: MKAnnotation? {
    didSet { configure() }
  }

  /// Draws the station's ring and sets how it competes for room: the selected station is never grouped and always
  /// shown, favourites beat other stations, and rings with a number beat empty, closed and unknown ones. Overlapping
  /// stations are grouped (`clusteringIdentifier`), with circular collision bounds to match the ring.
  func configure() {
    guard let station = annotation as? StationAnnotation else { return }
    let look = station.look
    let big = station.selected
    // The view keeps the size of the unselected ring; the selected ring is drawn larger, centred, past its bounds.
    // MapKit sizes a view's collision footprint from its bounds (`.circle` is the circle inscribed in them), so a
    // larger frame here would push neighbouring pins and groups out of the way.
    let size: CGFloat = look.small ? 26 : 34
    let drawn: CGFloat = big ? 54 : size
    let line: CGFloat = big ? 6 : look.small ? 2.5 : 4.5
    // Only a real frame change moves the view: MapKit re-centres it on the coordinate.
    if bounds.size.width != size { frame = CGRect(x: 0, y: 0, width: size, height: size) }
    ring.layout(size: drawn, lineWidth: line)
    ring.view.center = CGPoint(x: size / 2, y: size / 2)
    let font = big ? Self.fonts.big : look.small ? Self.fonts.tiny : look.label.count > 1 ? Self.fonts.smallWide : Self.fonts.small
    ring.apply(look, style: style, font: font, inverted: false)
    // A change of selection restyles the view in place; a selected station hidden in a group is added again instead
    // (see `selectedId` in the map).
    clusteringIdentifier = big ? nil : Self.clusterId
    // The selected station takes no part in collisions: it can't be hidden, and it hides nothing (it is drawn on top
    // of its neighbours instead). `.required` stays as well, in case MapKit keeps the old collision mode until its next
    // pass.
    collisionMode = big ? .none : .circle
    displayPriority = big ? .required : station.favourite ? Self.favouritePriority : look.small ? .defaultLow : .defaultHigh
    // Above every station, one below the user's location dot (see `MapCoordinator.didAdd`).
    zPriority = big ? Self.selectedZ : station.favourite ? Self.favouriteZ : .defaultUnselected
    accessibilityLabel = Self.describe(look)
  }

  static func describe(_ look: RingLook) -> String {
    switch look.level {
    case .unknown: return "No counts yet"
    case .closed: return "Out of service"
    default:
      if look.showsDocks { return counted(look.docks, "free dock") }
      return "\(counted(look.mechanical, "mechanical bike")), \(counted(look.electric, "e-bike")), \(counted(look.docks, "free dock"))"
    }
  }

  /// A count and its noun, as the app's `counted` in TypeScript: `1 e-bike`, `0 e-bikes`.
  static func counted(_ count: Int, _ one: String, _ many: String? = nil) -> String {
    "\(count) \(count == 1 ? one : many ?? one + "s")"
  }
}

/// A group of stations too close to draw apart: one ring of their summed racks, with an ink centre so it reads as a
/// group, and the sum of their numbers.
final class StationClusterView: MKAnnotationView {
  static let reuseId = "cluster"

  private static let font = UIFont.monospacedDigitSystemFont(ofSize: 13, weight: .bold)

  private lazy var ring = RingLayers(in: self)
  var style = PinStyle()

  override init(annotation: MKAnnotation?, reuseIdentifier: String?) {
    super.init(annotation: annotation, reuseIdentifier: reuseIdentifier)
    collisionMode = .circle
    displayPriority = .defaultHigh
    backgroundColor = .clear
    configure()
  }

  required init?(coder: NSCoder) { nil }

  override var annotation: MKAnnotation? {
    didSet { configure() }
  }

  func configure() {
    guard let cluster = annotation as? MKClusterAnnotation else { return }
    let stations = cluster.memberAnnotations.compactMap { $0 as? StationAnnotation }
    let look = RingLook(group: stations, style: style)
    let size: CGFloat = stations.count > 20 ? 48 : stations.count > 6 ? 42 : 38
    if bounds.size.width != size { frame = CGRect(x: 0, y: 0, width: size, height: size) }
    ring.layout(size: size, lineWidth: 5)
    ring.apply(look, style: style, font: Self.font, inverted: true)
    accessibilityLabel = "\(StationPinView.counted(stations.count, "station")): \(StationPinView.describe(look))"
  }
}
