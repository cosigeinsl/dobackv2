import Foundation

enum AppTab: String, CaseIterable, Identifiable {
    case platform
    case simulator
    case account

    var id: String { rawValue }

    var title: String {
        switch self {
        case .platform: return "Platform"
        case .simulator: return "Simulator"
        case .account: return "Account"
        }
    }

    var systemImage: String {
        switch self {
        case .platform: return "globe"
        case .simulator: return "gauge.with.dots.needle.67percent"
        case .account: return "person.crop.circle"
        }
    }
}
