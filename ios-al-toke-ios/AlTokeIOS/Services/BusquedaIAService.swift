import Foundation

/// Búsqueda inteligente: si no hay coincidencias directas, la IA elige los resultados relacionados.
enum BusquedaIAService {
    /// Devuelve los índices (desde 0) de la lista que coinciden. Vacío si no hay o si no se permitió la IA.
    static func relacionados(consulta: String, opciones: [String]) async -> [Int] {
        let base = Config.EXPO_PUBLIC_TOOLKIT_URL
        let key = Config.EXPO_PUBLIC_RORK_TOOLKIT_SECRET_KEY
        guard !opciones.isEmpty, let url = URL(string: base + "/v2/vercel/v1/chat/completions"),
              await ConsentimientoIA.permitir() else { return [] }
        let lista = opciones.enumerated().map { "\($0.offset + 1). \($0.element)" }.joined(separator: "\n")
        let prompt = """
        Búsqueda del usuario: "\(consulta)"

        Opciones disponibles:
        \(lista)

        Incluí TODAS las opciones relacionadas. Devolvé SOLO los números de las opciones que coincidan con lo buscado (ej: "pan" incluye panaderías), separados por comas, o "ninguno".
        """
        let cuerpo: [String: Any] = ["model": "openai/gpt-6.1-sol-fast", "messages": [["role": "user", "content": prompt]]]
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.timeoutInterval = 45
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        if !key.isEmpty { req.setValue("Bearer \(key)", forHTTPHeaderField: "Authorization") }
        req.httpBody = try? JSONSerialization.data(withJSONObject: cuerpo)
        guard let (data, resp) = try? await URLSession.shared.data(for: req),
              (resp as? HTTPURLResponse)?.statusCode == 200,
              let obj = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
              let texto = ((obj["choices"] as? [[String: Any]])?.first?["message"] as? [String: Any])?["content"] as? String,
              !texto.lowercased().contains("ningun") else { return [] }
        return texto.split(whereSeparator: { !$0.isNumber }).compactMap { Int($0) }
            .map { $0 - 1 }.filter { opciones.indices.contains($0) }
    }
}
