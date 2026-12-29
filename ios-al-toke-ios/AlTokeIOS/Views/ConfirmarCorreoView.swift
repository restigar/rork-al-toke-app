import SwiftUI

/// Ingreso del código enviado por email para activar la cuenta.
struct ConfirmarCorreoView: View {
    let email: String
    /// Pide un código nuevo al abrir (cuando se llega desde el inicio de sesión).
    var reenviarAlAbrir = false
    var onConfirmado: () -> Void = {}

    @Environment(AppState.self) private var appState
    @Environment(\.dismiss) private var dismiss

    @State private var codigo = ""
    @State private var mensajeError: String?
    @State private var aviso: String?
    @State private var verificando = false
    @State private var espera = 60

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 16) {
                    Image(systemName: "envelope.fill")
                        .font(.system(size: 30))
                        .foregroundStyle(.brand)
                        .frame(width: 72, height: 72)
                        .background(Color(hex: "#9dd9c1"), in: .circle)
                    Text("Confirmá tu correo")
                        .font(.system(size: 24, weight: .heavy))
                        .foregroundStyle(.brand)
                    Text("Te enviamos un código a\n\(email)\nIngresalo para activar tu cuenta. Si no lo ves, revisá la carpeta de spam.")
                        .font(.system(size: 15))
                        .foregroundStyle(.secondary)
                        .multilineTextAlignment(.center)

                    TextField("Código", text: $codigo)
                        .keyboardType(.numberPad)
                        .textContentType(.oneTimeCode)
                        .font(.system(size: 26, weight: .semibold).monospacedDigit())
                        .multilineTextAlignment(.center)
                        .styledField()
                        .onChange(of: codigo) { _, nuevo in
                            codigo = String(nuevo.filter(\.isNumber).prefix(10))
                        }

                    if let mensajeError {
                        Text(mensajeError).font(.system(size: 13)).foregroundStyle(.red)
                            .multilineTextAlignment(.center)
                    }
                    if let aviso {
                        Text(aviso).font(.system(size: 13)).foregroundStyle(.green)
                    }

                    BrandButton(title: "Confirmar", isLoading: verificando) {
                        Task { await confirmar() }
                    }

                    Button(espera > 0 ? "Reenviar código en \(espera) s" : "Reenviar código") {
                        Task { await reenviar() }
                    }
                    .disabled(espera > 0)

                    Button("Usar otro email o volver") { dismiss() }
                }
                .padding(24)
            }
            .background(Color.white)
            .tint(.brand)
        }
        .task {
            if reenviarAlAbrir { await reenviar() }
        }
        .task(id: espera) {
            guard espera > 0, (try? await Task.sleep(for: .seconds(1))) != nil else { return }
            espera -= 1
        }
    }

    private func confirmar() async {
        guard codigo.count >= 6 else {
            mensajeError = "Ingresá el código completo que te llegó por email."
            return
        }
        verificando = true
        mensajeError = nil
        aviso = nil
        do {
            try await appState.confirmarCorreo(email: email, codigo: codigo)
            dismiss()
            onConfirmado()
        } catch {
            mensajeError = SupabaseService.mensajeAmigable(error)
        }
        verificando = false
    }

    private func reenviar() async {
        mensajeError = nil
        aviso = nil
        espera = 60
        do {
            try await SupabaseService.reenviarCodigo(email: email)
            aviso = "Te enviamos un código nuevo."
        } catch {
            mensajeError = SupabaseService.mensajeAmigable(error)
        }
    }
}
