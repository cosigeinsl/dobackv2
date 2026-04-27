import SwiftUI

struct AccountView: View {
    @ObservedObject var viewModel: AccountViewModel

    var body: some View {
        ZStack {
            EnterpriseTheme.screenBackground()
            VStack(spacing: 20) {
                Image(systemName: "person.crop.circle")
                    .font(.system(size: 44))
                    .foregroundStyle(EnterpriseTheme.accent)
                Text("Account & settings")
                    .font(.title2.weight(.semibold))
                    .foregroundStyle(EnterpriseTheme.textPrimary)
                Text("Profile, support, and app configuration arrive in Phase 3.")
                    .font(.subheadline)
                    .foregroundStyle(EnterpriseTheme.textSecondary)
                    .multilineTextAlignment(.center)
                    .padding(.horizontal, 32)
            }
        }
    }
}

#Preview {
    AccountView(viewModel: AccountViewModel())
}
