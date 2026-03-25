import SwiftUI

struct PlatformView: View {
    @ObservedObject var viewModel: PlatformViewModel

    var body: some View {
        ZStack {
            EnterpriseTheme.screenBackground()
            VStack(spacing: 20) {
                Image(systemName: "globe")
                    .font(.system(size: 44))
                    .foregroundStyle(EnterpriseTheme.accent)
                Text("DobackSoft Platform")
                    .font(.title2.weight(.semibold))
                    .foregroundStyle(EnterpriseTheme.textPrimary)
                Text("Native workspace: dashboard and modules connect here — no embedded web shell.")
                    .font(.subheadline)
                    .foregroundStyle(EnterpriseTheme.textSecondary)
                    .multilineTextAlignment(.center)
                    .padding(.horizontal, 32)
            }
        }
    }
}

#Preview {
    PlatformView(viewModel: PlatformViewModel())
}
