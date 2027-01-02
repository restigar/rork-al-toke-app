import SwiftUI

/// Router raíz: splash → bienvenida (sin sesión) o pestañas según el rol.
struct ContentView: View {
    @Environment(AppState.self) private var appState
    @Environment(\.openURL) private var openURL
    @State private var actualizacion: SupabaseService.ConfigVersion?

    private var versionActual: String {
        Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "1.0.0"
    }

    var body: some View {
        Group {
            if appState.isLoading {
                splash
            } else if let perfil = appState.perfil {
                if perfil.esComercio {
                    ComercioDashboardView()
                } else {
                    ClienteTabView()
                }
            } else {
                WelcomeView()
            }
        }
        .animation(.easeInOut(duration: 0.2), value: appState.isLoading)
        .animation(.easeInOut(duration: 0.2), value: appState.isLoggedIn)
        .task { actualizacion = await SupabaseService.actualizacionObligatoria(actual: versionActual) }
        .overlay {
            if let actualizacion { avisoActualizacion(actualizacion) }
        }
    }

    private func avisoActualizacion(_ config: SupabaseService.ConfigVersion) -> some View {
        ZStack {
            Color.brand.ignoresSafeArea()
            VStack(spacing: 16) {
                Image(systemName: "exclamationmark.circle.fill")
                    .font(.system(size: 60))
                    .foregroundStyle(.mint)
                Text(Idioma.t("Actualización requerida", "Update required", "Atualização necessária", "Mise à jour requise"))
                    .font(.title2.bold())
                Text(config.mensaje)
                    .multilineTextAlignment(.center)
                Text("Versión actual: \(versionActual) · Requerida: \(config.minima)")
                    .font(.footnote)
                if let url = URL(string: config.tienda) {
                    Button(Idioma.t("Actualizar ahora", "Update now", "Atualizar agora", "Mettre à jour")) { openURL(url) }
                        .buttonStyle(.borderedProminent)
                        .tint(.mint)
                }
            }
            .foregroundStyle(.white)
            .padding(32)
        }
    }

    private var splash: some View {
        ZStack {
            Color.brand.ignoresSafeArea()
            VStack(spacing: 12) {
                Image(systemName: "bolt.fill")
                    .font(.system(size: 56))
                    .foregroundStyle(.mint)
                Text("Al Toke")
                    .font(.system(size: 34, weight: .bold))
                    .foregroundStyle(.white)
                ProgressView()
                    .tint(.white)
                    .padding(.top, 8)
            }
        }
    }
}
