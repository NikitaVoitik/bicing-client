internal import Foundation
internal import MapKit
internal import UIKit

/// The counts a pin is drawn from. `known` is false until the first counts for the station arrive.
struct StationCounts: Equatable {
  var bikes = 0
  var electric = 0
  var docks = 0
  var inService = false
  var known = false
}

/// How pins are drawn: which count, and the colours. Shared by every pin, so a switch is one pass with no per-pin data.
struct PinStyle: Equatable {
  var docks = false
  var ebikesOnly = false
  var good = UIColor(red: 0.2, green: 0.6, blue: 0.3, alpha: 1)
  var warn = UIColor(red: 0.9, green: 0.6, blue: 0.1, alpha: 1)
  var bad = UIColor(red: 0.85, green: 0.25, blue: 0.2, alpha: 1)
  var outline = UIColor(white: 0.6, alpha: 1)
}

final class StationAnnotation: NSObject, MKAnnotation {
  let id: String
  @objc dynamic var coordinate: CLLocationCoordinate2D
  var counts = StationCounts()
  /// Worked out from `counts` and the style by `restyle`.
  private(set) var label = "–"
  private(set) var color = UIColor(white: 0.6, alpha: 1)
  private(set) var dim = true
  /// The number the pin shows, for group sums; 0 when unknown or out of service.
  private(set) var value = 0

  init(id: String, coordinate: CLLocationCoordinate2D) {
    self.id = id
    self.coordinate = coordinate
    super.init()
  }

  /// Recomputes label, colour and dim. Returns whether anything visible changed.
  @discardableResult
  func restyle(_ style: PinStyle) -> Bool {
    let count = style.docks ? counts.docks : style.ebikesOnly ? counts.electric : counts.bikes
    let nextLabel: String
    let nextColor: UIColor
    if counts.known == false {
      nextLabel = "–"
      nextColor = style.outline
    } else if counts.inService == false {
      nextLabel = "×"
      nextColor = style.outline
    } else {
      nextLabel = String(count)
      nextColor = count == 0 ? style.bad : count <= 2 ? style.warn : style.good
    }
    let nextDim = counts.known == false || counts.inService == false
    let nextValue = counts.known && counts.inService ? count : 0
    let changed = nextLabel != label || nextColor != color || nextDim != dim
    label = nextLabel
    color = nextColor
    dim = nextDim
    value = nextValue
    return changed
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
