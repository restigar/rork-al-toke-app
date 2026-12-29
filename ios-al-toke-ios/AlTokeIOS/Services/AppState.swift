import Foundation
import CoreLocation

/// Estado global de sesión: sincroniza la sesión de Supabase con el perfil.
@Observable
final class AppState {
    static let shared = AppState()

    private(set) var perfil: UserProfile? {
        didSet { Task { await refrescarVerificacion() } }
    }
    private(set) var emailVerificado = false
    /// Perfil recién creado que espera a que se cierre la pantalla de verificación.
    private var porActivar: UserProfile?
    private(set) var isLoading = true

    var isLoggedIn: Bool { perfil != nil }

    private init() {}

    /// Restaura la sesión activa guardada al arrancar la app.
    func restaurarSesion() async {
        isLoading = true
        defer { isLoading = false }
        guard let usuario = SupabaseService.usuarioActualId else {
            perfil = nil
            return
        }
        do {
            perfil = try await SupabaseService.fetchPerfil(userId: usuario)
        } catch {
            print("⚠️ [AppState] No se pudo sincronizar el perfil: \(error.localizedDescription)")
            perfil = nil
        }
    }

    /// Registra un nuevo cliente o comercio: cuenta de Auth + documento en /users
    /// (uid de Auth como ID del documento, igual que exige el panel admin).
    /// Devuelve `false` si falta confirmar el correo con el código.
    func registrar(role: UserRole, email: String, password: String,
                   metadata: [String: Any] = [:],
                   armarPerfil: @MainActor (String, String) -> UserProfile) async throws -> Bool {
        var meta = metadata
        meta["type"] = role == .cliente ? "cliente" : "comercio"
        guard let uid = try await SupabaseService.signUp(email: email, password: password, metadata: meta) else {
            SupabaseService.guardarPendiente(armarPerfil("", ""), email: email)
            return false
        }
        // El trigger de Supabase crea la fila y asigna el número; completamos el resto.
        var numero = ""
        for _ in 0..<5 {
            if let creado = try? await SupabaseService.fetchPerfil(userId: uid) {
                numero = creado.numeroMostrado
                break
            }
            try? await Task.sleep(for: .milliseconds(500))
        }
        let nuevoPerfil = armarPerfil(uid, numero)
        try await SupabaseService.savePerfil(nuevoPerfil)
        porActivar = (try? await SupabaseService.fetchPerfil(userId: uid)) ?? nuevoPerfil
        return true
    }

    func refrescarVerificacion() async {
        emailVerificado = perfil == nil ? false : await SupabaseService.estaVerificado()
    }

    func activarPendiente() {
        if perfil == nil { perfil = porActivar }
        porActivar = nil
    }

    func confirmarCorreo(email: String, codigo: String) async throws {
        let usuario = try await SupabaseService.confirmarCodigo(email: email, codigo: codigo)
        await SupabaseService.marcarVerificado()
        try await cargarPerfil(usuario: usuario, email: email)
    }

    func iniciarSesion(email: String, password: String) async throws {
        let usuario = try await SupabaseService.signIn(email: email, password: password)
        try await cargarPerfil(usuario: usuario, email: email)
    }

    private func cargarPerfil(usuario: String, email: String) async throws {
        await SupabaseService.aplicarPendiente(email: email, userId: usuario)
        guard let perfilCargado = try await SupabaseService.fetchPerfil(userId: usuario) else {
            SupabaseService.signOut()
            throw AppError.perfilNoEncontrado
        }
        perfil = perfilCargado
    }

    func cerrarSesion() throws {
        SupabaseService.signOut()
        perfil = nil
    }

    func actualizarPerfil(_ nuevoPerfil: UserProfile) async throws {
        try await SupabaseService.savePerfil(nuevoPerfil)
        perfil = nuevoPerfil
    }

    func eliminarCuenta() async throws {
        guard let perfil else { return }
        try await SupabaseService.deleteAccount(userId: perfil.id, esComercio: perfil.esComercio)
        self.perfil = nil
    }

    func recargarPerfil() async {
        guard let usuario = SupabaseService.usuarioActualId else { return }
        perfil = try? await SupabaseService.fetchPerfil(userId: usuario)
    }
}

enum AppError: LocalizedError {
    case perfilNoEncontrado

    var errorDescription: String? {
        switch self {
        case .perfilNoEncontrado:
            return "No se encontró una cuenta asociada. Por favor regístrate primero."
        }
    }
}

/// Administrador de ubicación para calcular distancias de comercios.
@Observable
final class LocationManager: NSObject, CLLocationManagerDelegate {
    static let shared = LocationManager()

    private let manager = CLLocationManager()
    private(set) var ubicacion: CLLocation?
    private(set) var permisoDenegado = false

    override private init() {
        super.init()
        manager.delegate = self
        manager.desiredAccuracy = kCLLocationAccuracyHundredMeters
    }

    func solicitarPermiso() {
        switch manager.authorizationStatus {
        case .notDetermined:
            manager.requestWhenInUseAuthorization()
        case .authorizedWhenInUse, .authorizedAlways:
            manager.requestLocation()
        default:
            permisoDenegado = true
        }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        Task { @MainActor in
            self.ubicacion = locations.last
        }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        print("⚠️ [LocationManager] \(error.localizedDescription)")
    }

    nonisolated func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        Task { @MainActor in
            switch manager.authorizationStatus {
            case .authorizedWhenInUse, .authorizedAlways:
                self.permisoDenegado = false
                self.manager.requestLocation()
            case .denied, .restricted:
                self.permisoDenegado = true
            default:
                break
            }
        }
    }
}
