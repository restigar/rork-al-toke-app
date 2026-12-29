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
    // Se mide con la hora real para que siga corriendo al salir a mirar el correo.
    @State private var enviadoEn = Date()
    @State private var ahora = Date()

    /// Debe coincidir con "Email OTP expiration" en Supabase.
    private let vigenciaTotal = 150
    private var transcurrido: Int { max(0, Int(ahora.timeIntervalSince(enviadoEn))) }
    private var espera: Int { max(0, 60 - transcurrido) }
    private var vigencia: Int { max(0, vigenciaTotal - transcurrido) }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 16) {
                    Image(systemName: "envelope.fill")
                        .font(.system(size: 30))
                        .foregroundStyle(.brand)
                        .frame(width: 72, height: 72)
                        .background(Color(hex: "#9dd9c1"), in: .circle)
                    Text("Verificá tu correo electrónico")
                        .multilineTextAlignment(.center)
                        .font(.system(size: 24, weight: .heavy))
                        .foregroundStyle(.brand)
                    Text("Ingresá el código de verificación que enviamos a\n\(email)")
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

                    Text(vigencia > 0 ? String(format: "El código vence en %02d:%02d", vigencia / 60, vigencia % 60) : "El código venció. Pedí uno nuevo.")
                        .font(.system(size: 14).monospacedDigit())
                        .foregroundStyle(.secondary)

                    if let mensajeError {
                        Text(mensajeError).font(.system(size: 13)).foregroundStyle(.red)
                            .multilineTextAlignment(.center)
                    }
                    if let aviso {
                        Text(aviso).font(.system(size: 13)).foregroundStyle(.green)
                    }

                    BrandButton(title: "Verificar", isLoading: verificando) {
                        Task { await confirmar() }
                    }

                    Button(espera > 0 ? "¿No recibiste el código? Reenviar en \(espera) s" : "¿No recibiste el código? Reenviar") {
                        Task { await reenviar() }
                    }
                    .disabled(espera > 0)

                    Text("Si no lo encontrás, revisá la carpeta de spam o correo no deseado.")
                        .font(.system(size: 13))
                        .foregroundStyle(.secondary)
                        .multilineTextAlignment(.center)

                    Button("Cambiar correo electrónico") { dismiss() }
                }
                .padding(24)
            }
            .background(Color.white)
            .tint(.brand)
        }
        .task {
            if reenviarAlAbrir { await reenviar() }
        }
        .task {
            while (try? await Task.sleep(for: .seconds(1))) != nil {
                ahora = Date()
            }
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
        codigo = ""
        enviadoEn = Date()
        ahora = enviadoEn
        do {
            try await SupabaseService.reenviarCodigo(email: email)
            aviso = "Te enviamos un código nuevo."
        } catch {
            mensajeError = SupabaseService.mensajeAmigable(error)
        }
    }
}
