import Foundation

enum ModoBusqueda: Hashable { case ofertas, comercios }

/// Búsqueda por comienzo de palabra ("pan" encuentra "panadería").
enum Busqueda {
    private static let ignoradas: Set<String> = ["de", "la", "el", "en", "los", "las", "un", "una", "con", "para", "por", "quiero", "busco", "oferta", "ofertas"]

    static func normalizar(_ t: String) -> String {
        t.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: Locale(identifier: "es_AR")).lowercased()
    }

    static func coincide(_ texto: String, _ consulta: String) -> Bool {
        let palabras = normalizar(consulta).split(whereSeparator: \.isWhitespace).map(String.init)
            .filter { $0.count > 1 && !ignoradas.contains($0) }
        let delTexto = normalizar(texto).split { !$0.isLetter && !$0.isNumber }
        return palabras.contains { p in
            let singular = p.replacingOccurrences(of: "(es|s)$", with: "", options: .regularExpression)
            return delTexto.contains { $0.hasPrefix(p) || (p.count > 4 && $0.hasPrefix(singular)) }
        }
    }
}

enum WhatsApp {
    /// Enlace para un número argentino (agrega 549 si falta el código de país).
    static func url(_ numero: String, mensaje: String? = nil) -> URL? {
        var digitos = numero.filter(\.isNumber)
        guard digitos.count >= 8 else { return nil }
        if !digitos.hasPrefix("54") {
            if digitos.hasPrefix("0") { digitos.removeFirst() }
            digitos = "549" + digitos
        }
        var partes = URLComponents(string: "https://wa.me/\(digitos)")
        if let mensaje { partes?.queryItems = [URLQueryItem(name: "text", value: mensaje)] }
        return partes?.url
    }
}

/// Rifa publicada por un cliente (tabla `rifas`).
struct Rifa: Identifiable, Equatable {
    static let maxActivas = 2
    static let maxDiasSorteo = 30

    var id: String
    var clienteId: String
    var clienteNombre: String
    var titulo: String
    var descripcion: String
    var precio: Double
    /// AAAA-MM-DD
    var fechaSorteo: String
    var cantidadNumeros: Int
    var vendidos: [Int]
    var imagenUrl = ""
    var direccion = ""
    var numeroContacto = ""
    var latitud: Double?
    var longitud: Double?
    var ciudad = ""

    static func fechaISO(_ fecha: Date) -> String {
        let c = Calendar(identifier: .gregorian).dateComponents([.year, .month, .day], from: fecha)
        return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
    }

    var fechaLegible: String { fechaSorteo.split(separator: "-").reversed().joined(separator: "/") }

    var row: [String: Any] {
        var f: [String: Any] = [
            "id": id, "cliente_id": clienteId, "cliente_nombre": clienteNombre, "titulo": titulo,
            "descripcion": descripcion, "precio": precio, "fecha_sorteo": fechaSorteo,
            "cantidad_numeros": cantidadNumeros, "vendidos": vendidos,
        ]
        if !imagenUrl.isEmpty { f["imagen_url"] = imagenUrl }
        if !direccion.isEmpty { f["direccion"] = direccion }
        if !numeroContacto.isEmpty { f["numero_contacto"] = numeroContacto }
        if let latitud, let longitud {
            f["ubicacion"] = ["latitud": latitud, "longitud": longitud, "ciudad": ciudad] as [String: Any]
        }
        return f
    }
}

extension Rifa {
    init?(row f: [String: Any]) {
        guard let id = f["id"] as? String, let fecha = f["fecha_sorteo"] as? String,
              let cantidad = f["cantidad_numeros"] as? Int else { return nil }
        let u = f["ubicacion"] as? [String: Any]
        self.init(
            id: id, clienteId: f["cliente_id"] as? String ?? "", clienteNombre: f["cliente_nombre"] as? String ?? "",
            titulo: f["titulo"] as? String ?? "", descripcion: f["descripcion"] as? String ?? "",
            precio: (f["precio"] as? NSNumber)?.doubleValue ?? Double(f["precio"] as? String ?? "") ?? 0,
            fechaSorteo: fecha, cantidadNumeros: cantidad, vendidos: f["vendidos"] as? [Int] ?? [],
            imagenUrl: f["imagen_url"] as? String ?? "", direccion: f["direccion"] as? String ?? "",
            numeroContacto: f["numero_contacto"] as? String ?? "",
            latitud: (u?["latitud"] as? NSNumber)?.doubleValue, longitud: (u?["longitud"] as? NSNumber)?.doubleValue,
            ciudad: u?["ciudad"] as? String ?? "")
    }
}
