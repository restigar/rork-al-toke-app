import Foundation

// MARK: - Modelos de datos (espejo exacto del esquema Firestore de la app Expo)

enum UserRole: String {
    case cliente = "Cliente"
    case comercio = "Comercio"
}

/// Horario de un día de la semana (colección users → campo horarios).
struct DiaHorario: Identifiable, Equatable {
    let id = UUID()
    var dia: String
    var abierto: Bool
    var horarioCorrido: Bool
    var mananaInicio: String
    var mananaFin: String
    var tardeInicio: String
    var tardeFin: String

    static let diasSemana = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"]

    static func semanaPorDefecto() -> [DiaHorario] {
        diasSemana.map { dia in
            DiaHorario(dia: dia, abierto: dia != "Domingo", horarioCorrido: false,
                       mananaInicio: "08:00", mananaFin: "12:30",
                       tardeInicio: "16:00", tardeFin: "21:00")
        }
    }

    var manana: (inicio: String, fin: String)? {
        abierto ? (mananaInicio, mananaFin) : nil
    }

    var tarde: (inicio: String, fin: String)? {
        (!horarioCorrido && abierto) ? (tardeInicio, tardeFin) : nil
    }

    init(dia: String, abierto: Bool, horarioCorrido: Bool,
         mananaInicio: String, mananaFin: String, tardeInicio: String, tardeFin: String) {
        self.dia = dia
        self.abierto = abierto
        self.horarioCorrido = horarioCorrido
        self.mananaInicio = mananaInicio
        self.mananaFin = mananaFin
        self.tardeInicio = tardeInicio
        self.tardeFin = tardeFin
    }

    init?(dictionary: [String: Any]) {
        guard let dia = dictionary["dia"] as? String else { return nil }
        self.dia = dia
        self.abierto = dictionary["abierto"] as? Bool ?? false
        self.horarioCorrido = dictionary["horarioCorrido"] as? Bool ?? false
        if let manana = dictionary["manana"] as? [String: Any] {
            mananaInicio = manana["inicio"] as? String ?? "08:00"
            mananaFin = manana["fin"] as? String ?? "12:30"
        } else {
            mananaInicio = "08:00"
            mananaFin = "12:30"
        }
        if let tarde = dictionary["tarde"] as? [String: Any] {
            tardeInicio = tarde["inicio"] as? String ?? "16:00"
            tardeFin = tarde["fin"] as? String ?? "21:00"
        } else {
            tardeInicio = "16:00"
            tardeFin = "21:00"
        }
    }

    var dictionary: [String: Any] {
        var value: [String: Any] = [
            "dia": dia,
            "abierto": abierto,
            "horarioCorrido": horarioCorrido,
        ]
        if abierto {
            value["manana"] = ["inicio": mananaInicio, "fin": mananaFin]
            if !horarioCorrido {
                value["tarde"] = ["inicio": tardeInicio, "fin": tardeFin]
            }
        }
        return value
    }

    /// Indica si el comercio está abierto a una fecha/hora dada (misma lógica que Expo).
    func estaAbierto(a date: Date = .init()) -> Bool {
        guard abierto else { return false }
        let calendar = Calendar.current
        let minutosActuales = calendar.component(.hour, from: date) * 60 + calendar.component(.minute, from: date)

        func minutos(_ hora: String) -> Int {
            let partes = hora.split(separator: ":").compactMap { Int($0) }
            guard partes.count == 2 else { return 0 }
            return partes[0] * 60 + partes[1]
        }

        if minutosActuales >= minutos(mananaInicio) && minutosActuales <= minutos(mananaFin) {
            return true
        }
        if !horarioCorrido, minutosActuales >= minutos(tardeInicio), minutosActuales <= minutos(tardeFin) {
            return true
        }
        return false
    }
}

/// Perfil de usuario: documento de la colección `users` (clientes y comercios).
struct UserProfile: Identifiable, Equatable {
    var id: String
    var name: String
    var email: String
    var role: String            // "Cliente" | "Comercio"
    var status: String          // "Activo"
    var type: String            // "cliente" | "comercio" (compatibilidad con Expo)
    var phone: String
    var city: String
    var os: String
    var numeroCliente: String
    var numeroComercio: String
    var nombre: String          // nombre del comercio
    var tipoNegocio: String     // "Comercio" | "Servicio" | "Organización Pública"
    var rubro: String
    var subRubro: String
    var fotoPerfil: String
    var facebook: String
    var instagram: String
    var website: String
    var latitud: Double
    var longitud: Double
    var calle: String
    var ciudad: String
    var horarios: [DiaHorario]
    var turnos: [Turno] = []
    var estaDeTurno: Bool = false

    var esFarmacia: Bool { rubro == "Salud y Cuidado Personal" && subRubro == "Farmacia" }
    var esCliente: Bool { type == "cliente" || role == UserRole.cliente.rawValue }
    var esComercio: Bool { type == "comercio" || role == UserRole.comercio.rawValue }

    var nombreMostrado: String {
        esComercio ? (nombre.isEmpty ? name : nombre) : name
    }

    var numeroMostrado: String {
        esComercio ? numeroComercio : numeroCliente
    }

    init(id: String, name: String, email: String, role: String, status: String = "Activo",
         type: String, phone: String = "N/A", city: String = "N/A", os: String = "iOS",
         numeroCliente: String = "", numeroComercio: String = "", nombre: String = "",
         tipoNegocio: String = "Comercio", rubro: String = "", subRubro: String = "",
         fotoPerfil: String = "", facebook: String = "", instagram: String = "",
         website: String = "", latitud: Double = 0, longitud: Double = 0,
         calle: String = "", ciudad: String = "", horarios: [DiaHorario] = []) {
        self.id = id
        self.name = name
        self.email = email
        self.role = role
        self.status = status
        self.type = type
        self.phone = phone
        self.city = city
        self.os = os
        self.numeroCliente = numeroCliente
        self.numeroComercio = numeroComercio
        self.nombre = nombre
        self.tipoNegocio = tipoNegocio
        self.rubro = rubro
        self.subRubro = subRubro
        self.fotoPerfil = fotoPerfil
        self.facebook = facebook
        self.instagram = instagram
        self.website = website
        self.latitud = latitud
        self.longitud = longitud
        self.calle = calle
        self.ciudad = ciudad
        self.horarios = horarios
    }

    private static func texto(_ v: Any?) -> String? {
        guard let s = v as? String, !s.isEmpty else { return nil }
        return s
    }

    /// Fila de la tabla `comercios` (snake_case).
    init?(comercioRow f: [String: Any]) {
        guard let id = f["id"] as? String else { return nil }
        let nombre = f["nombre"] as? String ?? "Comercio"
        self.id = id
        self.email = f["email"] as? String ?? ""
        self.role = UserRole.comercio.rawValue
        self.name = nombre
        self.status = f["estado"] as? String ?? "Activo"
        self.type = "comercio"
        self.phone = UserProfile.texto(f["telefono"]) ?? "N/A"
        self.city = UserProfile.texto(f["ciudad"]) ?? "N/A"
        self.os = "iOS"
        self.numeroCliente = ""
        self.numeroComercio = f["numero_comercio"] as? String ?? ""
        self.nombre = nombre
        self.tipoNegocio = f["tipo"] as? String ?? "Comercio"
        self.rubro = f["rubro"] as? String ?? ""
        self.subRubro = f["sub_rubro"] as? String ?? ""
        self.fotoPerfil = f["foto_perfil"] as? String ?? ""
        self.facebook = f["facebook"] as? String ?? ""
        self.instagram = f["instagram"] as? String ?? ""
        self.website = f["website"] as? String ?? ""
        self.latitud = (f["latitud"] as? NSNumber)?.doubleValue ?? 0
        self.longitud = (f["longitud"] as? NSNumber)?.doubleValue ?? 0
        self.calle = f["calle"] as? String ?? ""
        self.ciudad = f["ciudad"] as? String ?? ""
        self.horarios = (f["horarios"] as? [[String: Any]] ?? []).compactMap { DiaHorario(dictionary: $0) }
        self.turnos = (f["turnos"] as? [[String: Any]] ?? []).compactMap { Turno(dictionary: $0) }
        self.estaDeTurno = f["esta_de_turno"] as? Bool ?? false
    }

    /// Fila de la tabla `clientes` (snake_case).
    init(clienteRow f: [String: Any]) {
        let nombre = f["nombre"] as? String ?? ""
        let apellido = f["apellido"] as? String ?? ""
        let completo = [nombre, apellido].filter { !$0.isEmpty }.joined(separator: " ")
        self.id = f["id"] as? String ?? ""
        self.email = f["email"] as? String ?? ""
        self.role = UserRole.cliente.rawValue
        self.name = completo.isEmpty ? "Usuario" : completo
        self.status = f["estado"] as? String ?? "Activo"
        self.type = "cliente"
        self.phone = UserProfile.texto(f["telefono"]) ?? "N/A"
        self.city = UserProfile.texto(f["ciudad"]) ?? "N/A"
        self.os = "iOS"
        self.numeroCliente = f["numero_cliente"] as? String ?? ""
        self.numeroComercio = ""
        self.nombre = ""
        self.tipoNegocio = "Comercio"
        self.rubro = ""
        self.subRubro = ""
        self.fotoPerfil = f["foto_perfil"] as? String ?? ""
        self.facebook = ""
        self.instagram = ""
        self.website = ""
        self.latitud = 0
        self.longitud = 0
        self.calle = ""
        self.ciudad = f["ciudad"] as? String ?? ""
        self.horarios = []
    }

    /// Columnas editables de `comercios`.
    var comercioRow: [String: Any] {
        let nulo: (String) -> Any = { $0.isEmpty ? NSNull() : $0 }
        return [
            "nombre": nombre.isEmpty ? name : nombre,
            "telefono": phone == "N/A" ? NSNull() : phone,
            "tipo": tipoNegocio,
            "rubro": nulo(rubro),
            "sub_rubro": nulo(subRubro),
            "foto_perfil": nulo(fotoPerfil),
            "facebook": nulo(facebook),
            "instagram": nulo(instagram),
            "website": nulo(website),
            "calle": nulo(calle),
            "ciudad": nulo(ciudad),
            "latitud": latitud == 0 && longitud == 0 ? NSNull() : latitud,
            "longitud": latitud == 0 && longitud == 0 ? NSNull() : longitud,
            "horarios": horarios.map(\.dictionary),
            "turnos": turnos.map(\.dictionary),
            "esta_de_turno": estaDeTurno,
        ]
    }

    /// Columnas editables de `clientes`.
    var clienteRow: [String: Any] {
        let partes = name.trimmingCharacters(in: .whitespaces).split(separator: " ", maxSplits: 1).map(String.init)
        return [
            "nombre": partes.first ?? name,
            "apellido": partes.count > 1 ? partes[1] : "",
            "telefono": phone == "N/A" ? NSNull() : phone,
            "foto_perfil": fotoPerfil.isEmpty ? NSNull() : fotoPerfil,
        ]
    }
}

/// Oferta: documento de la colección `ofertas`.
struct Oferta: Identifiable, Equatable {
    var id: String
    var comercioId: String
    var comercioNombre: String
    var titulo: String
    var descripcion: String
    var precio: Double
    var vigenciaInicio: Date
    var vigenciaFin: Date
    var imagenUrl: String

    /// La oferta solo está activa dentro de su ventana de vigencia.
    func estaVigente(now: Date = .init()) -> Bool {
        now >= vigenciaInicio && now <= vigenciaFin
    }

    /// Aún no comenzó.
    func esProxima(now: Date = .init()) -> Bool {
        now < vigenciaInicio
    }

    init(id: String, comercioId: String, comercioNombre: String, titulo: String,
         descripcion: String, precio: Double, vigenciaInicio: Date, vigenciaFin: Date,
         imagenUrl: String = "") {
        self.id = id
        self.comercioId = comercioId
        self.comercioNombre = comercioNombre
        self.titulo = titulo
        self.descripcion = descripcion
        self.precio = precio
        self.vigenciaInicio = vigenciaInicio
        self.vigenciaFin = vigenciaFin
        self.imagenUrl = imagenUrl
    }

    /// Formato ISO compatible con la app Expo (new Date(...).toISOString()).
    private static let isoFormatter: ISO8601DateFormatter = {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return formatter
    }()

    private static let isoFormatterNoFraction = ISO8601DateFormatter()

    static func parseISO(_ value: String) -> Date? {
        if let d = isoFormatter.date(from: value) ?? isoFormatterNoFraction.date(from: value) { return d }
        // Postgres puede devolver microsegundos: recortar la fracción.
        let limpio = value.replacingOccurrences(of: #"\.\d+"#, with: "", options: .regularExpression)
        return isoFormatterNoFraction.date(from: limpio)
    }

    static func toISO(_ date: Date) -> String {
        isoFormatter.string(from: date)
    }

    /// Fila de la tabla `ofertas` (snake_case).
    init?(row f: [String: Any]) {
        guard let id = f["id"] as? String,
              let titulo = f["titulo"] as? String,
              let inicioString = f["vigencia_inicio"] as? String,
              let inicio = Oferta.parseISO(inicioString),
              let finString = f["vigencia_fin"] as? String,
              let fin = Oferta.parseISO(finString)
        else { return nil }
        self.id = id
        self.titulo = titulo
        self.descripcion = f["descripcion"] as? String ?? ""
        self.comercioId = f["comercio_id"] as? String ?? ""
        self.comercioNombre = f["comercio_nombre"] as? String ?? ""
        if let n = f["precio"] as? NSNumber { self.precio = n.doubleValue }
        else { self.precio = Double(f["precio"] as? String ?? "") ?? 0 }
        self.vigenciaInicio = inicio
        self.vigenciaFin = fin
        self.imagenUrl = f["imagen_url"] as? String ?? ""
    }

    var row: [String: Any] {
        [
            "comercio_id": comercioId,
            "comercio_nombre": comercioNombre,
            "titulo": titulo,
            "descripcion": descripcion,
            "precio": precio,
            "vigencia_inicio": Oferta.toISO(vigenciaInicio),
            "vigencia_fin": Oferta.toISO(vigenciaFin),
            "imagen_url": imagenUrl.isEmpty ? NSNull() : imagenUrl,
        ]
    }
}

// MARK: - Rubros (idénticos a constants/businessData.ts)

enum Rubros {
    static let comercios: [(categoria: String, subRubros: [String])] = [
        ("Alimentación y Gastronomía", ["Restaurante", "Cafetería", "Bar", "Panadería y Pastelería", "Supermercado", "Almacén", "Verdulería y Frutería", "Carnicería", "Dietética"]),
        ("Salud y Cuidado Personal", ["Farmacia", "Consultorio Médico", "Consultorio Odontológico", "Peluquería y Barbería", "Centro de Estética", "Gimnasio", "Óptica"]),
        ("Comercio Minorista General", ["Indumentaria", "Calzado", "Librería", "Juguetería", "Ferretería", "Tienda de Mascotas", "Electrónica", "Artículos para el Hogar"]),
        ("Servicios de Mantenimiento", ["Plomería", "Electricidad", "Cerrajería", "Servicio Técnico de PC", "Reparación de Celulares", "Lavadero de Autos"]),
        ("Bienes Raíces y Vehículos", ["Inmobiliaria", "Concesionaria de Autos", "Alquiler de Autos", "Mecánica Automotriz"]),
        ("Ocio y Entretenimiento", ["Cine", "Teatro", "Centro Cultural", "Agencia de Turismo", "Salón de Fiestas"]),
    ]
    static let servicios = ["Electricista", "Plomero (Fontanero) y Gasista", "Albañil y Constructor", "Carpintero", "Herrero", "Mecánico Automotriz", "Gomero (Vulcanizador)", "Chapista y Pintor", "Esteticista Personal", "Masajista y Fisioterapeuta", "Servicios Gastronómicos (Cocinero/Camarero)", "Panadero/Repostero", "Servicios de Limpieza", "Cuidado de Personas (Niñera/Cuidador)", "Jardinero y Paisajista"]
    static let organizaciones = ["Policía", "Bomberos", "Hospital / Sala de Emergencias", "Escuela Primaria / Secundaria", "Municipalidad / Ayuntamiento", "Defensa Civil", "Centro Comunitario"]

    static let tipos = ["Comercio", "Servicio", "Organización Pública"]

    static func subRubros(tipo: String, rubro: String) -> [String] {
        switch tipo {
        case "Servicio": return servicios
        case "Organización Pública": return organizaciones
        default:
            return comercios.first { $0.categoria == rubro }?.subRubros ?? []
        }
    }

    static func categorias(tipo: String) -> [String] {
        tipo == "Comercio" ? comercios.map(\.categoria) : [""]
    }
}


/// Turno de una farmacia: fecha "yyyy-MM-dd" y horas "HH:mm".
nonisolated struct Turno: Equatable, Sendable {
    var fecha: String
    var horaInicio: String
    var horaFin: String

    init(fecha: String, horaInicio: String, horaFin: String) {
        self.fecha = fecha
        self.horaInicio = horaInicio
        self.horaFin = horaFin
    }

    init?(dictionary d: [String: Any]) {
        guard let fecha = d["fecha"] as? String else { return nil }
        self.fecha = String(fecha.prefix(10))
        self.horaInicio = d["horaInicio"] as? String ?? ""
        self.horaFin = d["horaFin"] as? String ?? ""
    }

    var dictionary: [String: Any] {
        ["fecha": fecha, "horaInicio": horaInicio, "horaFin": horaFin]
    }

    static func clave(_ date: Date) -> String {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "yyyy-MM-dd"
        return f.string(from: date)
    }
}

/// Oferta del día publicada por un cliente (tabla `ofertas_del_dia`).
struct OfertaDelDia: Identifiable, Equatable {
    var id: String
    var clienteId: String
    var clienteNombre: String
    var titulo: String
    var descripcion: String
    var precio: Double
    var fecha: Date
    var imagenUrl: String = ""
    var direccion: String = ""
    var numeroContacto: String = ""
    var latitud: Double?
    var longitud: Double?
    var ciudad: String = ""

    init(id: String, clienteId: String, clienteNombre: String, titulo: String, descripcion: String,
         precio: Double, fecha: Date) {
        self.id = id; self.clienteId = clienteId; self.clienteNombre = clienteNombre
        self.titulo = titulo; self.descripcion = descripcion; self.precio = precio; self.fecha = fecha
    }

    init?(row f: [String: Any]) {
        guard let id = f["id"] as? String, let fechaStr = f["fecha"] as? String,
              let fecha = Oferta.parseISO(fechaStr) else { return nil }
        self.id = id
        self.clienteId = f["cliente_id"] as? String ?? ""
        self.clienteNombre = f["cliente_nombre"] as? String ?? ""
        self.titulo = f["titulo"] as? String ?? ""
        self.descripcion = f["descripcion"] as? String ?? ""
        self.precio = (f["precio"] as? NSNumber)?.doubleValue ?? 0
        self.fecha = fecha
        self.imagenUrl = f["imagen_url"] as? String ?? ""
        self.direccion = f["direccion"] as? String ?? ""
        self.numeroContacto = f["numero_contacto"] as? String ?? ""
        if let u = f["ubicacion"] as? [String: Any] {
            self.latitud = (u["latitud"] as? NSNumber)?.doubleValue
            self.longitud = (u["longitud"] as? NSNumber)?.doubleValue
            self.ciudad = u["ciudad"] as? String ?? ""
        }
    }

    var row: [String: Any] {
        var ubicacion: Any = NSNull()
        if let latitud, let longitud {
            ubicacion = ["latitud": latitud, "longitud": longitud, "ciudad": ciudad]
        }
        return [
            "id": id, "cliente_id": clienteId, "cliente_nombre": clienteNombre,
            "titulo": titulo, "descripcion": descripcion, "precio": precio,
            "fecha": Oferta.toISO(fecha),
            "imagen_url": imagenUrl.isEmpty ? NSNull() : imagenUrl,
            "direccion": direccion.isEmpty ? NSNull() : direccion,
            "numero_contacto": numeroContacto.isEmpty ? NSNull() : numeroContacto,
            "ubicacion": ubicacion,
        ]
    }
}


/// Archivo propio en `user_uploads` (Mis archivos).
nonisolated struct UserUpload: Identifiable, Sendable {
    var id: String
    var ownerId: String
    var ownerRole: String   // "cliente" | "comercio"
    var tipo: String        // "imagen" | "video"
    var urlPath: String     // "clientes/<uid>/archivo" o "comercios/<uid>/archivo"
    var mimeType: String
    var url: String = ""

    init?(row f: [String: Any]) {
        guard let id = f["id"] as? String else { return nil }
        self.id = id
        self.ownerId = f["owner_id"] as? String ?? ""
        self.ownerRole = f["owner_role"] as? String ?? ""
        self.tipo = f["tipo"] as? String ?? "imagen"
        self.urlPath = f["url_path"] as? String ?? ""
        self.mimeType = f["mime_type"] as? String ?? ""
    }

    /// Ruta dentro del bucket (sin el prefijo de rol).
    var storagePath: String {
        if urlPath.hasPrefix("clientes/") { return String(urlPath.dropFirst(9)) }
        if urlPath.hasPrefix("comercios/") { return String(urlPath.dropFirst(10)) }
        return urlPath
    }
    var bucket: String { ownerRole == "cliente" ? "clientes-private" : "comercios-public" }
}
