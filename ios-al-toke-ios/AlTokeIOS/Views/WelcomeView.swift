import SwiftUI

/// Pantalla de bienvenida (igual a la de Expo): mapa de fondo, logo y tarjetas Cliente/Comercio.
struct WelcomeView: View {
    @Environment(AppState.self) private var appState
    @State private var showLogin = false
    @State private var showIdioma = false
    @AppStorage("idiomaInicio") private var idioma = "es"

    private struct Textos {
        var login, welcome, client, clientSub, business, businessSub: String
    }
    private var textos: Textos {
        switch idioma {
        case "en": return Textos(login: "Sign in", welcome: "What you're looking for is close to you!", client: "Client", clientSub: "Find shops and services", business: "Business", businessSub: "Add your store and sell")
        case "pt": return Textos(login: "Entrar", welcome: "O que você procura está perto de você!", client: "Cliente", clientSub: "Encontre lojas e serviços", business: "Comércio", businessSub: "Cadastre sua loja e venda")
        case "fr": return Textos(login: "Se connecter", welcome: "Ce que vous cherchez est près de chez vous!", client: "Client", clientSub: "Trouvez commerces et services", business: "Commerce", businessSub: "Ajoutez votre magasin et vendez")
        default: return Textos(login: "Iniciar sesión", welcome: "Lo que buscás, está cerca de vos", client: "Cliente", clientSub: "Buscá comercios y servicios", business: "Comercio", businessSub: "Sumá tu local y vendé")
        }
    }
    private var bandera: String {
        switch idioma { case "en": return "🇬🇧"; case "pt": return "🇧🇷"; case "fr": return "🇫🇷"; default: return "🇦🇷" }
    }
    private var pines: [(simbolo: String, x: CGFloat, y: CGFloat)] {
        [("fork.knife", 0.08, 0.14), ("bag.fill", 0.62, 0.12), ("cup.and.saucer.fill", 0.84, 0.24),
         ("🍕", 0.06, 0.34), ("cross.case.fill", 0.40, 0.06), ("pawprint.fill", 0.88, 0.44),
         ("🥪", 0.04, 0.48), ("shippingbox.fill", 0.80, 0.56), ("wrench.fill", 0.12, 0.64)]
    }


    var body: some View {
        NavigationStack {
            ZStack {
                Color.white.ignoresSafeArea()
                Image("mapa_fondo")
                    .resizable()
                    .scaledToFill()
                    .ignoresSafeArea()
                    .allowsHitTesting(false)
                LinearGradient(
                    stops: [
                        .init(color: .white.opacity(0), location: 0),
                        .init(color: .white.opacity(0.85), location: 0.35),
                        .init(color: .white, location: 0.7),
                    ],
                    startPoint: .top, endPoint: .bottom
                )
                .frame(maxHeight: .infinity, alignment: .bottom)
                .mask(alignment: .bottom) { Rectangle().frame(height: 460) }
                .ignoresSafeArea()
                .allowsHitTesting(false)

                GeometryReader { geo in
                    ForEach(Array(pines.enumerated()), id: \.offset) { _, p in
                        ZStack {
                            Circle().fill(Color(hex: "#8fb4ea")).opacity(0.75)
                                .frame(width: 36, height: 36)
                                .overlay { Circle().stroke(Color.white.opacity(0.8), lineWidth: 2) }
                            if p.simbolo.unicodeScalars.first?.isASCII == false {
                                Text(p.simbolo).font(.system(size: 16))
                            } else {
                                Image(systemName: p.simbolo).font(.system(size: 15)).foregroundStyle(.white)
                            }
                        }
                        .position(x: geo.size.width * p.x, y: geo.size.height * p.y)
                    }
                }
                .allowsHitTesting(false)

                VStack(spacing: 0) {
                    HStack {
                        Button { showIdioma = true } label: {
                            HStack(spacing: 6) {
                                Image(systemName: "globe").font(.system(size: 17)).foregroundStyle(.brand)
                                Text(bandera).font(.system(size: 17))
                            }
                            .padding(.horizontal, 12).padding(.vertical, 10)
                            .background(Color.white.opacity(0.95))
                            .clipShape(.rect(cornerRadius: 14))
                            .overlay { RoundedRectangle(cornerRadius: 14).stroke(Color.brand, lineWidth: 1.5) }
                        }
                        Spacer()
                        Button { showLogin = true } label: {
                            Label(textos.login, systemImage: "arrow.right.to.line")
                                .font(.system(size: 15, weight: .semibold))
                                .foregroundStyle(.white)
                                .padding(.horizontal, 18)
                                .padding(.vertical, 12)
                                .background(Color.brand)
                                .clipShape(.rect(cornerRadius: 16))
                                .shadow(color: .black.opacity(0.2), radius: 6, y: 3)
                        }
                    }
                    .padding(.horizontal, 16)
                    .padding(.top, 8)

                    Spacer()

                    VStack(spacing: 8) {
                        Image("logo_altoke")
                            .resizable().scaledToFit()
                            .frame(width: 190, height: 82)
                        Text(textos.welcome)
                            .font(.system(size: 26, weight: .heavy))
                            .foregroundStyle(.brand)
                            .multilineTextAlignment(.center)
                            .frame(maxWidth: 300)
                    }

                    HStack(spacing: 14) {
                        NavigationLink { RegistroClienteView() } label: {
                            tarjeta(icono: "person.fill", titulo: textos.client, sub: textos.clientSub)
                                .background(LinearGradient(colors: [Color(hex: "#7fd6c2"), Color(hex: "#3fb8b0")],
                                                           startPoint: .topLeading, endPoint: .bottomTrailing))
                                .clipShape(.rect(cornerRadius: 24))
                                .shadow(color: .black.opacity(0.2), radius: 10, y: 6)
                        }
                        NavigationLink { RegistroComercioView() } label: {
                            tarjeta(icono: "storefront.fill", titulo: textos.business, sub: textos.businessSub)
                                .background(Color.brand)
                                .clipShape(.rect(cornerRadius: 24))
                                .shadow(color: .black.opacity(0.2), radius: 10, y: 6)
                        }
                    }
                    .frame(maxWidth: 340)
                    .padding(.horizontal, 20)
                    .padding(.top, 30)

                    Spacer()

                    HStack(spacing: 14) {
                        Link(destination: URL(string: "https://wa.me/5493756441056")!) {
                            Image(systemName: "message.fill").font(.system(size: 20)).foregroundStyle(Color(hex: "#25D366"))
                                .frame(width: 48, height: 48).background(Color.white)
                                .clipShape(.rect(cornerRadius: 14))
                                .overlay { RoundedRectangle(cornerRadius: 14).stroke(Color.appBorder, lineWidth: 1) }
                        }
                        Rectangle().fill(Color.appBorder).frame(width: 1, height: 28)
                        Link(destination: URL(string: "mailto:info@al-toke.com")!) {
                            Image(systemName: "envelope.fill").font(.system(size: 20)).foregroundStyle(Color(hex: "#EA4335"))
                                .frame(width: 48, height: 48).background(Color.white)
                                .clipShape(.rect(cornerRadius: 14))
                                .overlay { RoundedRectangle(cornerRadius: 14).stroke(Color.appBorder, lineWidth: 1) }
                        }
                    }
                    .padding(.bottom, 10)

                    AppFooter()
                }
            }
            .navigationBarHidden(true)
            .sheet(isPresented: $showIdioma) {
                NavigationStack {
                    List {
                        ForEach([("es", "🇦🇷", "Español"), ("en", "🇬🇧", "English"), ("pt", "🇧🇷", "Português"), ("fr", "🇫🇷", "Français")], id: \.0) { codigo, flag, nombre in
                            Button {
                                idioma = codigo
                                showIdioma = false
                            } label: {
                                HStack {
                                    Text(flag).font(.system(size: 20))
                                    Text(nombre).foregroundStyle(.appText)
                                    Spacer()
                                    if idioma == codigo { Image(systemName: "checkmark").foregroundStyle(.brand) }
                                }
                            }
                        }
                    }
                    .navigationTitle("Seleccionar idioma")
                    .navigationBarTitleDisplayMode(.inline)
                    .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cerrar") { showIdioma = false } } }
                }
                .presentationDetents([.medium])
            }
            .sheet(isPresented: $showLogin) {
                LoginSheet()
                    .presentationDetents([.medium, .large])
                    .presentationDragIndicator(.visible)
            }
        }
        .tint(.brand)
    }

    private func tarjeta(icono: String, titulo: String, sub: String) -> some View {
        VStack(spacing: 8) {
            Image(systemName: icono)
                .font(.system(size: 24))
                .foregroundStyle(.white)
                .frame(width: 48, height: 48)
                .background(.white.opacity(0.2), in: .circle)
            Text(titulo)
                .font(.system(size: 19, weight: .bold))
            Text(sub)
                .font(.system(size: 12))
                .opacity(0.95)
                .multilineTextAlignment(.center)
        }
        .foregroundStyle(.white)
        .padding(.horizontal, 10)
        .frame(maxWidth: .infinity)
        .frame(height: 165)
    }
}

/// Modal de inicio de sesión con email y contraseña.
struct LoginSheet: View {
    @Environment(AppState.self) private var appState
    @Environment(\.dismiss) private var dismiss

    @State private var email = ""
    @State private var password = ""
    @State private var isLoading = false
    @State private var mensajeError: String?
    @State private var ofrecerBiometria = false
    @State private var confirmando = false
    @State private var recuperando = false

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    if BiometriaService.activada {
                        Button { Task { await entrarConBiometria() } } label: {
                            Label("\(Idioma.t("Entrar con", "Sign in with", "Entrar com", "Se connecter avec")) \(BiometriaService.nombre)", systemImage: "faceid")
                                .font(.system(size: 16, weight: .semibold))
                                .frame(maxWidth: .infinity).frame(height: 50)
                                .background(Color.brand.opacity(0.1), in: .rect(cornerRadius: 12))
                                .foregroundStyle(.brand)
                        }
                    }
                    FieldLabel(text: Idioma.t("Email", "Email", "E-mail", "E-mail"))
                    TextField("tu@email.com", text: $email)
                        .textContentType(.emailAddress)
                        .keyboardType(.emailAddress)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .styledField()

                    FieldLabel(text: Idioma.t("Contraseña", "Password", "Senha", "Mot de passe"))
                    SecurePasswordField(placeholder: "••••••••", text: $password)

                    if let mensajeError {
                        Text(mensajeError)
                            .font(.system(size: 13))
                            .foregroundStyle(.red)
                    }

                    BrandButton(title: Idioma.t("Iniciar sesión", "Sign in", "Entrar", "Se connecter"), isLoading: isLoading) {
                        Task { await iniciarSesion() }
                    }

                    Button(Idioma.t("¿Olvidaste tu contraseña?", "Forgot your password?", "Esqueceu a senha?", "Mot de passe oublié ?")) {
                        recuperando = true
                    }
                    .font(.system(size: 14))
                    .foregroundStyle(.brand)
                    .frame(maxWidth: .infinity)
                }
                .padding(20)
            }
            .background(Color.white)
            .sheet(isPresented: $recuperando) {
                RecuperarContrasenaView(email: email)
            }
            .sheet(isPresented: $confirmando) {
                ConfirmarCorreoView(email: email, reenviarAlAbrir: true) { dismiss() }
            }
            .navigationTitle(Idioma.t("Iniciar sesión", "Sign in", "Entrar", "Se connecter"))
            .navigationBarTitleDisplayMode(.inline)
            .alert("¿Activar \(BiometriaService.nombre)?", isPresented: $ofrecerBiometria) {
                Button("Activar") { BiometriaService.activar(email: email, password: password); dismiss() }
                Button("Ahora no", role: .cancel) { dismiss() }
            } message: {
                Text("La próxima vez podés entrar con \(BiometriaService.nombre) sin escribir tu contraseña.")
            }
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button(Idioma.t("Cerrar", "Close", "Fechar", "Fermer")) { dismiss() }
                }
            }
        }
    }

    private func iniciarSesion() async {
        guard !email.isEmpty, !password.isEmpty else {
            mensajeError = "Completá email y contraseña."
            return
        }
        isLoading = true
        mensajeError = nil
        do {
            try await appState.iniciarSesion(email: email, password: password)
            if BiometriaService.disponible && !BiometriaService.activada {
                ofrecerBiometria = true
            } else {
                if BiometriaService.activada { BiometriaService.activar(email: email, password: password) }
                dismiss()
            }
        } catch {
            if (error as? SupabaseService.ServiceError)?.codigo == "email_not_confirmed" {
                confirmando = true
            } else {
                mensajeError = SupabaseService.mensajeAmigable(error)
            }
        }
        isLoading = false
    }

    private func entrarConBiometria() async {
        guard let c = BiometriaService.credenciales(), await BiometriaService.autenticar() else { return }
        isLoading = true
        mensajeError = nil
        do {
            try await appState.iniciarSesion(email: c.email, password: c.password)
            dismiss()
        } catch {
            BiometriaService.desactivar()
            mensajeError = "Tu contraseña cambió. Iniciá sesión con tu email y contraseña."
        }
        isLoading = false
    }
}
