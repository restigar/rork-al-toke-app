import SwiftUI
import PhotosUI
import AVFoundation

/// Mis archivos: fotos y videos propios en Supabase (máximo 12).
/// Clientes: privados. Comercios: públicos, visibles para los clientes.
struct MisArchivosView: View {
    @Environment(AppState.self) private var appState
    @State private var archivos: [UserUpload] = []
    @State private var isLoading = true
    @State private var subiendo = false
    @State private var item: PhotosPickerItem?
    @State private var mensajeError: String?
    @State private var aEliminar: UserUpload?

    private var esComercio: Bool { appState.perfil?.esComercio == true }
    private let maxFiles = 12

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                HStack {
                    Text("Mis fotos y videos").font(.system(size: 16, weight: .bold)).foregroundStyle(.appText)
                    Spacer()
                    Text("\(archivos.count)/\(maxFiles)").font(.system(size: 13)).foregroundStyle(.appSecondary)
                }
                if isLoading {
                    ProgressView().frame(maxWidth: .infinity).padding(.top, 30)
                } else {
                    LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible()), GridItem(.flexible())], spacing: 10) {
                        ForEach(archivos) { a in
                            tile(a)
                        }
                        if archivos.count < maxFiles {
                            PhotosPicker(selection: $item, matching: .any(of: [.images, .videos])) {
                                VStack(spacing: 6) {
                                    if subiendo { ProgressView() }
                                    else { Image(systemName: "photo.badge.plus").font(.system(size: 24)).foregroundStyle(.brand) }
                                    Text("Agregar").font(.system(size: 12, weight: .medium)).foregroundStyle(.appText)
                                }
                                .frame(maxWidth: .infinity).frame(height: 100)
                                .background(Color.mint.opacity(0.15))
                                .clipShape(.rect(cornerRadius: 12))
                                .overlay { RoundedRectangle(cornerRadius: 12).stroke(Color.appBorder, lineWidth: 1) }
                            }
                            .disabled(subiendo)
                        }
                    }
                }
                if let mensajeError {
                    Text(mensajeError).font(.system(size: 13)).foregroundStyle(.red)
                }
                Text(esComercio
                     ? "Tus fotos y videos son visibles para los clientes de la app."
                     : "Tus archivos son privados: solo vos podés verlos.")
                    .font(.system(size: 12)).foregroundStyle(.appSecondary)
                Text("Fotos JPG o PNG hasta 10 MB y videos hasta 50 MB.")
                    .font(.system(size: 12)).foregroundStyle(.appSecondary)
            }
            .padding(16)
        }
        .background(Color.appBackground)
        .navigationTitle("Mis archivos")
        .navigationBarTitleDisplayMode(.inline)
        .task { await cargar() }
        .refreshable { await cargar() }
        .onChange(of: item) { Task { await procesar() } }
        .confirmationDialog("¿Eliminar este archivo?", isPresented: Binding(
            get: { aEliminar != nil }, set: { if !$0 { aEliminar = nil } }
        ), titleVisibility: .visible) {
            Button("Eliminar", role: .destructive) {
                if let a = aEliminar { Task { await eliminar(a) } }
            }
            Button("Cancelar", role: .cancel) {}
        }
    }

    private func tile(_ a: UserUpload) -> some View {
        ZStack(alignment: .topTrailing) {
            if a.tipo == "video" {
                ZStack {
                    RoundedRectangle(cornerRadius: 12).fill(Color.brand).frame(height: 100)
                    Image(systemName: "play.circle.fill").font(.system(size: 30)).foregroundStyle(.white)
                }
            } else if let u = URL(string: a.url) {
                AsyncImage(url: u) { phase in
                    if let img = phase.image { img.resizable().scaledToFill() }
                    else { Color(hex: "#f3f4f6") }
                }
                .frame(height: 100).frame(maxWidth: .infinity).clipped()
                .clipShape(.rect(cornerRadius: 12))
            } else {
                RoundedRectangle(cornerRadius: 12).fill(Color(hex: "#f3f4f6")).frame(height: 100)
            }
            Button { aEliminar = a } label: {
                Image(systemName: "trash.circle.fill").font(.system(size: 22)).foregroundStyle(.red)
                    .background(.white, in: .circle)
            }
            .padding(4)
        }
    }

    private func cargar() async {
        archivos = (try? await SupabaseService.listarMisArchivos()) ?? archivos
        isLoading = false
    }

    private func procesar() async {
        guard let item else { return }
        mensajeError = nil
        subiendo = true
        defer { subiendo = false; self.item = nil }
        do {
            if item.supportedContentTypes.contains(where: { $0.conforms(to: .movie) }) {
                guard let v = try? await item.loadTransferable(type: VideoElegido.self) else {
                    throw SupabaseService.ServiceError(message: "No se pudo leer el video. Volvé a elegirlo.")
                }
                let data = try Data(contentsOf: v.url, options: .mappedIfSafe)
                guard data.count <= 50 * 1024 * 1024 else {
                    throw SupabaseService.ServiceError(message: "El video supera los 50 MB permitidos.")
                }
                let ext = v.url.pathExtension.lowercased() == "mp4" ? "mp4" : "mov"
                try await SupabaseService.subirMiArchivo(
                    data: data, ext: ext,
                    contentType: ext == "mp4" ? "video/mp4" : "video/quicktime",
                    tipo: "video", esComercio: esComercio)
            } else if let data = try? await item.loadTransferable(type: Data.self) {
                guard data.count <= 10 * 1024 * 1024 else {
                    throw SupabaseService.ServiceError(message: "La foto supera los 10 MB permitidos.")
                }
                let esPng = data.starts(with: [0x89, 0x50, 0x4E, 0x47])
                let esJpg = data.starts(with: [0xFF, 0xD8, 0xFF])
                guard esPng || esJpg else {
                    throw SupabaseService.ServiceError(message: "Formato no permitido. Usá fotos JPG o PNG.")
                }
                try await SupabaseService.subirMiArchivo(
                    data: data, ext: esPng ? "png" : "jpg",
                    contentType: esPng ? "image/png" : "image/jpeg",
                    tipo: "imagen", esComercio: esComercio)
            } else {
                throw SupabaseService.ServiceError(message: "No se pudo leer el archivo elegido.")
            }
            await cargar()
        } catch {
            mensajeError = SupabaseService.mensajeAmigable(error)
        }
    }

    private func eliminar(_ a: UserUpload) async {
        aEliminar = nil
        do {
            try await SupabaseService.eliminarMiArchivo(a)
            archivos.removeAll { $0.id == a.id }
        } catch {
            mensajeError = SupabaseService.mensajeAmigable(error)
        }
    }
}
