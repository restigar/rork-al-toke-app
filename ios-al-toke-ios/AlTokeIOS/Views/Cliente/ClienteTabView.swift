import SwiftUI
import CoreLocation
import MapKit

/// Vista principal del cliente: pestañas de comercios y perfil.
struct ClienteTabView: View {
    @State private var tab = 0

    var body: some View {
        TabView(selection: $tab) {
            ClienteHomeView(verOfertasDelDia: { tab = 2 })
                .tabItem { Label("Comercios", systemImage: "storefront") }
                .tag(0)
            OfertasDelDiaView()
                .tabItem { Label("Del día", systemImage: "calendar") }
                .tag(2)
            ClientePerfilView()
                .tabItem { Label("Perfil", systemImage: "person.fill") }
                .tag(1)
        }
        .tint(.brand)
    }
}

/// Listado de comercios con búsqueda, filtro "abiertos" y distancia.
struct ClienteHomeView: View {
    var verOfertasDelDia: () -> Void = {}
    @Environment(AppState.self) private var appState
    @State private var modo: ModoBusqueda = .ofertas
    @State private var showCargarOferta = false
    @State private var showCargarRifa = false
    @State private var verRifas = false
    @State private var comercios: [UserProfile] = []
    @State private var ofertas: [Oferta] = []
    @State private var promedios: [String: SupabaseService.PromedioValoracion] = [:]
    @State private var comercioAValorar: UserProfile?
    @State private var isLoading = true
    @State private var searchText = ""
    @State private var showVoz = false
    @State private var filtro = 0 // 0 todos, 1 abiertos, 2 farmacias
    @State private var porRelevancia = false
    @State private var ordenOfertas = 0 // 0 relevancia, 1 distancia, 2 menor precio
    @State private var idsIA: Set<String> = []
    @State private var buscandoIA = false
    @State private var showMapa = false
    @State private var mensajeError: String?

    private var locationManager: LocationManager { LocationManager.shared }

    private var consulta: String { searchText.trimmingCharacters(in: .whitespaces) }

    /// Ofertas vigentes que coinciden con la búsqueda (solo en modo Ofertas).
    private var ofertasCoincidentes: [Oferta] {
        guard !consulta.isEmpty, modo == .ofertas else { return [] }
        let lista = ofertas.filter {
            idsIA.contains($0.id) || Busqueda.coincide("\($0.titulo) \($0.descripcion) \($0.comercioNombre)", consulta)
        }
        switch ordenOfertas {
        case 1: return lista.sorted { distanciaOferta($0) < distanciaOferta($1) }
        case 2: return lista.sorted { $0.precio < $1.precio }
        default: return lista
        }
    }

    private func distanciaOferta(_ oferta: Oferta) -> Double {
        comercios.first { $0.id == oferta.comercioId }.flatMap { distanciaPara($0) } ?? .greatestFiniteMagnitude
    }

    /// Solo consulta a la IA si no hay coincidencias directas.
    private func buscarConIA() async {
        let texto = consulta, modoActual = modo
        guard !texto.isEmpty, idsIA.isEmpty,
              modoActual == .ofertas ? ofertasCoincidentes.isEmpty : resultados.isEmpty else { return }
        buscandoIA = true
        defer { buscandoIA = false }
        let ids: [String]
        let opciones: [String]
        if modoActual == .ofertas {
            ids = ofertas.map(\.id)
            opciones = ofertas.map { oferta in
                let comercio = comercios.first { $0.id == oferta.comercioId }
                return "\(oferta.titulo) - \(oferta.descripcion) (Comercio: \(oferta.comercioNombre) - \(comercio?.rubro ?? "") \(comercio?.subRubro ?? ""))"
            }
        } else {
            ids = comercios.map(\.id)
            opciones = comercios.map { "\($0.nombreMostrado) - \($0.rubro) \($0.subRubro)" }
        }
        let indices = await BusquedaIAService.relacionados(consulta: texto, opciones: opciones)
        guard texto == consulta, modoActual == modo else { return }
        idsIA = Set(indices.map { ids[$0] })
    }

    /// Comercios filtrados y ordenados por distancia si hay ubicación.
    private var resultados: [ComercioConDistancia] {
        var lista = comercios.map { comercio in
            ComercioConDistancia(
                comercio: comercio,
                distancia: distanciaPara(comercio),
                estaAbierto: comercio.horarios.isEmpty ? true : comercio.horarios.contains { $0.dia == FechaHelper.nombreDiaSemana(Date()) && $0.estaAbierto() }
            )
        }
        if !consulta.isEmpty {
            if modo == .ofertas { return [] }
            // Comercios por nombre, rubro o por los productos de sus ofertas.
            let conProducto = Set(ofertas.filter { Busqueda.coincide("\($0.titulo) \($0.descripcion)", consulta) }.map(\.comercioId))
            lista = lista.filter {
                idsIA.contains($0.comercio.id) || Busqueda.coincide("\($0.comercio.nombreMostrado) \($0.comercio.rubro) \($0.comercio.subRubro)", consulta)
                    || conProducto.contains($0.comercio.id)
            }
        }
        if filtro == 1 {
            lista = lista.filter(\.estaAbierto)
        } else if filtro == 2 {
            lista = lista.filter { $0.comercio.rubro.lowercased().contains("farmacia") || $0.comercio.subRubro.lowercased().contains("farmacia") }
        }
        if porRelevancia { return lista }
        return lista.sorted { ($0.distancia ?? .greatestFiniteMagnitude) < ($1.distancia ?? .greatestFiniteMagnitude) }
    }

    private func distanciaPara(_ comercio: UserProfile) -> Double? {
        guard let ubicacion = locationManager.ubicacion,
              comercio.latitud != 0 || comercio.longitud != 0 else { return nil }
        return FechaHelper.distanciaKm(
            lat1: ubicacion.coordinate.latitude,
            lon1: ubicacion.coordinate.longitude,
            lat2: comercio.latitud,
            lon2: comercio.longitud
        )
    }

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                header
                Picker("Buscar", selection: $modo) {
                    Text("Ofertas").tag(ModoBusqueda.ofertas)
                    Text("Comercios").tag(ModoBusqueda.comercios)
                }
                .pickerStyle(.segmented)
                .padding(.horizontal, 16)
                .padding(.bottom, 8)
                if consulta.isEmpty || modo == .comercios {
                    filtroChips
                } else {
                    Picker("Ordenar", selection: $ordenOfertas) {
                        Text("Relevancia").tag(0)
                        Text("Distancia").tag(1)
                        Text("Menor precio").tag(2)
                    }
                    .pickerStyle(.segmented)
                    .padding(.horizontal, 16)
                    .padding(.bottom, 8)
                }
                if isLoading {
                    Spacer()
                    ProgressView("Cargando comercios...")
                    Spacer()
                } else if let mensajeError {
                    Spacer()
                    VStack(spacing: 12) {
                        Image(systemName: "wifi.exclamationmark")
                            .font(.system(size: 40))
                            .foregroundStyle(.appSecondary)
                        Text(mensajeError)
                            .font(.system(size: 14))
                            .foregroundStyle(.appSecondary)
                            .multilineTextAlignment(.center)
                        Button("Reintentar") { Task { await cargarComercios() } }
                            .buttonStyle(.borderedProminent)
                    }
                    .padding(32)
                    Spacer()
                } else if buscandoIA {
                    Spacer()
                    ProgressView("Buscando resultados relacionados...")
                    Spacer()
                } else if !consulta.isEmpty && resultados.isEmpty && ofertasCoincidentes.isEmpty {
                    Spacer()
                    VStack(spacing: 10) {
                        Image(systemName: "magnifyingglass")
                            .font(.system(size: 40))
                            .foregroundStyle(.appSecondary)
                        Text(modo == .ofertas ? "No se encontraron ofertas" : "No se encontraron comercios")
                            .font(.system(size: 16, weight: .medium))
                            .foregroundStyle(.appSecondary)
                    }
                    Spacer()
                } else {
                    List {
                        if consulta.isEmpty {
                            menuAcciones
                                .listRowSeparator(.hidden)
                                .listRowBackground(Color.clear)
                                .listRowInsets(EdgeInsets(top: 6, leading: 16, bottom: 6, trailing: 16))
                        }
                        if consulta.isEmpty && !ofertas.isEmpty {
                            Section {
                                ScrollView(.horizontal, showsIndicators: false) {
                                    HStack(spacing: 10) {
                                        ForEach(ofertas.shuffled().prefix(10)) { o in
                                            VStack(alignment: .leading, spacing: 4) {
                                                if !o.imagenUrl.isEmpty && !OfertaMediaView.esVideo(o.imagenUrl) {
                                                    OfertaMediaView(url: o.imagenUrl, height: 90).clipShape(.rect(cornerRadius: 8))
                                                } else {
                                                    ZStack {
                                                        RoundedRectangle(cornerRadius: 8).fill(Color(hex: "#eef2f7")).frame(height: 90)
                                                        Image(systemName: OfertaMediaView.esVideo(o.imagenUrl) ? "play.fill" : "tag").foregroundStyle(.brand)
                                                    }
                                                }
                                                Text(o.titulo).font(.system(size: 13, weight: .semibold)).lineLimit(2).foregroundStyle(.appText)
                                                Text("$ \(String(format: "%.0f", o.precio))").font(.system(size: 13, weight: .bold)).foregroundStyle(.accentGreen)
                                                Text(o.comercioNombre).font(.system(size: 11)).foregroundStyle(.appSecondary).lineLimit(1)
                                            }
                                            .frame(width: 130)
                                            .padding(8)
                                            .background(Color.white)
                                            .clipShape(.rect(cornerRadius: 12))
                                            .overlay { RoundedRectangle(cornerRadius: 12).stroke(Color.appBorder, lineWidth: 1) }
                                        }
                                    }
                                }
                                .listRowInsets(EdgeInsets(top: 6, leading: 16, bottom: 6, trailing: 16))
                                .listRowBackground(Color.clear)
                            } header: {
                                Text("Ofertas para vos").font(.system(size: 15, weight: .bold))
                            }
                        }
                        if !resultados.isEmpty {
                            Section {
                                ForEach(resultados) { item in
                                    NavigationLink {
                                        ComercioDetailView(comercio: item.comercio)
                                    } label: {
                                        ComercioRow(
                                            item: item,
                                            promedio: promedios[item.comercio.id],
                                            puedeValorar: appState.perfil?.esComercio == false,
                                            onValorar: { comercioAValorar = item.comercio }
                                        )
                                    }
                                    .listRowSeparator(.hidden)
                                    .listRowBackground(Color.clear)
                                    .listRowInsets(EdgeInsets(top: 6, leading: 16, bottom: 6, trailing: 16))
                                }
                            } header: {
                                if !consulta.isEmpty { Text("Comercios").font(.system(size: 15, weight: .bold)) }
                            }
                        }
                        if !ofertasCoincidentes.isEmpty {
                            Section {
                                ForEach(ofertasCoincidentes) { oferta in
                                    VStack(spacing: 8) {
                                        OfertaCard(oferta: oferta)
                                        if let url = enlaceWhatsApp(oferta) {
                                            Link(destination: url) {
                                                Label("WhatsApp del comercio", systemImage: "message.fill")
                                                    .font(.system(size: 14, weight: .semibold))
                                                    .frame(maxWidth: .infinity).padding(.vertical, 10)
                                                    .background(Color.whatsapp).foregroundStyle(.white).clipShape(.capsule)
                                            }
                                            .buttonStyle(.borderless)
                                        }
                                    }
                                        .listRowSeparator(.hidden)
                                        .listRowBackground(Color.clear)
                                        .listRowInsets(EdgeInsets(top: 6, leading: 16, bottom: 6, trailing: 16))
                                }
                            } header: {
                                Text("Ofertas").font(.system(size: 15, weight: .bold))
                            }
                        }
                    }
                    .listStyle(.plain)
                }
            }
            .background(Color.appBackground)
            .navigationTitle("Al Toke")
            .navigationBarTitleDisplayMode(.inline)
            .toolbarBackground(Color.brand, for: .navigationBar)
            .toolbarBackground(.visible, for: .navigationBar)
            .toolbarColorScheme(.dark, for: .navigationBar)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button { showVoz = true } label: { Label("Buscar con voz", systemImage: "mic.fill") }
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button { showMapa = true } label: { Label("Ver en mapa", systemImage: "map") }
                }
            }
            .sheet(isPresented: $showMapa) {
                ComerciosMapaView(comercios: resultados.map(\.comercio))
            }
            .sheet(isPresented: $showVoz) {
                VozBusquedaSheet { texto in
                    searchText = texto
                    Task {
                        try? await Task.sleep(for: .milliseconds(700))
                        await buscarConIA()
                    }
                }
            }
            .searchable(text: $searchText, prompt: modo == .ofertas ? "Buscar ofertas..." : "Buscar comercios o productos...")
            .onSubmit(of: .search) { Task { await buscarConIA() } }
            .onChange(of: searchText) { idsIA = [] }
            .onChange(of: modo) { idsIA = [] }
            .navigationDestination(isPresented: $verRifas) { VerRifasView() }
            .sheet(isPresented: $showCargarOferta) { NavigationStack { CargarOfertaDiaView() } }
            .sheet(isPresented: $showCargarRifa) { NavigationStack { CargarRifaView() } }
            .task { await cargarComercios() }
            .refreshable { await cargarComercios() }
            .sheet(
                isPresented: Binding(
                    get: { comercioAValorar != nil },
                    set: { if !$0 { comercioAValorar = nil } }
                )
            ) {
                if let comercio = comercioAValorar {
                    ValorarComercioSheet(
                        comercioId: comercio.id, comercioNombre: comercio.nombreMostrado,
                        clienteId: appState.perfil?.id ?? "",
                        clienteNombre: appState.perfil?.nombreMostrado ?? "Cliente"
                    ) { Task { promedios = await SupabaseService.fetchPromedios() } }
                }
            }
        }
    }

    private var menuAcciones: some View {
        VStack(spacing: 8) {
            HStack(spacing: 8) {
                accion("Ver Ofertas del Día", "calendar", Color(hex: "#16a34a"), verOfertasDelDia)
                accion("Cargar Oferta del Día", "tag", Color(hex: "#2563eb")) { showCargarOferta = true }
            }
            HStack(spacing: 8) {
                botonRifa("Ver Rifas") { verRifas = true }
                botonRifa("Cargar Rifa") { showCargarRifa = true }
            }
        }
    }

    /// Botón chico de rifas, más bajo que las acciones principales.
    private func botonRifa(_ titulo: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 6) {
                Image(systemName: "ticket").font(.system(size: 13))
                Text(titulo).font(.system(size: 12, weight: .semibold))
            }
            .frame(maxWidth: .infinity, minHeight: 38)
            .background(Color(hex: "#fff7ed"), in: .rect(cornerRadius: 12))
            .foregroundStyle(Color.brand)
        }
        .buttonStyle(.borderless)
        .accessibilityLabel(titulo)
    }

    private func accion(_ titulo: String, _ icono: String, _ color: Color, _ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            VStack(spacing: 6) {
                Image(systemName: icono).font(.system(size: 22)).foregroundStyle(color)
                Text(titulo).font(.system(size: 13, weight: .semibold)).foregroundStyle(.appText)
                    .multilineTextAlignment(.center).lineLimit(2)
            }
            .frame(maxWidth: .infinity, minHeight: 72)
            .padding(6)
            .background(Color.white)
            .clipShape(.rect(cornerRadius: 12))
            .overlay { RoundedRectangle(cornerRadius: 12).stroke(Color.appBorder, lineWidth: 1) }
        }
        .buttonStyle(.borderless)
    }

    private func enlaceWhatsApp(_ oferta: Oferta) -> URL? {
        guard let comercio = comercios.first(where: { $0.id == oferta.comercioId }) else { return nil }
        return WhatsApp.url(comercio.phone, mensaje: "Hola, vi la oferta \"\(oferta.titulo)\" en Al Toke")
    }

    private var header: some View {
        HStack {
            Image(systemName: "bolt.fill")
                .foregroundStyle(.brand)
            Text("Hola, \(appState.perfil?.name ?? "")")
                .font(.system(size: 17, weight: .semibold))
                .foregroundStyle(.appText)
            Spacer()
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 10)
    }

    private var filtroChips: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                chip("Todos", activo: filtro == 0) { filtro = 0 }
                chip("Abiertos ahora", activo: filtro == 1) { filtro = 1 }
                chip("Farmacias", activo: filtro == 2) { filtro = 2 }
                chip(porRelevancia ? "Orden: relevancia" : "Orden: distancia", activo: false) { porRelevancia.toggle() }
            }
            .padding(.horizontal, 16)
        }
        .padding(.bottom, 8)
    }

    private func chip(_ texto: String, activo: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(texto)
                .font(.system(size: 13, weight: .medium))
                .padding(.horizontal, 14)
                .padding(.vertical, 8)
                .background(activo ? Color.brand : Color.white)
                .foregroundStyle(activo ? .white : .appText)
                .clipShape(.capsule)
                .overlay {
                    Capsule().stroke(Color.appBorder, lineWidth: 1)
                }
        }
    }

    private func cargarComercios() async {
        isLoading = comercios.isEmpty
        mensajeError = nil
        do {
            comercios = try await SupabaseService.fetchComercios()
            ofertas = (try? await SupabaseService.fetchOfertasVigentes()) ?? []
            promedios = await SupabaseService.fetchPromedios()
        } catch {
            mensajeError = SupabaseService.mensajeAmigable(error)
        }
        isLoading = false
    }
}

struct ComercioConDistancia: Identifiable {
    let comercio: UserProfile
    let distancia: Double?
    let estaAbierto: Bool
    var id: String { comercio.id }
}

/// Fila de comercio en los resultados.
struct ComercioRow: View {
    let item: ComercioConDistancia
    var promedio: SupabaseService.PromedioValoracion? = nil
    var puedeValorar: Bool = false
    var onValorar: (() -> Void)? = nil
    @State private var expandido = false
    @State private var cargandoComentarios = false
    @State private var comentarios: [SupabaseService.Valoracion]? = nil

    var body: some View {
        HStack(spacing: 12) {
            avatar
            VStack(alignment: .leading, spacing: 4) {
                Text(item.comercio.nombreMostrado)
                    .font(.system(size: 16, weight: .semibold))
                    .foregroundStyle(.appText)
                if item.comercio.esFarmacia && item.comercio.estaDeTurno {
                    Text("De turno")
                        .font(.system(size: 11, weight: .bold))
                        .padding(.horizontal, 8).padding(.vertical, 3)
                        .background(Color.accentAmber.opacity(0.18))
                        .foregroundStyle(.accentAmber)
                        .clipShape(.capsule)
                }
                if !item.comercio.subRubro.isEmpty || !item.comercio.rubro.isEmpty {
                    Text([item.comercio.rubro, item.comercio.subRubro].filter { !$0.isEmpty }.joined(separator: " • "))
                        .font(.system(size: 13))
                        .foregroundStyle(.appSecondary)
                }
                HStack(spacing: 6) {
                    EstrellasView(valor: promedio?.promedio ?? 0, tamano: 13)
                    Text((promedio?.cantidad ?? 0) > 0
                         ? String(format: "%.1f (%d)", promedio?.promedio ?? 0, promedio?.cantidad ?? 0)
                         : "Sin valoraciones")
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundStyle(.appSecondary)
                }
                if puedeValorar {
                    Button { onValorar?() } label: {
                        Label("Valorar comercio", systemImage: "star.fill")
                            .font(.system(size: 12, weight: .bold))
                            .padding(.horizontal, 10).padding(.vertical, 6)
                            .background(Color.mint)
                            .foregroundStyle(.white)
                            .clipShape(.capsule)
                    }
                    .buttonStyle(.plain)
                }
                HStack(spacing: 8) {
                    estadoBadge
                    if let distancia = item.distancia {
                        Label(String(format: "%.1f km", distancia), systemImage: "location")
                            .font(.system(size: 12))
                            .foregroundStyle(.appSecondary)
                    }
                }
                Button { Task { await alternarComentarios() } } label: {
                    HStack(spacing: 6) {
                        Image(systemName: "text.bubble.fill")
                        Text("Comentarios de clientes\((promedio?.cantidad ?? 0) > 0 ? " (\(promedio?.cantidad ?? 0))" : "")")
                        Spacer()
                        Image(systemName: expandido ? "chevron.up" : "chevron.down")
                    }
                    .font(.system(size: 13, weight: .bold))
                    .padding(.horizontal, 12).padding(.vertical, 8)
                    .background(Color.mint.opacity(0.18))
                    .foregroundStyle(.brand)
                    .clipShape(.capsule)
                }
                .buttonStyle(.plain)
                if expandido { comentariosPanel }
            }
            Spacer()
        }
        .padding(12)
        .background(Color.white)
        .clipShape(.rect(cornerRadius: 14))
        .overlay {
            RoundedRectangle(cornerRadius: 14)
                .stroke(Color.appBorder, lineWidth: 1)
        }
    }

    @ViewBuilder private var comentariosPanel: some View {
        VStack(alignment: .leading, spacing: 8) {
            if cargandoComentarios {
                ProgressView()
            } else if (comentarios ?? []).isEmpty {
                Text("Todavía no hay comentarios de clientes.")
                    .font(.system(size: 13))
                    .foregroundStyle(.appSecondary)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(12)
                    .background(Color(hex: "#f9fafb"))
                    .clipShape(.rect(cornerRadius: 10))
            } else {
                ForEach(comentarios ?? []) { v in
                    VStack(alignment: .leading, spacing: 5) {
                        HStack {
                            Text(v.clienteNombre)
                                .font(.system(size: 14, weight: .bold))
                                .foregroundStyle(.appText)
                            Spacer()
                            EstrellasView(valor: Double(v.estrellas), tamano: 13)
                        }
                        if !v.comentario.isEmpty {
                            Text(v.comentario)
                                .font(.system(size: 13))
                                .foregroundStyle(.appSecondary)
                        }
                        DenunciarButton(valoracion: v)
                        Text(SupabaseService.fechaCorta(v.createdAt))
                            .font(.system(size: 11))
                            .foregroundStyle(.appSecondary)
                    }
                    .padding(12)
                    .background(Color(hex: "#f9fafb"))
                    .clipShape(.rect(cornerRadius: 10))
                }
            }
        }
    }

    private func alternarComentarios() async {
        expandido.toggle()
        guard expandido, comentarios == nil else { return }
        cargandoComentarios = true
        comentarios = (try? await SupabaseService.fetchValoraciones(comercioId: item.comercio.id)) ?? []
        cargandoComentarios = false
    }

    @ViewBuilder private var avatar: some View {
        if let url = URL(string: item.comercio.fotoPerfil) {
            AsyncImage(url: url) { phase in
                if let image = phase.image {
                    image.resizable().scaledToFill()
                } else {
                    placeholderAvatar
                }
            }
            .frame(width: 56, height: 56)
            .clipShape(.rect(cornerRadius: 12))
        } else {
            placeholderAvatar
        }
    }

    private var placeholderAvatar: some View {
        ZStack {
            RoundedRectangle(cornerRadius: 12)
                .fill(Color.mint.opacity(0.2))
                .frame(width: 56, height: 56)
            Image(systemName: "storefront")
                .font(.system(size: 24))
                .foregroundStyle(.brand)
        }
    }

    private var estadoBadge: some View {
        HStack(spacing: 4) {
            Circle()
                .fill(item.estaAbierto ? Color.accentGreen : Color.appSecondary)
                .frame(width: 7, height: 7)
            Text(item.estaAbierto ? "Abierto" : "Cerrado")
                .font(.system(size: 12, weight: .medium))
                .foregroundStyle(item.estaAbierto ? Color.accentGreen : .appSecondary)
        }
    }
}


/// Mapa con los comercios que tienen ubicación.
struct ComerciosMapaView: View {
    let comercios: [UserProfile]
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            Map {
                ForEach(comercios.filter { $0.latitud != 0 || $0.longitud != 0 }) { c in
                    Marker(c.nombreMostrado, coordinate: CLLocationCoordinate2D(latitude: c.latitud, longitude: c.longitud))
                        .tint(Color.brand)
                }
                UserAnnotation()
            }
            .navigationTitle("Comercios cerca")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cerrar") { dismiss() } } }
        }
    }
}
