import SwiftUI

// MARK: - Paleta de colores (idéntica a la app Expo)

extension Color {
    /// Navy principal de marca (#1a2332)
    static let brand = Color(hex: "#1a2332")
    /// Menta de marca (#9dd9c1)
    static let mint = Color(hex: "#9dd9c1")
    /// Fondo general (#f9fafb)
    static let appBackground = Color(hex: "#f9fafb")
    /// Borde suave (#e5e7eb)
    static let appBorder = Color(hex: "#e5e7eb")
    /// Texto secundario (#6b7280)
    static let appSecondary = Color(hex: "#6b7280")
    /// Texto oscuro (#374151)
    static let appText = Color(hex: "#374151")
    /// WhatsApp (#25D366)
    static let whatsapp = Color(hex: "#25D366")
    /// Mail (#EA4335)
    static let mailRed = Color(hex: "#EA4335")
    /// Verde acento (#16a34a)
    static let accentGreen = Color(hex: "#16a34a")
    /// Ámbar acento (#f59e0b)
    static let accentAmber = Color(hex: "#f59e0b")
    /// Azul acento (#2563eb)
    static let accentBlue = Color(hex: "#2563eb")

    init(hex: String) {
        var value: UInt64 = 0
        var cleanHex = hex.trimmingCharacters(in: .alphanumerics.inverted)
        if cleanHex.hasPrefix("#") { cleanHex.removeFirst() }
        Scanner(string: cleanHex).scanHexInt64(&value)
        let red = Double((value >> 16) & 0xFF) / 255.0
        let green = Double((value >> 8) & 0xFF) / 255.0
        let blue = Double(value & 0xFF) / 255.0
        self.init(red: red, green: green, blue: blue)
    }
}

/// Permite usar los colores con sintaxis de punto en contextos ShapeStyle
/// (por ejemplo `.foregroundStyle(.appText)`).
extension ShapeStyle where Self == Color {
    static var brand: Color { Color(hex: "#1a2332") }
    static var mint: Color { Color(hex: "#9dd9c1") }
    static var appBackground: Color { Color(hex: "#f9fafb") }
    static var appBorder: Color { Color(hex: "#e5e7eb") }
    static var appSecondary: Color { Color(hex: "#6b7280") }
    static var appText: Color { Color(hex: "#374151") }
    static var whatsapp: Color { Color(hex: "#25D366") }
    static var mailRed: Color { Color(hex: "#EA4335") }
    static var accentGreen: Color { Color(hex: "#16a34a") }
    static var accentAmber: Color { Color(hex: "#f59e0b") }
    static var accentBlue: Color { Color(hex: "#2563eb") }
}

// MARK: - Componentes reutilizables

struct BrandButton: View {
    let title: String
    var backgroundColor: Color = .brand
    var textColor: Color = .white
    var isLoading: Bool = false
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 8) {
                if isLoading {
                    ProgressView()
                        .tint(textColor)
                }
                Text(title)
                    .font(.system(size: 17, weight: .semibold))
            }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 15)
            .background(backgroundColor)
            .foregroundStyle(textColor)
            .clipShape(.rect(cornerRadius: 12))
        }
        .disabled(isLoading)
    }
}

struct StyledTextFieldStyle: ViewModifier {
    func body(content: Content) -> some View {
        content
            .padding(13)
            .background(Color(hex: "#f9fafb"))
            .clipShape(.rect(cornerRadius: 12))
            .overlay {
                RoundedRectangle(cornerRadius: 12)
                    .stroke(Color(hex: "#d1d5db"), lineWidth: 1)
            }
    }
}

extension View {
    func styledField() -> some View {
        modifier(StyledTextFieldStyle())
    }
}

struct SecurePasswordField: View {
    let placeholder: String
    @Binding var text: String
    @State private var isVisible = false

    var body: some View {
        HStack(spacing: 0) {
            Group {
                if isVisible {
                    TextField(placeholder, text: $text)
                        .textInputAutocapitalization(.never)
                } else {
                    SecureField(placeholder, text: $text)
                        .textInputAutocapitalization(.never)
                }
            }
            .padding(13)

            Button {
                isVisible.toggle()
            } label: {
                Image(systemName: isVisible ? "eye.slash" : "eye")
                    .foregroundStyle(.appSecondary)
                    .frame(width: 44, height: 44)
            }
        }
        .background(Color(hex: "#f9fafb"))
        .clipShape(.rect(cornerRadius: 12))
        .overlay {
            RoundedRectangle(cornerRadius: 12)
                .stroke(Color(hex: "#d1d5db"), lineWidth: 1)
        }
    }
}

struct FieldLabel: View {
    let text: String

    var body: some View {
        Text(text)
            .font(.system(size: 15, weight: .semibold))
            .foregroundStyle(.appText)
            .frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// Casilla de aceptación de términos con enlaces (igual que en Expo).
struct TermsCheckbox: View {
    @Binding var isAccepted: Bool
    var showValidation: Bool = false

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Toggle(isOn: $isAccepted) {
                HStack(spacing: 4) {
                    Text("He leído y acepto los")
                        .foregroundStyle(.appText)
                    NavigationLink {
                        TerminosView()
                    } label: {
                        Text(Idioma.t("Términos y Condiciones", "Terms and Conditions", "Termos e Condições", "Conditions générales"))
                            .foregroundStyle(.brand)
                            .underline()
                    }
                    Text("y la")
                        .foregroundStyle(.appText)
                    NavigationLink {
                        PoliticaView()
                    } label: {
                        Text(Idioma.t("Política de Privacidad", "Privacy Policy", "Política de Privacidade", "Politique de confidentialité"))
                            .foregroundStyle(.brand)
                            .underline()
                    }
                }
                .font(.system(size: 13))
            }
            .toggleStyle(SwitchToggleStyle(tint: .mint))

            if showValidation && !isAccepted {
                Text("Debes aceptar los términos para registrarte")
                    .font(.system(size: 12))
                    .foregroundStyle(.red)
            }
        }
    }
}

/// Pie de página fijo con enlaces legales y contacto (igual que en Expo).
struct AppFooter: View {
    var body: some View {
        VStack(spacing: 8) {
            Divider()
                .overlay(Color.appBorder)
            HStack(spacing: 20) {
                NavigationLink {
                    TerminosView()
                } label: {
                    Text("Términos y Condiciones")
                        .font(.system(size: 12))
                        .foregroundStyle(.appSecondary)
                        .underline()
                }
                NavigationLink {
                    PoliticaView()
                } label: {
                    Text("Política de Privacidad")
                        .font(.system(size: 12))
                        .foregroundStyle(.appSecondary)
                        .underline()
                }
            }
            HStack(spacing: 24) {
                Link(destination: URL(string: "https://wa.me/5493756441056")!) {
                    Label("WhatsApp", systemImage: "message.fill")
                        .font(.system(size: 13, weight: .medium))
                        .foregroundStyle(.whatsapp)
                }
                Link(destination: URL(string: "mailto:info@al-toke.com")!) {
                    Label("info@al-toke.com", systemImage: "envelope.fill")
                        .font(.system(size: 13, weight: .medium))
                        .foregroundStyle(.mailRed)
                }
            }
            Text("Al Toke · v1.0")
                .font(.system(size: 11))
                .foregroundStyle(Color(hex: "#9ca3af"))
        }
        .padding(.vertical, 14)
        .padding(.horizontal, 16)
        .frame(maxWidth: .infinity)
        .background(Color.white)
    }
}

struct LegalDocumentScreen: View {
    let title: String
    let bloques: [(tipo: String, texto: String)]

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                Text("Última actualización: \(TextosLegales.fecha)")
                    .font(.system(size: 13))
                    .foregroundStyle(.appSecondary)
                ForEach(bloques.indices, id: \.self) { i in
                    Text(bloques[i].texto)
                        .font(fuente(bloques[i].tipo))
                        .foregroundStyle(.appText)
                        .padding(.top, bloques[i].tipo == "sectionTitle" ? 10 : 0)
                        .padding(.leading, bloques[i].tipo == "bulletPoint" ? 8 : 0)
                        .frame(maxWidth: .infinity, alignment: .leading)
                }
            }
            .padding(16)
        }
        .background(Color.white)
        .navigationTitle(title)
        .navigationBarTitleDisplayMode(.inline)
    }

    private func fuente(_ tipo: String) -> Font {
        switch tipo {
        case "sectionTitle": .system(size: 17, weight: .bold)
        case "subsectionTitle": .system(size: 15, weight: .semibold)
        default: .system(size: 14)
        }
    }
}

struct TerminosView: View {
    var body: some View {
        LegalDocumentScreen(title: "Términos y Condiciones", bloques: TextosLegales.terminos)
    }
}

struct PoliticaView: View {
    var body: some View {
        LegalDocumentScreen(title: "Política de Privacidad", bloques: TextosLegales.politica)
            .safeAreaInset(edge: .bottom) {
                Button("Retirar permiso de inteligencia artificial") { ConsentimientoIA.retirar() }
                    .font(.footnote)
                    .padding(8)
                    .frame(maxWidth: .infinity)
                    .background(.bar)
            }
    }
}
