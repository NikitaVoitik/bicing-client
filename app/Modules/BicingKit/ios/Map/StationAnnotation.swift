internal import Foundation
internal import MapKit
internal import UIKit

/// The counts a ring is drawn from. `known` is false until the first counts for the station arrive.
/// Mechanical bikes are `bikes - electric`.
struct StationCounts: Equatable {
  var bikes = 0
  var electric = 0
  var docks = 0
  var inService = false
  var known = false

  var mechanical: Int { max(0, bikes - electric) }
}

/// Which bikes the number in a ring counts.
enum BikeType: String {
  case any
  case ebike
  case mechanical
}

/// How rings are drawn: which count, and the colours. Shared by every ring, so a switch is one pass with no per-pin data.
struct PinStyle: Equatable {
  var docks = false
  var bikeType = BikeType.any
  /// The mechanical arc, and the free-docks arc in docks mode (the legend's green).
  var plenty = UIColor(red: 0.18, green: 0.54, blue: 0.28, alpha: 1)
  /// 1 to 4. Kept for the palette's order; rings no longer colour their arcs by level.
  var few = UIColor(red: 0.79, green: 0.54, blue: 0.04, alpha: 1)
  /// None (kept for the palette's order; a none ring is drawn in `outline`, dashed).
  var none = UIColor(red: 0.82, green: 0.23, blue: 0.16, alpha: 1)
  /// Out of service, no counts yet, a none ring, and arcs of bikes the number does not count.
  var outline = UIColor(white: 0.48, alpha: 1)
  var ebike = UIColor(red: 0.18, green: 0.5, blue: 0.71, alpha: 1)
  var track = UIColor(white: 0.88, alpha: 1)
  var ink = UIColor(white: 0.1, alpha: 1)
  var disc = UIColor.white

  /// `plenty,few,none,outline[,ebike,track,ink,disc]`, `#RRGGBB` each. Fewer than four colours keeps the defaults.
  static func from(palette: String, docks: Bool, bikeType: BikeType) -> PinStyle {
    var style = PinStyle()
    style.docks = docks
    style.bikeType = bikeType
    let colors = palette.split(separator: ",").map { UIColor(hex: String($0)) }
    guard colors.count >= 4 else { return style }
    style.plenty = colors[0]
    style.few = colors[1]
    style.none = colors[2]
    style.outline = colors[3]
    if colors.count >= 8 {
      style.ebike = colors[4]
      style.track = colors[5]
      style.ink = colors[6]
      style.disc = colors[7]
    }
    return style
  }
}

/// The level of the number in a ring. It is not shown by colour: the number says it, a none ring is dashed and
/// smaller, and the arc length shows how full the rack is.
enum RingLevel: Equatable {
  case unknown
  case closed
  case empty
  case few
  case plenty

  init(count: Int) {
    self = count <= 0 ? .empty : count <= 4 ? .few : .plenty
  }
}

/// Everything a ring shows. Two stations with equal looks draw the same, so a count change that leaves the look
/// alone redraws nothing.
struct RingLook: Equatable {
  var level = RingLevel.unknown
  var label = "–"
  /// The number, for group sums: 0 when unknown or out of service.
  var value = 0
  /// Bikes mode: the mechanical and e-bike arcs. Docks mode: `docks` alone.
  var mechanical = 0
  var electric = 0
  var docks = 0
  var showsDocks = false
  /// In bikes mode, which kinds the number counts (the other kind's arc is drawn muted).
  var bikeType = BikeType.any

  /// A station's look under `style`.
  init(counts: StationCounts, style: PinStyle) {
    showsDocks = style.docks
    bikeType = style.bikeType
    guard counts.known else { return }
    guard counts.inService else {
      level = .closed
      label = "×"
      return
    }
    mechanical = counts.mechanical
    electric = counts.electric
    docks = counts.docks
    let count: Int
    if style.docks {
      count = counts.docks
    } else {
      switch style.bikeType {
      case .any: count = counts.bikes
      case .ebike: count = counts.electric
      case .mechanical: count = counts.mechanical
      }
    }
    level = RingLevel(count: count)
    label = String(count)
    value = count
  }

  /// A group's look: the members' counts summed (out-of-service and unknown members add nothing).
  init(group: [StationAnnotation], style: PinStyle) {
    var sum = StationCounts(bikes: 0, electric: 0, docks: 0, inService: true, known: true)
    for station in group where station.counts.known && station.counts.inService {
      sum.bikes += station.counts.bikes
      sum.electric += station.counts.electric
      sum.docks += station.counts.docks
    }
    self.init(counts: sum, style: style)
  }

  var dim: Bool { level == .unknown || level == .closed }
  /// Empty, closed and unknown stations draw as a smaller ring so the stations with bikes stand out.
  var small: Bool { level == .unknown || level == .closed || level == .empty }
}

final class StationAnnotation: NSObject, MKAnnotation {
  let id: String
  @objc dynamic var coordinate: CLLocationCoordinate2D
  var counts = StationCounts()
  /// The station the app has selected: drawn larger, on top, and never folded into a group.
  var selected = false
  /// One of the owner's favourites: wins a collision with an ordinary station.
  var favourite = false
  /// Worked out from `counts` and the style by `restyle`.
  private(set) var look = RingLook(counts: StationCounts(), style: PinStyle())

  /// The number the ring shows, for group sums; 0 when unknown or out of service.
  var value: Int { look.value }

  init(id: String, coordinate: CLLocationCoordinate2D) {
    self.id = id
    self.coordinate = coordinate
    super.init()
  }

  /// Recomputes the look. Returns whether anything visible changed.
  @discardableResult
  func restyle(_ style: PinStyle) -> Bool {
    let next = RingLook(counts: counts, style: style)
    guard next != look else { return false }
    look = next
    return true
  }
}

extension UIColor {
  /// `#RRGGBB` or `#RRGGBBAA`; anything else is grey.
  convenience init(hex: String) {
    var text = hex.trimmingCharacters(in: .whitespaces)
    if text.hasPrefix("#") { text.removeFirst() }
    var value: UInt64 = 0
    guard (text.count == 6 || text.count == 8), Scanner(string: text).scanHexInt64(&value) else {
      self.init(white: 0.5, alpha: 1)
      return
    }
    if text.count == 6 { value = (value << 8) | 0xFF }
    self.init(
      red: CGFloat((value >> 24) & 0xFF) / 255,
      green: CGFloat((value >> 16) & 0xFF) / 255,
      blue: CGFloat((value >> 8) & 0xFF) / 255,
      alpha: CGFloat(value & 0xFF) / 255)
  }
}
