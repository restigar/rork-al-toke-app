import Foundation

enum ModoBusqueda: Hashable { case ofertas, comercios }

/// Búsqueda por comienzo de palabra ("pan" encuentra "panadería").
enum Busqueda {
    private static let ignoradas: Set<String> = ["de", "la", "el", "en", "los", "las", "un", "una", "con", "para", "por", "quiero", "busco", "oferta", "ofertas"]

    static func normalizar(_ t: String) -> String {
        t.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: Locale(identifier: "es_AR")).lowercased()
    }

    // Grupos relacionados (igual que en Expo): "coca" busca gaseosas en kioscos y supermercados.
    private static let gruposRelacionados: [[String]] = [
        ["panaderia", "pan", "facturas", "medialunas", "bizcochuelo", "masas", "pasteleria"],
        ["coca", "cocacola", "coke", "gaseosa", "gaseosas", "bebida", "bebidas", "soda", "kiosco", "kioskos", "maxikiosco", "supermercado", "supermercados", "minimarket", "almacen", "despensa"],
        ["farmacia", "remedio", "medicamento", "medicamentos", "perfumeria", "perfume", "cosmetico", "cosmeticos"],
        ["carniceria", "carne", "asado", "milanesa", "churrasco", "parrilla"],
        ["verduleria", "verdura", "verduras", "fruta", "frutas", "fruteria"],
        ["indumentaria", "ropa", "zapateria", "zapatillas", "calzado", "remera", "pantalon", "vestido", "traje"],
        ["telefonia", "celular", "celulares", "telefono", "smartphone"],
        ["cafeteria", "cafe", "desayuno", "merienda"],
        ["pizzeria", "pizza"], ["hamburgueseria", "hamburguesa"], ["heladeria", "helado", "helados"],
        ["peluqueria", "barberia", "corte", "pelo"],
        ["taller", "mecanico", "auto", "automotor", "gomeria", "neumatico", "goma", "lavadero"],
        ["inmobiliaria", "alquiler", "departamento", "propiedad"],
        ["veterinaria", "mascota", "mascotas", "petshop"],
        ["ferreteria", "herramienta", "herramientas", "tornillo", "clavos"],
        ["libreria", "papeleria", "fotocopias", "utiles", "escolar", "cuaderno"],
        ["gimnasio", "fitness", "entrenamiento", "gym"],
        ["restaurante", "comida", "almuerzo", "cena", "restaurant", "rotiseria", "vianda", "viandas"],
        ["polleria", "pollo"], ["pescaderia", "pescado"], ["joyeria", "joya", "reloj"],
        ["belleza", "estetica", "unas", "manicura"], ["floreria", "flores"], ["jugueteria", "juguete", "juguetes"],
        ["bazar", "cocina", "ollas", "utensilios"], ["colchoneria", "colchon", "sommier"],
        ["muebleria", "mueble", "muebles", "sofa", "sillon", "mesa", "silla"],
        ["electricidad", "electricista", "electricos"], ["plomeria", "plomero", "canilla", "grifo"],
        ["pintureria", "pintura", "pintar"], ["vidrieria", "vidrio", "vidrios"], ["optica", "lentes", "anteojos", "gafas"],
    ]

    private static func distanciaEdicion(_ a: String, _ b: String) -> Int {
        let x = Array(a), y = Array(b)
        var prev = Array(0...y.count)
        for i in 1...x.count {
            var cur = [i] + Array(repeating: 0, count: y.count)
            for j in 1...y.count {
                cur[j] = min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x[i - 1] == y[j - 1] ? 0 : 1))
            }
            prev = cur
        }
        return prev[y.count]
    }

    private static func palabraCoincide(_ p: String, _ t: String) -> Bool {
        if t.hasPrefix(p) { return true }
        let singular = p.replacingOccurrences(of: "(es|s)$", with: "", options: .regularExpression)
        if p.count > 4 && t.hasPrefix(singular) { return true }
        // Tipeos: "pamadaria" coincide con "panaderia" (misma inicial, a 2 letras).
        if p.count >= 4, t.count >= 4, abs(p.count - t.count) <= 2, p.first == t.first {
            let maximo = p.count > 7 ? 2 : 1
            return distanciaEdicion(p, t) <= maximo || distanciaEdicion(singular, t) <= maximo
        }
        return false
    }

    static func coincide(_ texto: String, _ consulta: String) -> Bool {
        let base = normalizar(consulta).split(whereSeparator: \.isWhitespace).map(String.init)
            .filter { $0.count > 1 && !ignoradas.contains($0) }
        var palabras = Set(base)
        for grupo in gruposRelacionados where !Set(grupo).isDisjoint(with: palabras) {
            palabras.formUnion(grupo)
        }
        let delTexto = normalizar(texto).split { !$0.isLetter && !$0.isNumber }
        return palabras.contains { p in delTexto.contains { palabraCoincide(p, String($0)) } }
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
