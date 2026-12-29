import SwiftUI

/// Ingreso del código enviado por email para activar la cuenta.
struct ConfirmarCorreoView: View {
    let email: String
    /// Pide un código nuevo al abrir (cuando se llega desde el inicio de sesión).
    var reenviarAlAbrir = false
    var opcional = false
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
    private var restante: Int { max(0, vigenciaTotal - transcurrido) }
    private var reloj: String { String(format: "%02d:%02d", restante / 60, restante % 60) }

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
                            codigo = String(nuevo.filter(\.isNumber).prefix(6))
                        }

                    Text(restante > 0 ? "El código vence en \(reloj)" : "El código venció. Pedí uno nuevo.")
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

                    Button(restante > 0 ? "Reenviar código en \(reloj)" : "Reenviar código") {
                        Task { await reenviar() }
                    }
                    .disabled(restante > 0)

                    Text("Si no lo encontrás, revisá la carpeta de spam o correo no deseado.")
                        .font(.system(size: 13))
                        .foregroundStyle(.secondary)
                        .multilineTextAlignment(.center)

                    Button(opcional ? "Verificar más tarde" : "Cambiar correo electrónico") { dismiss() }
                }
                .padding(24)
            }
            .background(Color.white)
            .tint(.brand)
        }
        .task {
            if reenviarAlAbrir {
                await reenviar()
            } else {
                _ = await SupabaseService.registrarEnvio(email: email)
            }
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
        let espera = await SupabaseService.registrarEnvio(email: email)
        if espera > 0 {
            enviadoEn = Date().addingTimeInterval(-Double(vigenciaTotal - min(espera, vigenciaTotal)))
            aviso = "Ya te enviamos un código hace poco. Usá ese (revisá Spam) o esperá para pedir otro."
            return
        }
        do {
            try await SupabaseService.enviarCodigo(email: email)
            aviso = "Te enviamos un código. Si no lo ves, revisá Spam."
        } catch {
            mensajeError = SupabaseService.mensajeAmigable(error)
        }
    }
}
