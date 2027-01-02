import UIKit

/// Permiso único antes de enviar datos a proveedores de IA.
enum ConsentimientoIA {
    private static let clave = "permiso_ia"

    static func permitir() async -> Bool {
        if UserDefaults.standard.bool(forKey: clave) { return true }
        let escenas = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        guard var arriba = escenas.flatMap(\.windows).first(where: \.isKeyWindow)?.rootViewController else { return false }
        while let siguiente = arriba.presentedViewController { arriba = siguiente }
        let acepta = await withCheckedContinuation { (respuesta: CheckedContinuation<Bool, Never>) in
            let alerta = UIAlertController(title: "Funciones con inteligencia artificial",
                message: "Para transcribir tu voz, ordenar búsquedas y revisar fotos, Al Toke envía ese audio, texto o imagen a proveedores de inteligencia artificial (OpenAI, a través del servicio de Rork). Más datos en la Política de Privacidad.", preferredStyle: .alert)
            alerta.addAction(UIAlertAction(title: "No permitir", style: .cancel) { _ in respuesta.resume(returning: false) })
            alerta.addAction(UIAlertAction(title: "Permitir", style: .default) { _ in respuesta.resume(returning: true) })
            arriba.present(alerta, animated: true)
        }
        if acepta { UserDefaults.standard.set(true, forKey: clave) }
        return acepta
    }

    static func retirar() { UserDefaults.standard.removeObject(forKey: clave) }
}
