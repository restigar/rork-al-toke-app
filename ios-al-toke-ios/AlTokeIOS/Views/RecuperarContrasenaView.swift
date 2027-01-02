import SwiftUI

struct RecuperarContrasenaView: View {
    @Environment(\.dismiss) private var dismiss
    @State var email: String
    @State private var codigo = ""
    @State private var clave = ""
    @State private var enviado = false
    @State private var token: String?
    @State private var listo = false
    @State private var ocupado = false
    @State private var mensaje: String?

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    if listo {
                        Text("Contraseña cambiada. Ya podés iniciar sesión.")
                    } else {
                        TextField("tu@email.com", text: $email)
                            .keyboardType(.emailAddress)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                            .disabled(enviado)
                            .styledField()
                        if enviado {
                            TextField("Código de 6 dígitos", text: $codigo)
                                .keyboardType(.numberPad)
                                .textContentType(.oneTimeCode)
                                .styledField()
                            SecureField("Nueva contraseña", text: $clave)
                                .textContentType(.newPassword)
                                .styledField()
                        }
                        if let mensaje { Text(mensaje).font(.footnote) }
                        BrandButton(title: enviado ? "Cambiar contraseña" : "Enviar código", isLoading: ocupado) {
                            Task { if enviado { await cambiar() } else { await enviar() } }
                        }
                        if enviado {
                            Button("Reenviar código") { Task { await enviar() } }
                                .frame(maxWidth: .infinity)
                                .disabled(ocupado)
                        }
                    }
                }
                .padding(20)
            }
            .background(Color.white)
            .navigationTitle("Recuperar contraseña")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cerrar") { dismiss() } }
            }
        }
    }

    private var correo: String { email.trimmingCharacters(in: .whitespaces).lowercased() }

    private func enviar() async {
        guard correo.contains("@") else { mensaje = "Ingresá tu email."; return }
        ocupado = true
        defer { ocupado = false }
        do {
            try await SupabaseService.resetPassword(email: correo)
            enviado = true
            token = nil
            codigo = ""
            mensaje = "Si hay una cuenta con ese email, te enviamos un código. Revisá también Spam."
        } catch { mensaje = SupabaseService.mensajeAmigable(error) }
    }

    private func cambiar() async {
        guard codigo.count == 6 else { mensaje = "Ingresá el código de 6 dígitos."; return }
        guard clave.count >= 6 else { mensaje = "La contraseña debe tener al menos 6 caracteres."; return }
        ocupado = true
        defer { ocupado = false }
        do {
            let temporal: String
            if let token { temporal = token }
            else { temporal = try await SupabaseService.tokenRecuperacion(email: correo, codigo: codigo) }
            token = temporal
            try await SupabaseService.guardarClave(clave, token: temporal)
            BiometriaService.desactivar()
            listo = true
        } catch { mensaje = SupabaseService.mensajeAmigable(error) }
    }
}
