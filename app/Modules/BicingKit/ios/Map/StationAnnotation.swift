internal import Foundation
internal import MapKit
internal import UIKit

/// One station pin as JavaScript describes it.
struct MapPinSpec: Decodable, Equatable {
  let id: String
  let lat: Double
  let lon: Double
  let label: String
  let color: String
  let dim: Bool?
}

final class StationAnnotation: NSObject, MKAnnotation {
  let id: String
  @objc dynamic var coordinate: CLLocationCoordinate2D
  var label: String
  var color: UIColor
  var dim: Bool
  var spec: MapPinSpec

  init(_ spec: MapPinSpec) {
    id = spec.id
    coordinate = CLLocationCoordinate2D(latitude: spec.lat, longitude: spec.lon)
    label = spec.label
    color = UIColor(hex: spec.color)
    dim = spec.dim ?? false
    self.spec = spec
    super.init()
  }

  func update(_ next: MapPinSpec) {
    if next.lat != spec.lat || next.lon != spec.lon {
      coordinate = CLLocationCoordinate2D(latitude: next.lat, longitude: next.lon)
    }
    label = next.label
    color = UIColor(hex: next.color)
    dim = next.dim ?? false
    spec = next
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
