import SwiftUI
import CoreLocation

/// Rifas activas, filtradas por localidad (arranca en la tuya).
struct VerRifasView: View {
    private static let todas = "Todas"

    @State private var rifas: [Rifa] = []
    @State private var cargando = true
    @State private var mensajeError: String?
    @State private var localidad = VerRifasView.todas
    @State private var miCiudad = ""
    @State private var eligio = false
    @State private var abierta: Rifa?
    @State private var habilitadas: Bool?

    private var localidades: [String] {
        var vistas = Set<String>()
        return [Self.todas] + ([miCiudad] + rifas.map(\.ciudad)).filter {
            !$0.isEmpty && vistas.insert(Busqueda.normalizar($0)).inserted
        }
    }

    private var visibles: [Rifa] {
        localidad == Self.todas ? rifas : rifas.filter { Busqueda.normalizar($0.ciudad) == Busqueda.normalizar(localidad) }
    }

    var body: some View {
        VStack(spacing: 0) {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    Text("Localidad").font(.system(size: 13, weight: .bold)).foregroundStyle(.appText)
                    ForEach(localidades, id: \.self) { l in
                        Button(l) { eligio = true; localidad = l }
                            .font(.system(size: 13, weight: .medium))
                            .padding(.horizontal, 14).padding(.vertical, 8)
                            .background(l == localidad ? Color.brand : Color.white, in: .capsule)
                            .foregroundStyle(l == localidad ? Color.white : Color.appText)
                    }
                }
                .padding(.horizontal, 16).padding(.vertical, 10)
            }
            ScrollView {
                LazyVStack(spacing: 14) {
                    if cargando || habilitadas == nil {
                        ProgressView().padding(.top, 30)
                    } else if habilitadas == false {
                        VStack(spacing: 10) {
                            Image(systemName: "lock.fill").font(.system(size: 36)).foregroundStyle(.appSecondary)
                            Text("Rifas: próximamente").font(.system(size: 17, weight: .bold)).foregroundStyle(.appText)
                            Text("Estamos gestionando las autorizaciones legales para habilitar las rifas. Por ahora no están disponibles.")
                                .font(.system(size: 14)).foregroundStyle(.appSecondary).multilineTextAlignment(.center)
                        }
                        .padding(.horizontal, 32).padding(.top, 40)
                    } else if let mensajeError {
                        aviso(mensajeError)
                    } else if visibles.isEmpty {
                        aviso("No hay rifas activas en \(localidad == Self.todas ? "este momento" : localidad).")
                    } else {
                        ForEach(visibles) { tarjeta($0) }
                    }
                }
                .padding(16)
            }
            .refreshable { await cargar() }
        }
        .background(Color.appBackground)
        .navigationTitle("Ver Rifas")
        .navigationBarTitleDisplayMode(.inline)
        .sheet(item: $abierta) { r in
            GrillaNumerosView(titulo: r.titulo, premio: r.descripcion, cantidad: r.cantidadNumeros,
                              vendidos: .constant(r.vendidos))
        }
        .task {
            await cargar()
            await obtenerCiudad()
        }
    }

    private func aviso(_ texto: String) -> some View {
        Text(texto).font(.system(size: 15)).foregroundStyle(.appSecondary)
            .multilineTextAlignment(.center).padding(.top, 30)
    }

    private func cargar() async {
        let ok = await SupabaseService.fetchRifasHabilitadas()
        habilitadas = ok
        guard ok else { rifas = []; cargando = false; return }
        do {
            rifas = try await SupabaseService.fetchRifas()
            mensajeError = nil
        } catch {
            mensajeError = SupabaseService.mensajeAmigable(error)
        }
        cargando = false
    }

    private func obtenerCiudad() async {
        LocationManager.shared.solicitarPermiso()
        for _ in 0..<10 {
            if let loc = LocationManager.shared.ubicacion {
                if let p = try? await CLGeocoder().reverseGeocodeLocation(loc).first {
                    miCiudad = p.locality ?? p.administrativeArea ?? ""
                    if !eligio, !miCiudad.isEmpty {
                        localidad = localidades.first { Busqueda.normalizar($0) == Busqueda.normalizar(miCiudad) } ?? Self.todas
                    }
                }
                return
            }
            try? await Task.sleep(for: .milliseconds(500))
        }
    }

    private func ubicacion(_ r: Rifa) -> URL? {
        var partes = URLComponents(string: "https://maps.apple.com/")
        if let lat = r.latitud, let lon = r.longitud {
            partes?.queryItems = [URLQueryItem(name: "daddr", value: "\(lat),\(lon)")]
        } else if !r.direccion.isEmpty {
            partes?.queryItems = [URLQueryItem(name: "q", value: r.direccion)]
        } else {
            return nil
        }
        return partes?.url
    }

    private func tarjeta(_ r: Rifa) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            if !r.imagenUrl.isEmpty {
                OfertaMediaView(url: r.imagenUrl, height: 170).clipShape(.rect(cornerRadius: 10))
            }
            Text(r.titulo).font(.system(size: 16, weight: .bold)).foregroundStyle(.appText)
            Text(r.descripcion).font(.system(size: 14)).foregroundStyle(.appSecondary)
            Text("$ \(String(format: "%.0f", r.precio)) por número")
                .font(.system(size: 16, weight: .bold)).foregroundStyle(.accentGreen)
            Group {
                Text("Sorteo: \(r.fechaLegible) · \(r.cantidadNumeros - r.vendidos.count) libres de \(r.cantidadNumeros)")
                Text("Publicado por: \(r.clienteNombre)")
                if !r.direccion.isEmpty { Label(r.direccion, systemImage: "mappin.and.ellipse") }
            }
            .font(.system(size: 12)).foregroundStyle(.appSecondary)
            HStack(spacing: 8) {
                if let url = ubicacion(r) {
                    Link(destination: url) { boton("Ubicación", "location.fill", .brand, .white) }
                }
                Button { abierta = r } label: { boton("Números", "square.grid.3x3", .mint, .brand) }
                if let url = WhatsApp.url(r.numeroContacto, mensaje: "Hola, quiero un número de la rifa \"\(r.titulo)\"") {
                    Link(destination: url) { boton("WhatsApp", "message.fill", .whatsapp, .white) }
                }
            }
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.white)
        .clipShape(.rect(cornerRadius: 14))
        .overlay { RoundedRectangle(cornerRadius: 14).stroke(Color.appBorder, lineWidth: 1) }
    }

    private func boton(_ texto: String, _ icono: String, _ fondo: Color, _ color: Color) -> some View {
        VStack(spacing: 3) {
            Image(systemName: icono)
            Text(texto).lineLimit(1).minimumScaleFactor(0.8)
        }
        .font(.system(size: 13, weight: .semibold))
        .frame(maxWidth: .infinity).padding(.vertical, 8)
        .background(fondo, in: .rect(cornerRadius: 12))
        .foregroundStyle(color)
    }
}
