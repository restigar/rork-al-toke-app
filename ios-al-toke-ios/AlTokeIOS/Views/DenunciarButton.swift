import SwiftUI

/// Abre un correo a soporte para denunciar un comentario.
struct DenunciarButton: View {
    let valoracion: SupabaseService.Valoracion
    @Environment(\.openURL) private var openURL
    @State private var sinCorreo = false

    var body: some View {
        Button("Denunciar comentario") {
            var url = URLComponents()
            url.scheme = "mailto"
            url.path = "info@al-toke.com"
            url.queryItems = [
                URLQueryItem(name: "subject", value: "Denuncia de comentario en Al Toke"),
                URLQueryItem(name: "body", value: "Quiero denunciar este comentario.\n\nID: \(valoracion.id)\nAutor: \(valoracion.clienteNombre)\nTexto: \(valoracion.comentario)\n\nMotivo: "),
            ]
            if let destino = url.url { openURL(destino) { ok in sinCorreo = !ok } }
        }
        .font(.system(size: 12))
        .foregroundStyle(.appSecondary)
        .buttonStyle(.borderless)
        .alert("Escribinos a info@al-toke.com indicando qué comentario querés denunciar.", isPresented: $sinCorreo) {
            Button("Entendido", role: .cancel) {}
        }
    }
}
