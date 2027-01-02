import SwiftUI

/// Contraseña, email y biometría, igual que en "Editar Perfil" de Android.
struct SeguridadCuentaView: View {
    @State private var actual = ""
    @State private var nueva = ""
    @State private var confirmacion = ""
    @State private var nuevoEmail = ""
    @State private var biometria = BiometriaService.activada
    @State private var claveBiometria = ""
    @State private var aviso: String?
    @State private var ocupado = false

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Divider()
            Text("Cambiar Contraseña").font(.headline)
            SecureField("Contraseña actual", text: $actual).styledField()
            SecureField("Nueva contraseña", text: $nueva).styledField()
            SecureField("Confirmar nueva contraseña", text: $confirmacion).styledField()
            Button("Cambiar Contraseña") { Task { await cambiarContrasena() } }
                .buttonStyle(.bordered)

            Divider()
            Text("Email de la Cuenta").font(.headline)
            Text(SupabaseService.emailActual)
                .font(.subheadline)
                .foregroundStyle(.appSecondary)
            TextField("nuevo@email.com", text: $nuevoEmail)
                .keyboardType(.emailAddress)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .styledField()
            Button("Cambiar email") { Task { await cambiarEmail() } }
                .buttonStyle(.bordered)

            if BiometriaService.disponible {
                Divider()
                Text("Autenticación Biométrica").font(.headline)
                if biometria {
                    Button("Deshabilitar \(BiometriaService.nombre)") {
                        BiometriaService.desactivar()
                        biometria = false
                    }
                    .buttonStyle(.bordered)
                } else {
                    SecureField("Tu contraseña", text: $claveBiometria).styledField()
                    Button("Habilitar \(BiometriaService.nombre)") { Task { await activarBiometria() } }
                        .buttonStyle(.bordered)
                }
            }
        }
        .disabled(ocupado)
        .alert(aviso ?? "", isPresented: Binding(get: { aviso != nil }, set: { if !$0 { aviso = nil } })) {
            Button("Entendido", role: .cancel) {}
        }
    }

    private func cambiarContrasena() async {
        guard !actual.isEmpty, !nueva.isEmpty, !confirmacion.isEmpty else { aviso = "Por favor completá todos los campos"; return }
        guard nueva == confirmacion else { aviso = "Las contraseñas no coinciden"; return }
        guard nueva.count >= 6 else { aviso = "La contraseña debe tener al menos 6 caracteres"; return }
        ocupado = true
        do {
            try await SupabaseService.cambiarContrasena(actual: actual, nueva: nueva)
            if biometria { BiometriaService.activar(email: SupabaseService.emailActual, password: nueva) }
            actual = ""; nueva = ""; confirmacion = ""
            aviso = "Contraseña cambiada correctamente"
        } catch {
            aviso = SupabaseService.mensajeAmigable(error)
        }
        ocupado = false
    }

    private func cambiarEmail() async {
        let email = nuevoEmail.trimmingCharacters(in: .whitespaces).lowercased()
        guard email.wholeMatch(of: /[^\s@]+@[^\s@]+\.[^\s@]+/) != nil else { aviso = "El formato del email no es válido"; return }
        ocupado = true
        do {
            try await SupabaseService.cambiarEmail(email)
            nuevoEmail = ""
            aviso = "Te enviamos un enlace de confirmación a tu nuevo email. Confirmalo para completar el cambio."
        } catch {
            aviso = SupabaseService.mensajeAmigable(error)
        }
        ocupado = false
    }

    private func activarBiometria() async {
        ocupado = true
        defer { ocupado = false }
        let email = SupabaseService.emailActual
        do { _ = try await SupabaseService.signIn(email: email, password: claveBiometria) }
        catch { aviso = "La contraseña no es correcta"; return }
        guard await BiometriaService.autenticar() else { aviso = "No se pudo habilitar la autenticación biométrica"; return }
        BiometriaService.activar(email: email, password: claveBiometria)
        claveBiometria = ""
        biometria = true
        aviso = "Autenticación biométrica habilitada"
    }
}
