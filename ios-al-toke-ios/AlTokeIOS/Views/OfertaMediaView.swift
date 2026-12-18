import SwiftUI
import AVKit

/// Foto o video de una oferta. Los videos se reproducen con controles.
struct OfertaMediaView: View {
    let url: String
    var height: CGFloat = 150

    static func esVideo(_ valor: String) -> Bool {
        let ruta = valor.split(separator: "?").first.map(String.init)?.lowercased() ?? ""
        return ruta.hasSuffix(".mp4") || ruta.hasSuffix(".mov") || ruta.hasSuffix(".m4v")
    }

    @State private var player: AVPlayer?

    var body: some View {
        Group {
            if let u = URL(string: url) {
                if Self.esVideo(url) {
                    VideoPlayer(player: player)
                        .onAppear { if player == nil { player = AVPlayer(url: u) } }
                        .onDisappear { player?.pause() }
                } else {
                    AsyncImage(url: u) { phase in
                        if let image = phase.image {
                            image.resizable().scaledToFill()
                        } else {
                            Color(hex: "#f3f4f6")
                        }
                    }
                }
            }
        }
        .frame(height: height)
        .frame(maxWidth: .infinity)
        .clipped()
    }
}

/// Video elegido de la galería, copiado a un archivo temporal.
nonisolated struct VideoElegido: Transferable {
    let url: URL

    static var transferRepresentation: some TransferRepresentation {
        FileRepresentation(contentType: .movie) { video in
            SentTransferredFile(video.url)
        } importing: { recibido in
            let ext = recibido.file.pathExtension.isEmpty ? "mov" : recibido.file.pathExtension
            let destino = FileManager.default.temporaryDirectory
                .appendingPathComponent(UUID().uuidString).appendingPathExtension(ext)
            try FileManager.default.copyItem(at: recibido.file, to: destino)
            return VideoElegido(url: destino)
        }
    }
}
