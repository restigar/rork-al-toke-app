import Foundation
import UIKit

/// Moderación de imágenes con IA, igual que en la app Expo:
/// solo se bloquea si el modelo marca una categoría grave (sexual, violencia o ilegal).
/// Si el servicio no responde, la imagen se permite (mismo criterio que Expo).
enum ModeracionService {
    private static let modelo = "openai/gpt-6.1-sol-fast"
    private static let prompt = """
    Eres un moderador de contenido para una app comercial de ofertas y negocios locales. Analiza la imagen y responde ÚNICAMENTE un JSON válido con este formato exacto:
    {"isAppropriate": boolean, "reason": "razón breve", "categories": {"sexual": boolean, "violence": boolean, "illegal": boolean, "inappropriate": boolean}}
    RECHAZA (isAppropriate: false) únicamente si la imagen contiene: desnudez o contenido sexual explícito o sugestivo, violencia gráfica o gore, promoción clara de actividades ilegales, armas mostradas de forma amenazante, discurso o símbolos de odio, o material perturbador.
    APRUEBA SIEMPRE el contenido comercial cotidiano: fotos de comida, bebidas, productos, comercios, logos, carteles de ofertas, precios, texto promocional, personas trabajando o en situaciones cotidianas.
    Ante la duda, aprueba la imagen (isAppropriate: true).
    """

    static func esApropiada(imagen: UIImage) async -> Bool {
        guard await ConsentimientoIA.permitir() else { return false }
        let base = Config.EXPO_PUBLIC_TOOLKIT_URL
        let key = Config.EXPO_PUBLIC_RORK_TOOLKIT_SECRET_KEY
        guard !base.isEmpty, let data = imagen.jpegData(compressionQuality: 0.6) else { return true }
        guard let url = URL(string: base + "/v2/vercel/v1/chat/completions") else { return true }
        let cuerpo: [String: Any] = [
            "model": modelo,
            "messages": [["role": "user", "content": [
                ["type": "text", "text": prompt],
                ["type": "image_url", "image_url": ["url": "data:image/jpeg;base64,\(data.base64EncodedString())"]],
            ] as [Any]]],
        ]
        guard let body = try? JSONSerialization.data(withJSONObject: cuerpo) else { return true }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.timeoutInterval = 45
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        if !key.isEmpty { req.setValue("Bearer \(key)", forHTTPHeaderField: "Authorization") }
        req.httpBody = body
        guard let (respuesta, http) = try? await URLSession.shared.data(for: req),
              (http as? HTTPURLResponse)?.statusCode == 200,
              let obj = (try? JSONSerialization.jsonObject(with: respuesta)) as? [String: Any],
              let choices = obj["choices"] as? [[String: Any]],
              let mensaje = choices.first?["message"] as? [String: Any],
              let texto = mensaje["content"] as? String,
              let datosTexto = texto.data(using: .utf8),
              let analisis = (try? JSONSerialization.jsonObject(with: datosTexto)) as? [String: Any]
        else { return true }
        let cats = analisis["categories"] as? [String: Any] ?? [:]
        let grave = (cats["sexual"] as? Bool) == true || (cats["violence"] as? Bool) == true || (cats["illegal"] as? Bool) == true
        let marcado = (analisis["isAppropriate"] as? Bool) == false
        return !(marcado && grave)
    }
}
