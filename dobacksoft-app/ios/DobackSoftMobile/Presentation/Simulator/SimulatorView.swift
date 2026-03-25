import SwiftUI

struct SimulatorView: View {
    @ObservedObject var viewModel: SimulatorViewModel

    var body: some View {
        ZStack {
            EnterpriseTheme.screenBackground()
            VStack(spacing: 20) {
                Image(systemName: "gauge.with.dots.needle.67percent")
                    .font(.system(size: 44))
                    .foregroundStyle(EnterpriseTheme.accent)
                Text("Vehicle stability training")
                    .font(.title2.weight(.semibold))
                    .foregroundStyle(EnterpriseTheme.textPrimary)
                Text("Native simulator module — structure only in Phase 1.")
                    .font(.subheadline)
                    .foregroundStyle(EnterpriseTheme.textSecondary)
                    .multilineTextAlignment(.center)
                    .padding(.horizontal, 32)
            }
        }
    }
}

#Preview {
    SimulatorView(viewModel: SimulatorViewModel())
}
