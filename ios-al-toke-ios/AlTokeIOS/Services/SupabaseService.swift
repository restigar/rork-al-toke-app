import Foundation
import Security

/// Capa de servicios de Supabase por REST (sin SDK): autenticación (GoTrue),
/// base de datos (PostgREST) y Storage. Mismo backend que la app Expo.
enum SupabaseService {
    // MARK: - Errores

    struct ServiceError: LocalizedError {
        let message: String
        var codigo = ""
        var errorDescription: String? { message }
    }

    // MARK: - Sesión

    private struct Sesion {
        var accessToken: String
        var refreshToken: String
        var userId: String
        var email: String
    }

    private static var sesion: Sesion?
    private static let keychainService = "app.altoke.supabase"

    private static func guardarSesion(_ s: Sesion?) {
        sesion = s
        let query: [String: Any] = [kSecClass as String: kSecClassGenericPassword,
                                    kSecAttrService as String: keychainService,
                                    kSecAttrAccount as String: "sesion"]
        SecItemDelete(query as CFDictionary)
        guard let s,
              let data = try? JSONSerialization.data(withJSONObject: [
                "a": s.accessToken, "r": s.refreshToken, "u": s.userId, "e": s.email,
              ]) else { return }
        var add = query
        add[kSecValueData as String] = data
        add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock
        SecItemAdd(add as CFDictionary, nil)
    }

    private static func cargarSesionGuardada() {
        guard sesion == nil else { return }
        let query: [String: Any] = [kSecClass as String: kSecClassGenericPassword,
                                    kSecAttrService as String: keychainService,
                                    kSecAttrAccount as String: "sesion",
                                    kSecReturnData as String: true,
                                    kSecMatchLimit as String: kSecMatchLimitOne]
        var result: AnyObject?
        guard SecItemCopyMatching(query as CFDictionary, &result) == errSecSuccess,
              let data = result as? Data,
              let d = try? JSONSerialization.jsonObject(with: data) as? [String: String],
              let a = d["a"], let r = d["r"], let u = d["u"] else { return }
        sesion = Sesion(accessToken: a, refreshToken: r, userId: u, email: d["e"] ?? "")
    }

    /// Id del usuario con sesión guardada (nil si no hay).
    static var usuarioActualId: String? {
        cargarSesionGuardada()
        return sesion?.userId
    }

    // MARK: - HTTP

    private static func request(
        path: String, method: String = "GET", body: Data? = nil,
        contentType: String = "application/json", extra: [String: String] = [:],
        autenticado: Bool = true, reintentar: Bool = true
    ) async throws -> (Data, Int) {
        guard let url = URL(string: AppConstants.supabaseURL + path) else {
            throw ServiceError(message: "Dirección inválida.")
        }
        var req = URLRequest(url: url)
        req.httpMethod = method
        req.timeoutInterval = 60
        req.setValue(AppConstants.supabaseAnonKey, forHTTPHeaderField: "apikey")
        cargarSesionGuardada()
        let token = autenticado ? (sesion?.accessToken ?? AppConstants.supabaseAnonKey) : AppConstants.supabaseAnonKey
        req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        if body != nil { req.setValue(contentType, forHTTPHeaderField: "Content-Type") }
        for (k, v) in extra { req.setValue(v, forHTTPHeaderField: k) }
        req.httpBody = body
        let (data, response) = try await URLSession.shared.data(for: req)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        if status == 401, autenticado, reintentar, sesion != nil {
            if (try? await refrescar()) != nil {
                return try await request(path: path, method: method, body: body, contentType: contentType,
                                         extra: extra, autenticado: autenticado, reintentar: false)
            }
        }
        return (data, status)
    }

    private static func json(_ data: Data) -> Any? {
        try? JSONSerialization.jsonObject(with: data)
    }

    private static func errorDe(_ data: Data, _ status: Int) -> ServiceError {
        let d = json(data) as? [String: Any]
        let codigo = (d?["error_code"] as? String) ?? (d?["code"] as? String) ?? ""
        let texto = (d?["msg"] as? String) ?? (d?["message"] as? String)
            ?? (d?["error_description"] as? String) ?? (d?["error"] as? String) ?? "Error \(status)"
        return ServiceError(message: traducir(codigo: codigo, texto: texto), codigo: codigo)
    }

    private static func traducir(codigo: String, texto: String) -> String {
        if let rango = texto.range(of: #"after \d+ second"#, options: .regularExpression) {
            let segundos = texto[rango].filter(\.isNumber)
            return "Todavía falta para reenviar: esperá \(segundos) segundos. Mientras tanto revisá Spam."
        }
        switch codigo {
        case "invalid_credentials": return "Email o contraseña incorrectos."
        case "user_already_exists", "email_exists": return "Ese email ya está registrado. Iniciá sesión o usá otro email."
        case "email_not_confirmed": return "Tu email aún no fue confirmado. Ingresá el código que te enviamos por email."
        case "weak_password": return "La contraseña es muy débil. Usá al menos 6 caracteres."
        case "over_request_rate_limit", "over_email_send_rate_limit": return "Demasiados intentos. Esperá unos minutos y probá de nuevo."
        case "email_address_invalid": return "El formato del email no es válido."
        case "otp_expired": return "El código es incorrecto o ya venció. Revisalo o pedí uno nuevo."
        case "user_banned": return "Esta cuenta fue deshabilitada. Contactá a soporte."
        case "user_not_found": return "No existe una cuenta con ese email."
        default: break
        }
        if texto.contains("already registered") || texto.contains("already been registered") {
            return "Ese email ya está registrado. Iniciá sesión o usá otro email."
        }
        if texto.contains("Invalid login credentials") { return "Email o contraseña incorrectos." }
        if texto.contains("Database error saving new user") {
            return "No se pudo completar el registro. Intentá de nuevo en unos minutos."
        }
        return texto
    }

    // MARK: - Autenticación

    @discardableResult
    private static func procesarSesion(_ data: Data) throws -> String {
        guard let d = json(data) as? [String: Any],
              let access = d["access_token"] as? String,
              let refresh = d["refresh_token"] as? String,
              let user = d["user"] as? [String: Any],
              let id = user["id"] as? String else {
            throw ServiceError(message: "Respuesta inesperada del servidor.")
        }
        guardarSesion(Sesion(accessToken: access, refreshToken: refresh, userId: id,
                             email: user["email"] as? String ?? ""))
        return id
    }

    private static func refrescar() async throws {
        guard let refresh = sesion?.refreshToken else { throw ServiceError(message: "Sin sesión.") }
        let body = try JSONSerialization.data(withJSONObject: ["refresh_token": refresh])
        let (data, status) = try await request(path: "/auth/v1/token?grant_type=refresh_token",
                                               method: "POST", body: body, autenticado: false)
        guard status == 200 else {
            guardarSesion(nil)
            throw errorDe(data, status)
        }
        try procesarSesion(data)
    }

    /// Registra un usuario; el trigger `crear_perfil_usuario` crea la fila en clientes/comercios.
    static func signUp(email: String, password: String, metadata: [String: Any]) async throws -> String? {
        let body = try JSONSerialization.data(withJSONObject: [
            "email": email, "password": password, "data": metadata,
        ])
        let (data, status) = try await request(path: "/auth/v1/signup", method: "POST", body: body, autenticado: false)
        guard (200..<300).contains(status) else { throw errorDe(data, status) }
        let respuesta = json(data) as? [String: Any]
        if respuesta?["access_token"] != nil {
            return try procesarSesion(data)
        }
        // Con confirmación activa, un email repetido vuelve sin error y sin identidades.
        if let identidades = respuesta?["identities"] as? [Any], identidades.isEmpty {
            throw ServiceError(message: traducir(codigo: "email_exists", texto: ""), codigo: "email_exists")
        }
        // nil: falta confirmar el correo con el código.
        return nil
    }

    /// Confirma el correo con el código recibido; deja la sesión iniciada.
    static func confirmarCodigo(email: String, codigo: String) async throws -> String {
        let body = try JSONSerialization.data(withJSONObject: ["type": "email", "email": email, "token": codigo])
        let (data, status) = try await request(path: "/auth/v1/verify", method: "POST", body: body, autenticado: false)
        guard status == 200 else { throw errorDe(data, status) }
        return try procesarSesion(data)
    }

    /// Registra el envío y devuelve los segundos que faltan (0 = se puede). Si no está disponible, no bloquea.
    static func registrarEnvio(email: String) async -> Int {
        guard let body = try? JSONSerialization.data(withJSONObject: ["p_email": email]),
              let (data, status) = try? await request(path: "/rest/v1/rpc/register_verification_send", method: "POST", body: body),
              status == 200, let r = json(data) as? [String: Any], r["permitido"] as? Bool == false else { return 0 }
        return r["segundos_restantes"] as? Int ?? 150
    }

    /// Con sesión abierta (confirmación global apagada) usa el correo OTP; si no, reenvía el de registro.
    static func enviarCodigo(email: String) async throws {
        let conSesion = sesion?.email.lowercased() == email.lowercased()
        let cuerpo: [String: Any] = conSesion ? ["email": email, "create_user": false] : ["type": "signup", "email": email]
        let body = try JSONSerialization.data(withJSONObject: cuerpo)
        let (data, status) = try await request(path: conSesion ? "/auth/v1/otp" : "/auth/v1/resend",
                                               method: "POST", body: body, autenticado: false)
        guard (200..<300).contains(status) else { throw errorDe(data, status) }
    }

    static func marcarVerificado() async {
        _ = try? await request(path: "/rest/v1/rpc/mark_email_verified", method: "POST", body: Data("{}".utf8))
        _ = try? await request(path: "/auth/v1/user", method: "PUT", body: Data(#"{"data":{"correo_verificado":true}}"#.utf8))
    }

    static func estaVerificado() async -> Bool {
        if let (data, status) = try? await request(path: "/rest/v1/rpc/is_email_verified", method: "POST", body: Data("{}".utf8)),
           status == 200 {
            return String(data: data, encoding: .utf8) == "true"
        }
        guard let (data, status) = try? await request(path: "/auth/v1/user"), status == 200,
              let meta = (json(data) as? [String: Any])?["user_metadata"] as? [String: Any] else { return false }
        return meta["correo_verificado"] as? Bool == true
    }

    /// Guarda los datos del comercio que no se pueden enviar hasta confirmar el correo.
    static func guardarPendiente(_ perfil: UserProfile, email: String) {
        guard perfil.esComercio,
              let data = try? JSONSerialization.data(withJSONObject: perfil.comercioRow) else { return }
        UserDefaults.standard.set(data, forKey: "pendiente_" + email.lowercased())
    }

    static func aplicarPendiente(email: String, userId: String) async {
        let clave = "pendiente_" + email.lowercased()
        guard let data = UserDefaults.standard.data(forKey: clave),
              let (_, status) = try? await request(path: "/rest/v1/comercios?id=eq.\(userId)", method: "PATCH",
                                                   body: data, extra: ["Prefer": "return=minimal"]),
              (200..<300).contains(status) else { return }
        UserDefaults.standard.removeObject(forKey: clave)
    }

    static func signIn(email: String, password: String) async throws -> String {
        let body = try JSONSerialization.data(withJSONObject: ["email": email, "password": password])
        let (data, status) = try await request(path: "/auth/v1/token?grant_type=password",
                                               method: "POST", body: body, autenticado: false)
        guard status == 200 else { throw errorDe(data, status) }
        return try procesarSesion(data)
    }

    static func signOut() {
        if sesion != nil || usuarioActualId != nil {
            Task { _ = try? await request(path: "/auth/v1/logout", method: "POST") }
        }
        guardarSesion(nil)
    }

    static var emailActual: String { sesion?.email ?? "" }

    static func cambiarContrasena(actual: String, nueva: String) async throws {
        do { _ = try await signIn(email: emailActual, password: actual) }
        catch { throw ServiceError(message: "La contraseña actual no es correcta.") }
        try await actualizarUsuario(["password": nueva])
    }

    static func cambiarEmail(_ email: String) async throws {
        try await actualizarUsuario(["email": email])
    }

    private static func actualizarUsuario(_ cambios: [String: String]) async throws {
        let body = try JSONSerialization.data(withJSONObject: cambios)
        let (data, status) = try await request(path: "/auth/v1/user", method: "PUT", body: body)
        guard (200..<300).contains(status) else { throw errorDe(data, status) }
    }

    struct ConfigVersion: Sendable {
        let minima: String
        let mensaje: String
        let tienda: String
    }

    /// Devuelve la configuración solo si la versión instalada debe actualizarse.
    static func actualizacionObligatoria(actual: String) async -> ConfigVersion? {
        guard let (data, status) = try? await request(path: "/rest/v1/app_config?clave=eq.version&select=valor", autenticado: false),
              status == 200, let fila = (json(data) as? [[String: Any]])?.first,
              let valor = fila["valor"] as? [String: Any],
              valor["forceUpdate"] as? Bool == true,
              let minima = valor["minVersion"] as? String,
              actual.compare(minima, options: .numeric) == .orderedAscending else { return nil }
        let mensaje = (valor["updateMessage"] as? [String: Any])?[Idioma.actual] as? String
        let tienda = (valor["storeUrls"] as? [String: Any])?["ios"] as? String
        return ConfigVersion(minima: minima, mensaje: mensaje ?? "Actualizá la app para seguir usándola.", tienda: tienda ?? "")
    }

    static func resetPassword(email: String) async throws {
        let body = try JSONSerialization.data(withJSONObject: ["email": email])
        let (data, status) = try await request(path: "/auth/v1/recover", method: "POST", body: body, autenticado: false)
        guard (200..<300).contains(status) else { throw errorDe(data, status) }
    }

    /// Canjea el código de recuperación por un token temporal, sin iniciar sesión en la app.
    static func tokenRecuperacion(email: String, codigo: String) async throws -> String {
        let body = try JSONSerialization.data(withJSONObject: ["type": "recovery", "email": email, "token": codigo])
        let (data, status) = try await request(path: "/auth/v1/verify", method: "POST", body: body, autenticado: false)
        guard status == 200, let token = (json(data) as? [String: Any])?["access_token"] as? String else { throw errorDe(data, status) }
        return token
    }

    static func guardarClave(_ clave: String, token: String) async throws {
        let body = try JSONSerialization.data(withJSONObject: ["password": clave])
        let (data, status) = try await request(path: "/auth/v1/user", method: "PUT", body: body,
                                               extra: ["Authorization": "Bearer \(token)"], autenticado: false)
        guard (200..<300).contains(status) else { throw errorDe(data, status) }
    }

    /// Elimina el usuario en el servidor (perfil y datos en cascada) y cierra la sesión.
    static func deleteAccount() async throws {
        let (data, status) = try await request(path: "/rest/v1/rpc/eliminar_mi_cuenta", method: "POST", body: Data("{}".utf8))
        guard (200..<300).contains(status) else { throw errorDe(data, status) }
        guardarSesion(nil)
    }

    // MARK: - Valoraciones

    struct Valoracion: Identifiable, Sendable {
        let id: String
        let comercioId: String
        let clienteId: String
        let clienteNombre: String
        let estrellas: Int
        let comentario: String
        let createdAt: String

        init?(row: [String: Any]) {
            guard let id = row["id"] as? String, let comercioId = row["comercio_id"] as? String,
                  let clienteId = row["cliente_id"] as? String, let estrellas = row["estrellas"] as? Int
            else { return nil }
            self.id = id
            self.comercioId = comercioId
            self.clienteId = clienteId
            self.clienteNombre = (row["cliente_nombre"] as? String) ?? "Cliente"
            self.estrellas = estrellas
            self.comentario = (row["comentario"] as? String) ?? ""
            self.createdAt = (row["created_at"] as? String) ?? ""
        }
    }

    struct PromedioValoracion: Sendable {
        let promedio: Double
        let cantidad: Int
    }

    static func fechaCorta(_ iso: String) -> String {
        let conFraccion = ISO8601DateFormatter()
        conFraccion.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        let simple = ISO8601DateFormatter()
        if let fecha = conFraccion.date(from: iso) ?? simple.date(from: iso) {
            return FechaHelper.formatearCompleto(fecha)
        }
        return String(iso.prefix(10))
    }

    /// Promedio y cantidad por comercio, para las tarjetas. Vacío si la tabla no existe todavía.
    static func fetchPromedios() async -> [String: PromedioValoracion] {
        guard let (data, status) = try? await request(path: "/rest/v1/valoraciones?select=comercio_id,estrellas&limit=5000"),
              status == 200,
              let filas = json(data) as? [[String: Any]] else { return [:] }
        var sumas: [String: Int] = [:]
        var cantidades: [String: Int] = [:]
        for fila in filas {
            guard let id = fila["comercio_id"] as? String, let estrellas = fila["estrellas"] as? Int else { continue }
            sumas[id, default: 0] += estrellas
            cantidades[id, default: 0] += 1
        }
        return Dictionary(uniqueKeysWithValues: sumas.map { id, suma in
            (id, PromedioValoracion(promedio: Double(suma) / Double(cantidades[id] ?? 1), cantidad: cantidades[id] ?? 0))
        })
    }

    static func fetchValoraciones(comercioId: String) async throws -> [Valoracion] {
        let (data, status) = try await request(path: "/rest/v1/valoraciones?comercio_id=eq.\(comercioId)&select=*&order=created_at.desc&limit=500")
        guard status == 200 else { throw errorDe(data, status) }
        return (json(data) as? [[String: Any]] ?? []).compactMap { Valoracion(row: $0) }
    }

    /// Guarda (crea o actualiza) la valoración del cliente en este comercio.
    static func guardarValoracion(
        comercioId: String, clienteId: String, clienteNombre: String, estrellas: Int, comentario: String
    ) async throws {
        let limpio = comentario.trimmingCharacters(in: .whitespacesAndNewlines)
        let fila: [String: Any] = [
            "comercio_id": comercioId, "cliente_id": clienteId,
            "cliente_nombre": clienteNombre.isEmpty ? "Cliente" : clienteNombre,
            "estrellas": estrellas,
            "comentario": limpio.isEmpty ? NSNull() : limpio,
        ]
        let body = try JSONSerialization.data(withJSONObject: fila)
        let (data, status) = try await request(
            path: "/rest/v1/valoraciones?on_conflict=comercio_id,cliente_id", method: "POST", body: body,
            extra: ["Prefer": "resolution=merge-duplicates,return=minimal"])
        guard (200..<300).contains(status) else { throw errorDe(data, status) }
    }

    // MARK: - Perfiles

    /// Perfil del usuario: busca primero en `comercios` y luego en `clientes`.
    static func fetchPerfil(userId: String) async throws -> UserProfile? {
        var (data, status) = try await request(path: "/rest/v1/comercios?id=eq.\(userId)&select=*")
        guard status == 200 else { throw errorDe(data, status) }
        if let fila = (json(data) as? [[String: Any]])?.first,
           let perfil = UserProfile(comercioRow: fila) { return perfil }
        (data, status) = try await request(path: "/rest/v1/clientes?id=eq.\(userId)&select=*")
        guard status == 200 else { throw errorDe(data, status) }
        if let fila = (json(data) as? [[String: Any]])?.first {
            return UserProfile(clienteRow: fila)
        }
        return nil
    }

    static func fetchComercios() async throws -> [UserProfile] {
        let (data, status) = try await request(path: "/rest/v1/comercios?estado=eq.Activo&select=*&limit=1000")
        guard status == 200 else { throw errorDe(data, status) }
        let filas = json(data) as? [[String: Any]] ?? []
        return filas.compactMap { UserProfile(comercioRow: $0) }
            .sorted { $0.nombreMostrado.localizedCaseInsensitiveCompare($1.nombreMostrado) == .orderedAscending }
    }

    static func savePerfil(_ perfil: UserProfile) async throws {
        let tabla = perfil.esComercio ? "comercios" : "clientes"
        let fila = perfil.esComercio ? perfil.comercioRow : perfil.clienteRow
        let body = try JSONSerialization.data(withJSONObject: fila)
        let (data, status) = try await request(path: "/rest/v1/\(tabla)?id=eq.\(perfil.id)", method: "PATCH",
                                               body: body, extra: ["Prefer": "return=minimal"])
        guard (200..<300).contains(status) else { throw errorDe(data, status) }
    }

    // MARK: - Ofertas

    static func saveOferta(_ oferta: Oferta) async throws {
        var fila = oferta.row
        fila["id"] = oferta.id
        let body = try JSONSerialization.data(withJSONObject: fila)
        let (data, status) = try await request(path: "/rest/v1/ofertas", method: "POST", body: body,
                                               extra: ["Prefer": "resolution=merge-duplicates,return=minimal"])
        guard (200..<300).contains(status) else { throw errorDe(data, status) }
    }

    static func fetchOfertas(comercioId: String) async throws -> [Oferta] {
        let (data, status) = try await request(path: "/rest/v1/ofertas?comercio_id=eq.\(comercioId)&select=*&order=vigencia_inicio.asc")
        guard status == 200 else { throw errorDe(data, status) }
        return (json(data) as? [[String: Any]] ?? []).compactMap { Oferta(row: $0) }
    }

    static func fetchOfertasVigentes() async throws -> [Oferta] {
        let (data, status) = try await request(path: "/rest/v1/ofertas?select=*&order=vigencia_inicio.desc&limit=1000")
        guard status == 200 else { throw errorDe(data, status) }
        return (json(data) as? [[String: Any]] ?? []).compactMap { Oferta(row: $0) }.filter { $0.estaVigente() }
    }

    static func deleteOferta(id: String) async throws {
        let (data, status) = try await request(path: "/rest/v1/ofertas?id=eq.\(id)", method: "DELETE")
        guard (200..<300).contains(status) else { throw errorDe(data, status) }
    }

    // MARK: - Ofertas del día

    static func fetchOfertasDelDia() async throws -> [OfertaDelDia] {
        let (data, status) = try await request(path: "/rest/v1/ofertas_del_dia?select=*&order=fecha.desc&limit=1000")
        guard status == 200 else { throw errorDe(data, status) }
        return (json(data) as? [[String: Any]] ?? []).compactMap { OfertaDelDia(row: $0) }
    }

    static func saveOfertaDelDia(_ oferta: OfertaDelDia) async throws {
        let body = try JSONSerialization.data(withJSONObject: oferta.row)
        let (data, status) = try await request(path: "/rest/v1/ofertas_del_dia", method: "POST", body: body,
                                               extra: ["Prefer": "resolution=merge-duplicates,return=minimal"])
        guard (200..<300).contains(status) else { throw errorDe(data, status) }
    }

    static func deleteOfertaDelDia(id: String) async throws {
        let (data, status) = try await request(path: "/rest/v1/ofertas_del_dia?id=eq.\(id)", method: "DELETE")
        guard (200..<300).contains(status) else { throw errorDe(data, status) }
    }

    // MARK: - Rifas

    private static func errorRifa(_ data: Data, _ status: Int) -> ServiceError {
        let mensaje = errorDe(data, status).message
        if mensaje.contains("rifas") && (mensaje.contains("does not exist") || mensaje.contains("schema cache")) {
            return ServiceError(message: "Las rifas todavía no están habilitadas en la base de datos (falta crear la tabla).")
        }
        return ServiceError(message: mensaje)
    }

    /// Interruptor general: las rifas quedan bloqueadas hasta tener las autorizaciones legales.
    static func fetchRifasHabilitadas() async -> Bool {
        guard let (data, status) = try? await request(path: "/rest/v1/app_config?clave=eq.rifas&select=valor"),
              status == 200, let fila = (json(data) as? [[String: Any]])?.first,
              let valor = fila["valor"] as? [String: Any] else { return false }
        return valor["habilitadas"] as? Bool == true
    }

    /// Rifas activas: sin sortear y con fecha de sorteo desde hoy.
    static func fetchRifas() async throws -> [Rifa] {
        let (data, status) = try await request(path: "/rest/v1/rifas?sorteada=eq.false&fecha_sorteo=gte.\(Rifa.fechaISO(Date()))&select=*&order=fecha_sorteo.asc&limit=500")
        guard status == 200 else { throw errorRifa(data, status) }
        return (json(data) as? [[String: Any]] ?? []).compactMap { Rifa(row: $0) }
    }

    static func saveRifa(_ rifa: Rifa) async throws {
        let body = try JSONSerialization.data(withJSONObject: rifa.row)
        let (data, status) = try await request(path: "/rest/v1/rifas", method: "POST", body: body,
                                               extra: ["Prefer": "return=minimal"])
        guard (200..<300).contains(status) else { throw errorRifa(data, status) }
    }

    static func actualizarRifa(id: String, cambios: [String: Any]) async throws {
        let body = try JSONSerialization.data(withJSONObject: cambios)
        let (data, status) = try await request(path: "/rest/v1/rifas?id=eq.\(id)&select=id", method: "PATCH", body: body,
                                               extra: ["Prefer": "return=representation"])
        guard (200..<300).contains(status) else { throw errorRifa(data, status) }
        if (json(data) as? [[String: Any]])?.isEmpty != false {
            throw ServiceError(message: "No se pudo actualizar la rifa. Volvé a iniciar sesión.")
        }
    }

    static func deleteRifa(id: String) async throws {
        let (data, status) = try await request(path: "/rest/v1/rifas?id=eq.\(id)", method: "DELETE")
        guard (200..<300).contains(status) else { throw errorRifa(data, status) }
    }

    // MARK: - Storage (buckets públicos; ruta <uid>/<archivo>)

    /// Sube un archivo a `<bucket>/<uid>/<nombre>` y devuelve su URL pública.
    static func subirArchivo(data: Data, bucket: String, nombre: String, contentType: String) async throws -> String {
        guard let uid = usuarioActualId else {
            throw ServiceError(message: "Tu sesión venció. Cerrá sesión y volvé a ingresar.")
        }
        let ruta = "\(uid)/\(nombre)"
        let (respuesta, status) = try await request(path: "/storage/v1/object/\(bucket)/\(ruta)", method: "POST",
                                                    body: data, contentType: contentType,
                                                    extra: ["x-upsert": "true"])
        guard (200..<300).contains(status) else {
            throw ServiceError(message: "No se pudo subir el archivo: \(errorDe(respuesta, status).message)")
        }
        return "\(AppConstants.supabaseURL)/storage/v1/object/public/\(bucket)/\(ruta)"
    }

    static func subirFotoPerfil(data: Data) async throws -> String {
        try await subirArchivo(data: data, bucket: "comercios-public",
                               nombre: "perfil-\(Int(Date().timeIntervalSince1970)).jpg", contentType: "image/jpeg")
    }

    static func subirMediaOferta(data: Data, ext: String = "jpg", contentType: String = "image/jpeg") async throws -> String {
        try await subirArchivo(data: data, bucket: "ofertas-public",
                               nombre: "\(Int(Date().timeIntervalSince1970))-\(UUID().uuidString.prefix(6)).\(ext)",
                               contentType: contentType)
    }

    // MARK: - Mis archivos (user_uploads)

    private static func borrarObjeto(bucket: String, storagePath: String) async {
        let body = try? JSONSerialization.data(withJSONObject: ["prefixes": [storagePath]])
        _ = try? await request(path: "/storage/v1/object/\(bucket)", method: "DELETE", body: body)
    }

    private static func urlFirmada(bucket: String, storagePath: String) async -> String {
        let ruta = storagePath.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? storagePath
        let body = try? JSONSerialization.data(withJSONObject: ["expiresIn": 3600])
        guard let body, let (data, status) = try? await request(
            path: "/storage/v1/object/sign/\(bucket)/\(ruta)", method: "POST", body: body),
              status == 200, let url = (json(data) as? [String: Any])?["signedURL"] as? String else { return "" }
        return AppConstants.supabaseURL + url
    }

    static func listarMisArchivos() async throws -> [UserUpload] {
        guard let uid = usuarioActualId else { throw ServiceError(message: "Tu sesión venció. Cerrá sesión y volvé a ingresar.") }
        let (data, status) = try await request(path: "/rest/v1/user_uploads?owner_id=eq.\(uid)&select=*&order=created_at.desc")
        guard status == 200 else { throw errorDe(data, status) }
        var filas = (json(data) as? [[String: Any]] ?? []).compactMap { UserUpload(row: $0) }
        for i in filas.indices {
            if filas[i].ownerRole == "cliente" {
                filas[i].url = await urlFirmada(bucket: filas[i].bucket, storagePath: filas[i].storagePath)
            } else {
                filas[i].url = "\(AppConstants.supabaseURL)/storage/v1/object/public/\(filas[i].bucket)/\(filas[i].storagePath)"
            }
        }
        return filas
    }

    static func subirMiArchivo(data: Data, ext: String, contentType: String, tipo: String, esComercio: Bool) async throws {
        guard let uid = usuarioActualId else { throw ServiceError(message: "Tu sesión venció. Cerrá sesión y volvé a ingresar.") }
        let bucket = esComercio ? "comercios-public" : "clientes-private"
        let carpeta = esComercio ? "comercios" : "clientes"
        let nombre = "\(Int(Date().timeIntervalSince1970))-\(UUID().uuidString.prefix(6)).\(ext)"
        _ = try await subirArchivo(data: data, bucket: bucket, nombre: nombre, contentType: contentType)
        let fila: [String: Any] = [
            "owner_id": uid,
            "owner_role": esComercio ? "comercio" : "cliente",
            "tipo": tipo,
            "url_path": "\(carpeta)/\(uid)/\(nombre)",
            "mime_type": contentType,
            "is_public": true,
        ]
        let body = try JSONSerialization.data(withJSONObject: fila)
        let (data, status) = try await request(path: "/rest/v1/user_uploads", method: "POST", body: body,
                                               extra: ["Prefer": "return=minimal"])
        guard (200..<300).contains(status) else {
            await borrarObjeto(bucket: bucket, storagePath: "\(uid)/\(nombre)")
            throw errorDe(data, status)
        }
    }

    static func eliminarMiArchivo(_ archivo: UserUpload) async throws {
        await borrarObjeto(bucket: archivo.bucket, storagePath: archivo.storagePath)
        let (data, status) = try await request(path: "/rest/v1/user_uploads?id=eq.\(archivo.id)", method: "DELETE")
        guard (200..<300).contains(status) else { throw errorDe(data, status) }
    }

    // MARK: - Mensajes

    static func mensajeAmigable(_ error: Error) -> String {
        if let e = error as? ServiceError { return e.message }
        let ns = error as NSError
        if ns.domain == NSURLErrorDomain {
            return "Sin conexión a internet. Por favor verifica tu conexión."
        }
        return ns.localizedDescription
    }
}
