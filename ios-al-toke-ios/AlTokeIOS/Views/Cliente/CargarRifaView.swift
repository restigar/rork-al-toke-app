import SwiftUI
import PhotosUI
import CoreLocation

/// Publicar una rifa (máximo 2 activas) y administrar las propias.
struct CargarRifaView: View {
    @Environment(AppState.self) private var appState
    @Environment(\.dismiss) private var dismiss

    @State private var titulo = ""
    @State private var descripcion = ""
    @State private var precio = ""
    @State private var cantidad = "100"
    @State private var vendidos: [Int] = []
    @State private var fecha = Date()
    @State private var direccion = ""
    @State private var contacto = ""
    @State private var ubicacion: CLLocation?
    @State private var ciudad = ""
    @State private var item: PhotosPickerItem?
    @State private var imagen: UIImage?
    @State private var verificando = false
    @State private var guardando = false
    @State private var buscandoUbicacion = false
    @State private var mensajeError: String?
    @State private var avisoPublicacion: AvisoPublicacion?
    @State private var misRifas: [Rifa] = []
    @State private var editandoNueva = false
    @State private var editando: Rifa?
    @State private var borrador: [Int] = []
    @State private var idEditado: String?
    @State private var aSortear: Rifa?
    @State private var aEliminar: Rifa?
    @State private var habilitadas: Bool?

    private var cantidadNumero: Int { min(1000, Int(cantidad) ?? 0) }
    private var sinCupo: Bool { misRifas.count >= Rifa.maxActivas }
    private var rango: ClosedRange<Date> {
        let hoy = Calendar.current.startOfDay(for: Date())
        return hoy...(Calendar.current.date(byAdding: .day, value: Rifa.maxDiasSorteo, to: hoy) ?? hoy)
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                if habilitadas == false {
                    HStack(spacing: 8) {
                        Image(systemName: "ticket").font(.system(size: 14)).foregroundStyle(Color(hex: "#b45309"))
                        Text("Rifas: próximamente. Ya podés ver el formulario, pero todavía no se pueden publicar.")
                            .font(.system(size: 13)).foregroundStyle(Color(hex: "#92400e"))
                        Spacer(minLength: 0)
                    }
                    .padding(10)
                    .background(Color(hex: "#fffbeb"), in: .rect(cornerRadius: 10))
                }
                formulario
                Text("Mis rifas activas (\(misRifas.count)/\(Rifa.maxActivas))")
                    .font(.system(size: 17, weight: .bold)).foregroundStyle(.appText).padding(.top, 10)
                if misRifas.isEmpty {
                    Text("Todavía no tenés rifas activas.").font(.system(size: 13)).foregroundStyle(.appSecondary)
                }
                ForEach(misRifas) { miRifa($0) }
            }
            .padding(16)
        }
        .background(Color.appBackground)
        .scrollDismissesKeyboard(.interactively)
        .navigationTitle("Cargar Rifa")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cerrar") { dismiss() } } }
        .task { await cargarMias() }
        .sheet(isPresented: $editandoNueva) {
            GrillaNumerosView(titulo: titulo.isEmpty ? "Mi rifa" : titulo, premio: descripcion,
                              cantidad: cantidadNumero, vendidos: $vendidos, editable: true)
        }
        .sheet(item: $editando, onDismiss: { Task { await guardarNumeros() } }) { r in
            GrillaNumerosView(titulo: r.titulo, premio: r.descripcion, cantidad: r.cantidadNumeros,
                              vendidos: $borrador, editable: true)
        }
        .alert(avisoPublicacion?.titulo ?? "", isPresented: Binding(get: { avisoPublicacion != nil }, set: { if !$0 { avisoPublicacion = nil } }), presenting: avisoPublicacion) { _ in
            Button("OK", role: .cancel) {}
        } message: { aviso in
            Text(aviso.mensaje)
        }
        .alert("¿Ya se sorteó?", isPresented: Binding(get: { aSortear != nil }, set: { if !$0 { aSortear = nil } }), presenting: aSortear) { r in
            Button("Confirmar") { Task { await accion { try await SupabaseService.actualizarRifa(id: r.id, cambios: ["sorteada": true]) } } }
            Button("Cancelar", role: .cancel) {}
        } message: { _ in Text("La rifa deja de mostrarse y podés cargar otra.") }
        .alert("¿Eliminar rifa?", isPresented: Binding(get: { aEliminar != nil }, set: { if !$0 { aEliminar = nil } }), presenting: aEliminar) { r in
            Button("Eliminar", role: .destructive) { Task { await accion { try await SupabaseService.deleteRifa(id: r.id) } } }
            Button("Cancelar", role: .cancel) {}
        } message: { _ in Text("No se puede deshacer.") }
    }

    @ViewBuilder private var formulario: some View {
        FieldLabel(text: "Título")
        TextField("Ej: Rifa de una bicicleta", text: $titulo).styledField()
        FieldLabel(text: "Descripción")
        TextField("Contá el premio y los detalles", text: $descripcion, axis: .vertical).lineLimit(3...6).styledField()
        FieldLabel(text: "Precio por número")
        TextField("0", text: $precio).keyboardType(.decimalPad).styledField()
        FieldLabel(text: "Cantidad de números")
        TextField("100", text: $cantidad).keyboardType(.numberPad).styledField()
            .onChange(of: cantidad) {
                let digitos = cantidad.filter(\.isNumber)
                let limpio = Int(digitos).map { String(min(1000, $0)) } ?? ""
                if limpio != cantidad { cantidad = limpio }
            }
        nota(cantidadNumero > 0 ? "Del 0 al \(cantidadNumero - 1) (máximo del 0 al 999)" : "Máximo 1000 números, del 0 al 999")
        Button { editandoNueva = true } label: {
            secundario("Editar números (\(vendidos.filter { $0 < cantidadNumero }.count) vendidos)", "square.grid.3x3")
        }
        .disabled(cantidadNumero < 1)
        FieldLabel(text: "Fecha de Sorteo")
        DatePicker("Fecha de Sorteo", selection: $fecha, in: rango, displayedComponents: [.date])
            .datePickerStyle(.compact).tint(.brand)
        nota("Hasta 30 días corridos desde hoy")
        FieldLabel(text: "Foto del premio")
        if let imagen {
            Color(hex: "#eef2f7").frame(height: 160)
                .overlay { Image(uiImage: imagen).resizable().scaledToFill().allowsHitTesting(false) }
                .clipShape(.rect(cornerRadius: 12))
        }
        PhotosPicker(selection: $item, matching: .images) {
            secundario(verificando ? "Verificando imagen..." : (imagen == nil ? "Seleccionar foto" : "Cambiar foto"), "photo")
        }
        .disabled(verificando)
        .onChange(of: item) { Task { await procesarFoto() } }
        FieldLabel(text: "Dirección (opcional)")
        TextField("Calle y número", text: $direccion).styledField()
        Button { Task { await usarMiUbicacion() } } label: {
            secundario(buscandoUbicacion ? "Buscando..." : "Usar mi ubicación actual", "location.fill")
        }
        if !ciudad.isEmpty { nota("Ubicación guardada: \(ciudad)") }
        FieldLabel(text: "Número de contacto (WhatsApp)")
        TextField("Ej: 5491112345678", text: $contacto).keyboardType(.phonePad).styledField()
        nota("Tu rifa aparece en \"Ver Rifas\" hasta la fecha del sorteo.")
        if let mensajeError {
            Text(mensajeError).font(.system(size: 13)).foregroundStyle(.red)
        }
        BrandButton(title: sinCupo ? "Ya tenés 2 rifas activas" : "Publicar Rifa", backgroundColor: .accentGreen, isLoading: guardando) {
            Task { await publicar() }
        }
        .disabled(sinCupo || guardando || verificando)
        .opacity(sinCupo ? 0.5 : 1)
    }

    private func nota(_ texto: String) -> some View {
        Text(texto).font(.system(size: 12)).foregroundStyle(.appSecondary)
    }

    private func secundario(_ texto: String, _ icono: String) -> some View {
        Label(texto, systemImage: icono)
            .font(.system(size: 14, weight: .medium))
            .frame(maxWidth: .infinity).padding(.vertical, 11)
            .background(Color.white, in: .rect(cornerRadius: 12))
            .overlay { RoundedRectangle(cornerRadius: 12).stroke(Color.appBorder, lineWidth: 1) }
    }

    private func miRifa(_ r: Rifa) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            if !r.imagenUrl.isEmpty {
                OfertaMediaView(url: r.imagenUrl, height: 140).clipShape(.rect(cornerRadius: 10))
            }
            Text(r.titulo).font(.system(size: 16, weight: .bold)).foregroundStyle(.appText)
            nota("Sorteo \(r.fechaLegible) · \(r.vendidos.count) de \(r.cantidadNumeros) vendidos")
            Button {
                borrador = r.vendidos
                idEditado = r.id
                editando = r
            } label: { secundario("Editar números", "square.grid.3x3") }
            Button { aSortear = r } label: { secundario("Marcar como sorteada", "checkmark.circle") }
            Button("Eliminar", role: .destructive) { aEliminar = r }
                .font(.system(size: 13)).frame(maxWidth: .infinity)
        }
        .padding(12)
        .background(Color.white, in: .rect(cornerRadius: 14))
        .overlay { RoundedRectangle(cornerRadius: 14).stroke(Color.appBorder, lineWidth: 1) }
    }

    private func cargarMias() async {
        habilitadas = await SupabaseService.fetchRifasHabilitadas()
        do {
            let todas = try await SupabaseService.fetchRifas()
            misRifas = todas.filter { $0.clienteId == appState.perfil?.id }
        } catch {
            mensajeError = SupabaseService.mensajeAmigable(error)
        }
    }

    private func accion(_ operacion: () async throws -> Void) async {
        do {
            try await operacion()
            mensajeError = nil
            await cargarMias()
        } catch {
            mensajeError = SupabaseService.mensajeAmigable(error)
        }
    }

    private func guardarNumeros() async {
        guard let id = idEditado else { return }
        idEditado = nil
        let numeros = borrador
        await accion { try await SupabaseService.actualizarRifa(id: id, cambios: ["vendidos": numeros]) }
    }

    private func procesarFoto() async {
        guard let item, let data = try? await item.loadTransferable(type: Data.self), let elegida = UIImage(data: data) else { return }
        mensajeError = nil
        verificando = true
        defer { verificando = false }
        if await ModeracionService.esApropiada(imagen: elegida) {
            imagen = elegida
        } else {
            self.item = nil
            mensajeError = "Contenido no permitido. La imagen tiene contenido inapropiado o no permitiste revisarla. Elegí una imagen diferente."
        }
    }

    private func usarMiUbicacion() async {
        buscandoUbicacion = true
        defer { buscandoUbicacion = false }
        LocationManager.shared.solicitarPermiso()
        for _ in 0..<12 {
            if let loc = LocationManager.shared.ubicacion {
                ubicacion = loc
                if let p = try? await CLGeocoder().reverseGeocodeLocation(loc).first {
                    ciudad = p.locality ?? p.administrativeArea ?? "Sin ciudad"
                    if direccion.isEmpty {
                        direccion = [p.thoroughfare, p.subThoroughfare, p.locality].compactMap { $0 }.joined(separator: " ")
                    }
                }
                return
            }
            try? await Task.sleep(for: .milliseconds(500))
        }
        mensajeError = "No pudimos obtener tu ubicación. Revisá el permiso en Ajustes."
    }

    private func publicar() async {
        guard let perfil = appState.perfil, let uid = SupabaseService.usuarioActualId else { return }
        // Mismo orden y textos que Android: primero el interruptor, después los campos.
        let habilitado = await SupabaseService.fetchRifasHabilitadas()
        habilitadas = habilitado
        guard habilitado else {
            avisoPublicacion = AvisoPublicacion(titulo: "Rifas: próximamente", mensaje: "Estamos gestionando las autorizaciones legales para habilitar las rifas. Por ahora no se pueden publicar.")
            return
        }
        guard !titulo.isEmpty, !descripcion.isEmpty, !precio.isEmpty else {
            avisoPublicacion = AvisoPublicacion(titulo: "Error", mensaje: "Por favor completá todos los campos"); return
        }
        guard let precioNum = Double(precio.replacingOccurrences(of: ",", with: ".")), precioNum >= 0 else {
            avisoPublicacion = AvisoPublicacion(titulo: "Error", mensaje: "El precio debe ser un número válido"); return
        }
        guard cantidadNumero >= 1 else {
            avisoPublicacion = AvisoPublicacion(titulo: "Error", mensaje: "Indicá la cantidad de números (de 1 a 1000, del 0 al 999)"); return
        }
        let hoy = Rifa.fechaISO(Date())
        let maximo = Rifa.fechaISO(Calendar.current.date(byAdding: .day, value: Rifa.maxDiasSorteo, to: Date()) ?? Date())
        let elegida = Rifa.fechaISO(fecha)
        guard elegida >= hoy, elegida <= maximo else {
            avisoPublicacion = AvisoPublicacion(titulo: "Error", mensaje: "El sorteo tiene que ser dentro de los próximos 30 días"); return
        }
        await cargarMias()
        if sinCupo {
            avisoPublicacion = AvisoPublicacion(titulo: "Límite alcanzado", mensaje: "Ya tenés 2 rifas activas. Cuando se sortee una vas a poder cargar otra."); return
        }
        guardando = true
        mensajeError = nil
        defer { guardando = false }
        do {
            var r = Rifa(id: UUID().uuidString, clienteId: uid, clienteNombre: perfil.name, titulo: titulo,
                         descripcion: descripcion, precio: precioNum, fechaSorteo: Rifa.fechaISO(fecha),
                         cantidadNumeros: cantidadNumero, vendidos: vendidos.filter { $0 < cantidadNumero })
            r.direccion = direccion
            r.numeroContacto = contacto
            r.latitud = ubicacion?.coordinate.latitude
            r.longitud = ubicacion?.coordinate.longitude
            r.ciudad = ciudad
            if let imagen, let data = imagen.jpegData(compressionQuality: 0.7) {
                r.imagenUrl = try await SupabaseService.subirMediaOferta(data: data)
            }
            try await SupabaseService.saveRifa(r)
            titulo = ""; descripcion = ""; precio = ""; vendidos = []; imagen = nil; item = nil
            avisoPublicacion = AvisoPublicacion(titulo: "Éxito", mensaje: "Tu rifa ya está publicada")
            await cargarMias()
        } catch {
            avisoPublicacion = AvisoPublicacion(titulo: "No se pudo publicar", mensaje: SupabaseService.mensajeAmigable(error))
        }
    }
}

/// Aviso emergente al publicar una rifa, con los mismos textos que Android.
private struct AvisoPublicacion: Identifiable {
    let id = UUID()
    let titulo: String
    let mensaje: String
}
