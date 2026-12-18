import SwiftUI

/// Farmacias: marcar los días de turno (fecha + horario). Hoy de turno => "De turno" para los clientes.
struct MarcarTurnoView: View {
    @Environment(AppState.self) private var appState
    @State private var fecha = Date()
    @State private var inicio = Calendar.current.date(bySettingHour: 8, minute: 0, second: 0, of: Date()) ?? Date()
    @State private var fin = Calendar.current.date(bySettingHour: 22, minute: 0, second: 0, of: Date()) ?? Date()
    @State private var turnos: [Turno] = []
    @State private var isLoading = false
    @State private var mensaje: String?

    private func hora(_ d: Date) -> String {
        let f = DateFormatter(); f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "HH:mm"
        return f.string(from: d)
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                FieldLabel(text: "Día de turno")
                DatePicker("Día", selection: $fecha, in: Date()..., displayedComponents: [.date])
                    .datePickerStyle(.graphical).tint(.brand)
                    .padding(10).background(Color.white).clipShape(.rect(cornerRadius: 12))
                    .overlay { RoundedRectangle(cornerRadius: 12).stroke(Color.appBorder, lineWidth: 1) }
                DatePicker("Hora de inicio", selection: $inicio, displayedComponents: [.hourAndMinute])
                DatePicker("Hora de fin", selection: $fin, displayedComponents: [.hourAndMinute])
                if let mensaje { Text(mensaje).font(.system(size: 13)).foregroundStyle(.appSecondary) }
                BrandButton(title: "Guardar turno", backgroundColor: .accentAmber, isLoading: isLoading) {
                    Task { await guardar() }
                }
                if !turnos.isEmpty {
                    FieldLabel(text: "Turnos cargados")
                    ForEach(turnos.sorted { $0.fecha < $1.fecha }, id: \.fecha) { t in
                        HStack {
                            VStack(alignment: .leading) {
                                Text(t.fecha).font(.system(size: 15, weight: .semibold))
                                Text("\(t.horaInicio) a \(t.horaFin)").font(.system(size: 13)).foregroundStyle(.appSecondary)
                            }
                            Spacer()
                            Button(role: .destructive) { Task { await quitar(t) } } label: { Image(systemName: "trash") }
                        }
                        .padding(12).background(Color.white).clipShape(.rect(cornerRadius: 12))
                        .overlay { RoundedRectangle(cornerRadius: 12).stroke(Color.appBorder, lineWidth: 1) }
                    }
                }
            }
            .padding(16)
        }
        .background(Color.appBackground)
        .navigationTitle("De turno")
        .navigationBarTitleDisplayMode(.inline)
        .onAppear { turnos = appState.perfil?.turnos ?? [] }
    }

    private func persistir(_ nuevos: [Turno]) async throws {
        guard var p = appState.perfil else { return }
        p.turnos = nuevos
        p.estaDeTurno = nuevos.contains { $0.fecha == Turno.clave(Date()) }
        try await appState.actualizarPerfil(p)
        turnos = nuevos
    }

    private func guardar() async {
        isLoading = true; mensaje = nil
        var nuevos = turnos.filter { $0.fecha != Turno.clave(fecha) }
        nuevos.append(Turno(fecha: Turno.clave(fecha), horaInicio: hora(inicio), horaFin: hora(fin)))
        do { try await persistir(nuevos); mensaje = "Turno guardado correctamente." }
        catch { mensaje = SupabaseService.mensajeAmigable(error) }
        isLoading = false
    }

    private func quitar(_ t: Turno) async {
        do { try await persistir(turnos.filter { $0.fecha != t.fecha }) }
        catch { mensaje = SupabaseService.mensajeAmigable(error) }
    }
}
