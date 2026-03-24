import SwiftUI

struct MainTabView: View {
    @State private var selectedTab: AppTab = .platform

    var body: some View {
        TabView(selection: $selectedTab) {
            PlatformView(viewModel: PlatformViewModel())
                .tabItem { Label(AppTab.platform.title, systemImage: AppTab.platform.systemImage) }
                .tag(AppTab.platform)

            SimulatorView(viewModel: SimulatorViewModel())
                .tabItem { Label(AppTab.simulator.title, systemImage: AppTab.simulator.systemImage) }
                .tag(AppTab.simulator)

            AccountView(viewModel: AccountViewModel())
                .tabItem { Label(AppTab.account.title, systemImage: AppTab.account.systemImage) }
                .tag(AppTab.account)
        }
        .tint(EnterpriseTheme.accent)
    }
}

#Preview {
    MainTabView()
}
