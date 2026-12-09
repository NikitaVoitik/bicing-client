internal import MapKit
internal import UIKit

/// A round badge with the station's count, in the station's colour.
final class StationPinView: MKAnnotationView {
  static let reuseId = "station"
  static let clusterId = "stations"

  private static let smallFont = UIFont.monospacedDigitSystemFont(ofSize: 12, weight: .bold)
  private static let bigFont = UIFont.monospacedDigitSystemFont(ofSize: 16, weight: .bold)

  private let badge = UIView()
  private let text = UILabel()
  private var big = false

  override init(annotation: MKAnnotation?, reuseIdentifier: String?) {
    super.init(annotation: annotation, reuseIdentifier: reuseIdentifier)
    clusteringIdentifier = Self.clusterId
    collisionMode = .circle
    badge.layer.borderColor = UIColor.white.cgColor
    badge.layer.borderWidth = 2
    badge.layer.shadowColor = UIColor.black.cgColor
    badge.layer.shadowOpacity = 0.25
    badge.layer.shadowRadius = 2
    badge.layer.shadowOffset = CGSize(width: 0, height: 1)
    text.textColor = .white
    text.textAlignment = .center
    text.adjustsFontSizeToFitWidth = true
    text.minimumScaleFactor = 0.6
    addSubview(badge)
    badge.addSubview(text)
    configure()
  }

  required init?(coder: NSCoder) { nil }

  override var annotation: MKAnnotation? {
    didSet { configure() }
  }

  override func prepareForReuse() {
    super.prepareForReuse()
    big = false
  }

  func setBig(_ on: Bool) {
    guard on != big else { return }
    big = on
    configure()
  }

  func configure() {
    guard let station = annotation as? StationAnnotation else { return }
    let size: CGFloat = big ? 42 : 30
    frame = CGRect(x: 0, y: 0, width: size, height: size)
    badge.frame = bounds
    badge.layer.cornerRadius = size / 2
    badge.backgroundColor = station.color
    badge.alpha = station.dim ? 0.45 : 1
    text.frame = bounds.insetBy(dx: 4, dy: 4)
    text.font = big ? Self.bigFont : Self.smallFont
    text.text = station.label
    displayPriority = big ? .required : .defaultHigh
    zPriority = big ? .max : .defaultUnselected
    accessibilityLabel = station.label
  }
}

/// A group of stations too close to draw apart: the sum of their counts, in a neutral badge.
final class StationClusterView: MKAnnotationView {
  static let reuseId = "cluster"

  private static let font = UIFont.monospacedDigitSystemFont(ofSize: 13, weight: .bold)

  private let badge = UIView()
  private let text = UILabel()

  override init(annotation: MKAnnotation?, reuseIdentifier: String?) {
    super.init(annotation: annotation, reuseIdentifier: reuseIdentifier)
    collisionMode = .circle
    displayPriority = .defaultHigh
    badge.layer.borderColor = UIColor.white.cgColor
    badge.layer.borderWidth = 2
    badge.backgroundColor = UIColor(white: 0.18, alpha: 0.92)
    text.textColor = .white
    text.textAlignment = .center
    text.adjustsFontSizeToFitWidth = true
    text.minimumScaleFactor = 0.6
    addSubview(badge)
    badge.addSubview(text)
    configure()
  }

  required init?(coder: NSCoder) { nil }

  override var annotation: MKAnnotation? {
    didSet { configure() }
  }

  func configure() {
    guard let cluster = annotation as? MKClusterAnnotation else { return }
    let stations = cluster.memberAnnotations.compactMap { $0 as? StationAnnotation }
    let total = stations.reduce(0) { $0 + $1.value }
    let size: CGFloat = stations.count > 20 ? 46 : stations.count > 6 ? 40 : 34
    frame = CGRect(x: 0, y: 0, width: size, height: size)
    badge.frame = bounds
    badge.layer.cornerRadius = size / 2
    text.frame = bounds.insetBy(dx: 5, dy: 5)
    text.font = Self.font
    text.text = String(total)
    accessibilityLabel = "\(stations.count) stations, \(total)"
  }
}
