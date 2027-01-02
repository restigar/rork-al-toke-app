import SwiftUI
import PhotosUI
import AVFoundation
import CoreLocation

private func sinAcentos(_ t: String) -> String {
    t.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: .current)
}

/// Ofertas del día publicadas por clientes: se elige la fecha y se ordenan primero las de tu ciudad.
struct OfertasDelDiaView: View {
    @Environment(AppState.self) private var appState
    @State private var ofertas: [OfertaDelDia] = []
    @State private var fecha = Date()
    @State private var isLoading = true
    @State private var ciudadUsuario: String?
    @State private var showCargar = false
    @State private var aEliminar: OfertaDelDia?

    private var delDia: [OfertaDelDia] {
        let lista = ofertas.filter { Calendar.current.isDate($0.fecha, inSameDayAs: fecha) }
        guard let ciudadUsuario else { return lista }
        let c = sinAcentos(ciudadUsuario)
        func deZona(_ o: OfertaDelDia) -> Bool {
            let oc = sinAcentos(o.ciudad)
            return !oc.isEmpty && (oc.contains(c) || c.contains(oc))
        }
        return lista.filter(deZona) + lista.filter { !deZona($0) }
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 14) {
                    DatePicker("Fecha", selection: $fecha, displayedComponents: [.date])
                        .datePickerStyle(.compact)
                        .tint(.brand)
                        .padding(12)
                        .background(Color.white)
                        .clipShape(.rect(cornerRadius: 12))
                        .overlay { RoundedRectangle(cornerRadius: 12).stroke(Color.appBorder, lineWidth: 1) }

                    if isLoading {
                        ProgressView().padding(.top, 30)
                    } else if delDia.isEmpty {
                        VStack(spacing: 8) {
                            Image(systemName: "calendar.badge.exclamationmark")
                                .font(.system(size: 38)).foregroundStyle(.appSecondary)
                            Text("No hay ofertas para esta fecha")
                                .font(.system(size: 15, weight: .medium)).foregroundStyle(.appSecondary)
                        }.padding(.top, 30)
                    } else {
                        ForEach(delDia) { oferta in
                            tarjeta(oferta)
                        }
                    }
                }
                .padding(16)
            }
            .background(Color.appBackground)
            .navigationTitle("Ofertas del día")
            .navigationBarTitleDisplayMode(.inline)
            .toolbarBackground(Color.brand, for: .navigationBar)
            .toolbarBackground(.visible, for: .navigationBar)
            .toolbarColorScheme(.dark, for: .navigationBar)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button { showCargar = true } label: { Label("Publicar", systemImage: "plus") }
                }
            }
            .sheet(isPresented: $showCargar, onDismiss: { Task { await cargar() } }) {
                NavigationStack { CargarOfertaDiaView() }
            }
            .confirmationDialog("¿Eliminar esta oferta?", isPresented: Binding(
                get: { aEliminar != nil }, set: { if !$0 { aEliminar = nil } }
            ), titleVisibility: .visible) {
                Button("Eliminar", role: .destructive) {
                    if let o = aEliminar {
                        Task {
                            try? await SupabaseService.deleteOfertaDelDia(id: o.id)
                            ofertas.removeAll { $0.id == o.id }
                        }
                    }
                }
                Button("Cancelar", role: .cancel) {}
            }
            .task {
                await cargar()
                await obtenerCiudad()
            }
            .refreshable { await cargar() }
        }
        .tint(.white)
    }

    private func cargar() async {
        ofertas = (try? await SupabaseService.fetchOfertasDelDia()) ?? ofertas
        isLoading = false
    }

    private func obtenerCiudad() async {
        LocationManager.shared.solicitarPermiso()
        for _ in 0..<10 {
            if let loc = LocationManager.shared.ubicacion {
                if let p = try? await CLGeocoder().reverseGeocodeLocation(loc).first {
                    ciudadUsuario = p.locality ?? p.administrativeArea
                }
                return
            }
            try? await Task.sleep(for: .milliseconds(500))
        }
    }

    private func tarjeta(_ o: OfertaDelDia) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            if !o.imagenUrl.isEmpty {
                OfertaMediaView(url: o.imagenUrl, height: 170).clipShape(.rect(cornerRadius: 10))
            }
            HStack {
                Text(o.titulo).font(.system(size: 16, weight: .bold)).foregroundStyle(.appText)
                Spacer()
                Text("$ \(String(format: "%.0f", o.precio))")
                    .font(.system(size: 16, weight: .bold)).foregroundStyle(.accentGreen)
            }
            Text(o.descripcion).font(.system(size: 14)).foregroundStyle(.appSecondary)
            Text("Publicó \(o.clienteNombre)").font(.system(size: 12)).foregroundStyle(.appSecondary)
            if !o.direccion.isEmpty {
                Label(o.direccion + (o.ciudad.isEmpty ? "" : ", \(o.ciudad)"), systemImage: "mappin.and.ellipse")
                    .font(.system(size: 13)).foregroundStyle(.appText)
            }
            HStack(spacing: 10) {
                if !o.numeroContacto.isEmpty {
                    let tel = o.numeroContacto.filter(\.isNumber)
                    Link(destination: URL(string: "https://wa.me/\(tel)")!) {
                        Label("WhatsApp", systemImage: "message.fill")
                            .font(.system(size: 13, weight: .semibold))
                            .frame(maxWidth: .infinity).padding(.vertical, 9)
                            .background(Color.whatsapp).foregroundStyle(.white).clipShape(.capsule)
                    }
                }
                if let lat = o.latitud, let lon = o.longitud {
                    Link(destination: URL(string: "http://maps.apple.com/?daddr=\(lat),\(lon)")!) {
                        Label("Cómo llegar", systemImage: "location.fill")
                            .font(.system(size: 13, weight: .semibold))
                            .frame(maxWidth: .infinity).padding(.vertical, 9)
                            .background(Color.brand).foregroundStyle(.white).clipShape(.capsule)
                    }
                }
            }
            if o.clienteId == appState.perfil?.id {
                Button("Eliminar mi oferta", role: .destructive) { aEliminar = o }
                    .font(.system(size: 13))
            }
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.white)
        .clipShape(.rect(cornerRadius: 14))
        .overlay { RoundedRectangle(cornerRadius: 14).stroke(Color.appBorder, lineWidth: 1) }
    }
}

/// Publicar una oferta del día (máximo 2 por cliente y fecha).
struct CargarOfertaDiaView: View {
    @Environment(AppState.self) private var appState
    @Environment(\.dismiss) private var dismiss

    @State private var titulo = ""
    @State private var descripcion = ""
    @State private var precio = ""
    @State private var fecha = Date()
    @State private var direccion = ""
    @State private var contacto = ""
    @State private var ubicacion: CLLocation?
    @State private var ciudad = ""
    @State private var item: PhotosPickerItem?
    @State private var imagen: UIImage?
    @State private var videoURL: URL?
    @State private var isLoading = false
    @State private var buscandoUbicacion = false
    @State private var mensajeError: String?
    @State private var publicada = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                FieldLabel(text: "Título")
                TextField("Ej: Vendo bicicleta", text: $titulo).styledField()
                FieldLabel(text: "Descripción")
                TextField("Contá los detalles", text: $descripcion, axis: .vertical).lineLimit(3...6).styledField()
                FieldLabel(text: "Precio")
                TextField("0", text: $precio).keyboardType(.decimalPad).styledField()
                FieldLabel(text: "Fecha")
                DatePicker("Fecha", selection: $fecha, in: Calendar.current.startOfDay(for: Date())..., displayedComponents: [.date])
                    .datePickerStyle(.compact).tint(.brand)
                FieldLabel(text: "Dirección (opcional)")
                TextField("Calle y número", text: $direccion).styledField()
                Button {
                    Task { await usarMiUbicacion() }
                } label: {
                    Label(buscandoUbicacion ? "Buscando..." : "Usar mi ubicación actual", systemImage: "location.fill")
                        .font(.system(size: 14, weight: .medium))
                        .frame(maxWidth: .infinity).padding(.vertical, 10)
                        .background(Color.white).clipShape(.rect(cornerRadius: 12))
                        .overlay { RoundedRectangle(cornerRadius: 12).stroke(Color.appBorder, lineWidth: 1) }
                }
                if !ciudad.isEmpty { Text("Ciudad: \(ciudad)").font(.system(size: 12)).foregroundStyle(.appSecondary) }
                FieldLabel(text: "Número de contacto (opcional)")
                TextField("+54 9 ...", text: $contacto).keyboardType(.phonePad).styledField()

                FieldLabel(text: "Foto o video (opcional, video hasta 30 s)")
                if let imagen {
                    Image(uiImage: imagen).resizable().scaledToFill().frame(height: 150)
                        .frame(maxWidth: .infinity).clipped().clipShape(.rect(cornerRadius: 12))
                } else if let videoURL {
                    OfertaMediaView(url: videoURL.absoluteString, height: 180).clipShape(.rect(cornerRadius: 12))
                }
                PhotosPicker(selection: $item, matching: .any(of: [.images, .videos])) {
                    Label(imagen == nil && videoURL == nil ? "Seleccionar foto o video" : "Cambiar foto o video",
                          systemImage: "photo.on.rectangle")
                        .font(.system(size: 14, weight: .medium))
                        .frame(maxWidth: .infinity).padding(.vertical, 11)
                        .background(Color.white).clipShape(.rect(cornerRadius: 12))
                        .overlay { RoundedRectangle(cornerRadius: 12).stroke(Color.appBorder, lineWidth: 1) }
                }
                .onChange(of: item) { Task { await procesar() } }

                if let mensajeError {
                    Text(mensajeError).font(.system(size: 13)).foregroundStyle(.red)
                }
                BrandButton(title: "Publicar oferta del día", backgroundColor: .accentGreen, isLoading: isLoading) {
                    Task { await publicar() }
                }
            }
            .padding(16)
        }
        .background(Color.appBackground)
        .navigationTitle("Cargar oferta del día")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cerrar") { dismiss() } } }
        .alert("Oferta publicada", isPresented: $publicada) {
            Button("OK") { dismiss() }
        } message: { Text("Tu oferta del día ya la pueden ver los demás.") }
    }

    private func procesar() async {
        guard let item else { return }
        mensajeError = nil
        if item.supportedContentTypes.contains(where: { $0.conforms(to: .movie) }) {
            guard let v = try? await item.loadTransferable(type: VideoElegido.self) else {
                mensajeError = "No se pudo leer el video. Volvé a elegirlo."; return
            }
            let d = (try? await AVURLAsset(url: v.url).load(.duration).seconds) ?? 0
            if d > 30.5 { mensajeError = "El video dura más de 30 segundos. Elegí uno más corto."; self.item = nil; return }
            imagen = nil; videoURL = v.url
        } else if let data = try? await item.loadTransferable(type: Data.self), let elegida = UIImage(data: data) {
            if await !ModeracionService.esApropiada(imagen: elegida) {
                mensajeError = "Contenido no permitido. La imagen tiene contenido inapropiado o no permitiste revisarla y no puede ser utilizada. Elegí una imagen diferente."
                self.item = nil
                return
            }
            videoURL = nil; imagen = elegida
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
                    ciudad = p.locality ?? p.administrativeArea ?? ""
                    if direccion.isEmpty {
                        direccion = [p.thoroughfare, p.subThoroughfare].compactMap { $0 }.joined(separator: " ")
                    }
                }
                return
            }
            try? await Task.sleep(for: .milliseconds(500))
        }
        mensajeError = "No pudimos obtener tu ubicación. Revisá el permiso en Ajustes."
    }

    private func publicar() async {
        guard let perfil = appState.perfil else { return }
        guard !titulo.isEmpty, !descripcion.isEmpty, !precio.isEmpty else {
            mensajeError = "Por favor completá todos los campos."; return
        }
        guard let precioNum = Double(precio.replacingOccurrences(of: ",", with: ".")) else {
            mensajeError = "El precio debe ser un número válido."; return
        }
        isLoading = true; mensajeError = nil
        do {
            let existentes = try await SupabaseService.fetchOfertasDelDia()
            let hoy = existentes.filter { $0.clienteId == perfil.id && Calendar.current.isDate($0.fecha, inSameDayAs: fecha) }
            if hoy.count >= 2 {
                throw SupabaseService.ServiceError(message: "Ya publicaste 2 ofertas para esta fecha. Solo se pueden 2 por día.")
            }
            var o = OfertaDelDia(id: UUID().uuidString, clienteId: perfil.id, clienteNombre: perfil.name,
                                 titulo: titulo, descripcion: descripcion, precio: precioNum, fecha: fecha)
            o.direccion = direccion
            o.numeroContacto = contacto
            o.ciudad = ciudad
            o.latitud = ubicacion?.coordinate.latitude
            o.longitud = ubicacion?.coordinate.longitude
            if let videoURL {
                let data = try Data(contentsOf: videoURL, options: .mappedIfSafe)
                guard data.count <= 50 * 1024 * 1024 else {
                    throw SupabaseService.ServiceError(message: "El video supera los 50 MB permitidos.")
                }
                let ext = videoURL.pathExtension.lowercased() == "mp4" ? "mp4" : "mov"
                o.imagenUrl = try await SupabaseService.subirMediaOferta(
                    data: data, ext: ext, contentType: ext == "mp4" ? "video/mp4" : "video/quicktime")
            } else if let imagen, let data = imagen.jpegData(compressionQuality: 0.7) {
                o.imagenUrl = try await SupabaseService.subirMediaOferta(data: data)
            }
            try await SupabaseService.saveOfertaDelDia(o)
            isLoading = false
            publicada = true
        } catch {
            isLoading = false
            mensajeError = SupabaseService.mensajeAmigable(error)
        }
    }
}
