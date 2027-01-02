import SwiftUI

/// Estrellas de solo lectura con relleno parcial según el promedio (0 a 5).
struct EstrellasView: View {
    let valor: Double
    var tamano: CGFloat = 16

    var body: some View {
        HStack(spacing: 2) {
            ForEach(0..<5, id: \.self) { i in
                ZStack {
                    Image(systemName: "star.fill")
                        .font(.system(size: tamano))
                        .foregroundStyle(Color.gray.opacity(0.35))
                    Image(systemName: "star.fill")
                        .font(.system(size: tamano))
                        .foregroundStyle(Color.accentAmber)
                        .mask(alignment: .leading) {
                            Rectangle().frame(width: tamano * fraccion(i), height: tamano)
                        }
                }
                .frame(width: tamano, height: tamano)
            }
        }
    }

    private func fraccion(_ i: Int) -> CGFloat {
        CGFloat(min(max(valor - Double(i), 0), 1))
    }
}

/// Selector de 1 a 5 estrellas para cargar una valoración.
struct SelectorEstrellasView: View {
    @Binding var valor: Int
    var tamano: CGFloat = 36

    var body: some View {
        HStack(spacing: 6) {
            ForEach(1...5, id: \.self) { n in
                Button { valor = n } label: {
                    Image(systemName: "star.fill")
                        .font(.system(size: tamano))
                        .foregroundStyle(n <= valor ? Color.accentAmber : Color.gray.opacity(0.35))
                }
                .buttonStyle(.plain)
                .accessibilityLabel("\(n) estrellas")
            }
        }
    }
}

/// Ventana para que el cliente valore al comercio (estrellas + comentario opcional).
struct ValorarComercioSheet: View {
    let comercioId: String
    let comercioNombre: String
    let clienteId: String
    let clienteNombre: String
    var onGuardada: (() -> Void)?

    @Environment(\.dismiss) private var dismiss
    @State private var estrellas = 0
    @State private var comentario = ""
    @State private var guardando = false
    @State private var mensajeError: String?

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    Text(comercioNombre)
                        .font(.system(size: 17, weight: .bold))
                        .foregroundStyle(.appText)
                    VStack(spacing: 8) {
                        SelectorEstrellasView(valor: $estrellas)
                        if estrellas > 0 {
                            Text("\(estrellas) de 5 estrellas")
                                .font(.system(size: 14))
                                .foregroundStyle(.appSecondary)
                        }
                    }
                    .frame(maxWidth: .infinity)
                    TextEditor(text: $comentario)
                        .frame(height: 110)
                        .padding(8)
                        .background(Color.white)
                        .clipShape(.rect(cornerRadius: 12))
                        .overlay {
                            RoundedRectangle(cornerRadius: 12)
                                .stroke(Color.appBorder, lineWidth: 1)
                        }
                        .accessibilityLabel("Contanos cómo te fue (opcional)")
                    Text("Contanos cómo te fue (opcional). Podés cambiar tu valoración cuando quieras.")
                        .font(.system(size: 12))
                        .foregroundStyle(.appSecondary)
                    if let mensajeError {
                        Text(mensajeError)
                            .font(.system(size: 14))
                            .foregroundStyle(.red)
                    }
                    Button {
                        Task { await guardar() }
                    } label: {
                        if guardando {
                            ProgressView().tint(.white)
                        } else {
                            Text("Guardar valoración").font(.system(size: 16, weight: .bold))
                        }
                    }
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 14)
                    .background(estrellas == 0 ? Color.gray.opacity(0.4) : Color.mint)
                    .foregroundStyle(.white)
                    .clipShape(.rect(cornerRadius: 12))
                    .disabled(guardando || estrellas == 0)
                }
                .padding(16)
            }
            .background(Color.appBackground)
            .navigationTitle("Valorar comercio")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancelar") { dismiss() }
                }
            }
            .task { await precargar() }
        }
    }

    private func precargar() async {
        guard let mia = (try? await SupabaseService.fetchValoraciones(comercioId: comercioId))?
            .first(where: { $0.clienteId == clienteId }) else { return }
        estrellas = mia.estrellas
        comentario = mia.comentario
    }

    private func guardar() async {
        guard estrellas >= 1 else {
            mensajeError = "Tocá las estrellas para elegir tu valoración."
            return
        }
        guardando = true
        mensajeError = nil
        do {
            try await SupabaseService.guardarValoracion(
                comercioId: comercioId, clienteId: clienteId,
                clienteNombre: clienteNombre, estrellas: estrellas, comentario: comentario)
            onGuardada?()
            dismiss()
        } catch {
            mensajeError = "No se pudo guardar tu valoración. Probá de nuevo en unos minutos."
        }
        guardando = false
    }
}

/// Pantalla del comercio: promedio y todos los comentarios de sus clientes.
struct ComentariosClientesView: View {
    let comercioId: String
    @State private var valoraciones: [SupabaseService.Valoracion] = []
    @State private var cargando = true

    private var promedio: Double {
        valoraciones.isEmpty ? 0 : Double(valoraciones.reduce(0) { $0 + $1.estrellas }) / Double(valoraciones.count)
    }

    var body: some View {
        ScrollView {
            VStack(spacing: 12) {
                if cargando {
                    ProgressView().frame(maxWidth: .infinity).padding(.top, 40)
                } else if valoraciones.isEmpty {
                    VStack(spacing: 10) {
                        Image(systemName: "message.slash")
                            .font(.system(size: 40))
                            .foregroundStyle(.appSecondary)
                        Text("Todavía no tenés valoraciones")
                            .font(.system(size: 17, weight: .bold))
                            .foregroundStyle(.appText)
                        Text("Cuando un cliente valore tu comercio, acá vas a ver sus estrellas y comentarios.")
                            .font(.system(size: 14))
                            .foregroundStyle(.appSecondary)
                            .multilineTextAlignment(.center)
                    }
                    .padding(.top, 48)
                    .padding(.horizontal, 24)
                } else {
                    VStack(spacing: 6) {
                        EstrellasView(valor: promedio, tamano: 26)
                        Text(String(format: "%.1f", promedio))
                            .font(.system(size: 30, weight: .bold))
                            .foregroundStyle(.appText)
                        Text("\(valoraciones.count) valoración\(valoraciones.count == 1 ? "" : "es")")
                            .font(.system(size: 14))
                            .foregroundStyle(.appSecondary)
                    }
                    .padding(20)
                    .frame(maxWidth: .infinity)
                    .background(Color.white)
                    .clipShape(.rect(cornerRadius: 16))
                    ForEach(valoraciones) { v in
                        tarjeta(v)
                    }
                }
            }
            .padding(16)
        }
        .background(Color.appBackground)
        .navigationTitle("Comentarios de clientes")
        .navigationBarTitleDisplayMode(.inline)
        .task { await cargar() }
        .refreshable { await cargar() }
    }

    private func tarjeta(_ v: SupabaseService.Valoracion) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                Text(v.clienteNombre)
                    .font(.system(size: 15, weight: .bold))
                    .foregroundStyle(.appText)
                Spacer()
                EstrellasView(valor: Double(v.estrellas), tamano: 14)
            }
            if !v.comentario.isEmpty {
                Text(v.comentario)
                    .font(.system(size: 14))
                    .foregroundStyle(.appSecondary)
            }
            DenunciarButton(valoracion: v)
            Text(SupabaseService.fechaCorta(v.createdAt))
                .font(.system(size: 12))
                .foregroundStyle(.appSecondary)
        }
        .padding(14)
        .background(Color.white)
        .clipShape(.rect(cornerRadius: 14))
        .frame(maxWidth: .infinity, alignment: .leading)
        .overlay {
            RoundedRectangle(cornerRadius: 14)
                .stroke(Color.appBorder, lineWidth: 1)
        }
    }

    private func cargar() async {
        cargando = valoraciones.isEmpty
        valoraciones = (try? await SupabaseService.fetchValoraciones(comercioId: comercioId)) ?? []
        cargando = false
    }
}
