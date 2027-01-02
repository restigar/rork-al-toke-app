import Foundation
import AVFoundation

/// Búsqueda por voz: graba con el micrófono y transcribe con el servicio de IA
/// (mismo modelo que la app Expo).
@Observable
final class VozService: NSObject {
    private(set) var grabando = false
    private var recorder: AVAudioRecorder?
    private var archivo: URL {
        FileManager.default.temporaryDirectory.appendingPathComponent("busqueda-voz.m4a")
    }

    /// Pide permiso y empieza a grabar. Devuelve false si no hay permiso.
    func iniciar() async -> Bool {
        guard await ConsentimientoIA.permitir() else { return false }
        let permitido = await AVAudioApplication.requestRecordPermission()
        guard permitido else { return false }
        do {
            let s = AVAudioSession.sharedInstance()
            try s.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker])
            try s.setActive(true)
            let ajustes: [String: Any] = [AVFormatIDKey: Int(kAudioFormatMPEG4AAC),
                                          AVSampleRateKey: 16000, AVNumberOfChannelsKey: 1,
                                          AVEncoderAudioQualityKey: AVAudioQuality.high.rawValue]
            let r = try AVAudioRecorder(url: archivo, settings: ajustes)
            guard r.record() else { return false }
            recorder = r
            grabando = true
            return true
        } catch { return false }
    }

    func cancelar() {
        recorder?.stop(); recorder = nil; grabando = false
        try? AVAudioSession.sharedInstance().setActive(false)
    }

    /// Corta la grabación y devuelve el texto reconocido (nil si no se entendió).
    func terminarYTranscribir() async throws -> String? {
        guard let r = recorder else { return nil }
        let duracion = r.currentTime
        r.stop(); recorder = nil; grabando = false
        try? AVAudioSession.sharedInstance().setActive(false)
        guard duracion > 0.6, let audio = try? Data(contentsOf: archivo), !audio.isEmpty else { return nil }

        let base = Config.EXPO_PUBLIC_TOOLKIT_URL
        let key = Config.EXPO_PUBLIC_RORK_TOOLKIT_SECRET_KEY
        guard let url = URL(string: base + "/v2/vercel/v4/ai/transcription-model") else { return nil }
        let cuerpo: [String: Any] = [
            "audio": audio.base64EncodedString(),
            "mediaType": "audio/mp4",
            "providerOptions": ["openai": ["language": "es",
                "prompt": "Búsqueda de ofertas y comercios en Argentina: productos, rubros, farmacias, comidas."]],
        ]
        let body = try JSONSerialization.data(withJSONObject: cuerpo)
        var texto = ""
        var fallo: Error?
        for modelo in ["openai/gpt-4o-mini-transcribe", "openai/whisper-1"] {
            var req = URLRequest(url: url)
            req.httpMethod = "POST"
            req.timeoutInterval = 60
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            req.setValue(modelo, forHTTPHeaderField: "ai-model-id")
            req.setValue("0.0.1", forHTTPHeaderField: "ai-gateway-protocol-version")
            if !key.isEmpty { req.setValue("Bearer \(key)", forHTTPHeaderField: "Authorization") }
            req.httpBody = body
            do {
                let (data, resp) = try await URLSession.shared.data(for: req)
                let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
                if code == 401 || code == 402 { throw URLError(.userAuthenticationRequired) }
                guard code == 200 else { fallo = URLError(.badServerResponse); continue }
                let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
                texto = (obj?["text"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                fallo = nil
                break
            } catch { fallo = error; if (error as? URLError)?.code == .userAuthenticationRequired { break } }
        }
        if let fallo { throw fallo }
        while let ultimo = texto.last, ".。".contains(ultimo) { texto.removeLast() }
        return texto.isEmpty ? nil : texto
    }
}

/// Hoja de "Hablá ahora": un toque para grabar, otro para buscar.
import SwiftUI

struct VozBusquedaSheet: View {
    @Environment(\.dismiss) private var dismiss
    let alTerminar: (String) -> Void
    @State private var voz = VozService()
    @State private var estado = "Preparando micrófono..."
    @State private var procesando = false
    @State private var pulso = false

    var body: some View {
        VStack(spacing: 22) {
            Text("Buscar con tu voz").font(.system(size: 18, weight: .bold)).foregroundStyle(.brand)
            Button { Task { await alternar() } } label: {
                ZStack {
                    Circle().fill(Color.brand.opacity(0.12)).frame(width: 150, height: 150)
                        .scaleEffect(voz.grabando && pulso ? 1.15 : 1)
                    Circle().fill(voz.grabando ? Color.red : Color.brand).frame(width: 100, height: 100)
                    if procesando { ProgressView().tint(.white) }
                    else { Image(systemName: voz.grabando ? "stop.fill" : "mic.fill")
                        .font(.system(size: 36)).foregroundStyle(.white) }
                }
            }
            .disabled(procesando)
            Text(estado).font(.system(size: 14)).foregroundStyle(.secondary).multilineTextAlignment(.center)
            Button("Cancelar") { voz.cancelar(); dismiss() }.foregroundStyle(.secondary)
        }
        .padding(28)
        .presentationDetents([.medium])
        .task {
            withAnimation(.easeInOut(duration: 0.8).repeatForever()) { pulso = true }
            await empezar()
        }
        .onDisappear { voz.cancelar() }
    }

    private func empezar() async {
        if await voz.iniciar() {
            estado = "Escuchando... hablá y tocá el botón para buscar"
            try? await Task.sleep(for: .seconds(15))
            if voz.grabando { await alternar() }
        } else {
            estado = "Para buscar con tu voz, permití la inteligencia artificial y el micrófono."
        }
    }

    private func alternar() async {
        if voz.grabando {
            procesando = true; estado = "Buscando..."
            do {
                if let texto = try await voz.terminarYTranscribir() {
                    alTerminar(texto); dismiss(); return
                }
                estado = "No te escuché bien. Tocá el micrófono y hablá cerca del celular."
            } catch { estado = "No se pudo transcribir. Revisá tu conexión e intentá de nuevo." }
            procesando = false
        } else if await voz.iniciar() {
            estado = "Escuchando... hablá y tocá el botón para buscar"
        }
    }
}
