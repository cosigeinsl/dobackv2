import SwiftUI

enum EnterpriseTheme {
    static let accent = Color(red: 0.2, green: 0.55, blue: 0.95)
    static let backgroundPrimary = Color(red: 0.07, green: 0.08, blue: 0.10)
    static let backgroundSecondary = Color(red: 0.11, green: 0.12, blue: 0.15)
    static let textPrimary = Color(white: 0.95)
    static let textSecondary = Color(white: 0.55)

    static func screenBackground() -> some View {
        LinearGradient(
            colors: [backgroundPrimary, backgroundSecondary],
            startPoint: .top,
            endPoint: .bottom
        )
        .ignoresSafeArea()
    }
}
