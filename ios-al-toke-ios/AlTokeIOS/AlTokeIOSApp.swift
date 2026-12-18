import SwiftUI

@main
struct AlTokeIOSApp: App {
    @State private var appState = AppState.shared

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environment(appState)
                .task {
                    await appState.restaurarSesion()
                    LocationManager.shared.solicitarPermiso()
                }
        }
    }
}
