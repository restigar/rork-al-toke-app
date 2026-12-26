import SwiftUI

/// Talonario tradicional: 10 columnas, de a 100 números por hoja.
struct GrillaNumerosView: View {
    let titulo: String
    var premio = ""
    let cantidad: Int
    @Binding var vendidos: [Int]
    var editable = false
    @Environment(\.dismiss) private var dismiss
    @State private var hoja = 0

    private var hojas: Int { max(1, (cantidad + 99) / 100) }
    private var numeros: Range<Int> {
        let inicio = min(hoja, hojas - 1) * 100
        return inicio..<max(inicio, min(cantidad, inicio + 100))
    }

    private func etiqueta(_ n: Int) -> String {
        String(format: "%0*d", max(2, String(max(0, cantidad - 1)).count), n)
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 12) {
                    Text("¡RIFA!").font(.system(size: 46, weight: .black)).kerning(2).foregroundStyle(.brand)
                    Text(titulo).font(.system(size: 16, weight: .bold)).foregroundStyle(.brand)
                        .multilineTextAlignment(.center)
                        .padding(.horizontal, 16).padding(.vertical, 6)
                        .background(Color.mint, in: .capsule)
                    if !premio.isEmpty {
                        Text("Premio: \(premio)").font(.system(size: 14, weight: .semibold))
                            .foregroundStyle(.brand).multilineTextAlignment(.center)
                    }
                    HStack(spacing: 16) {
                        Label("Libres (\(cantidad - vendidos.count))", systemImage: "square")
                        Label("Vendidos (\(vendidos.count))", systemImage: "square.fill")
                    }
                    .font(.system(size: 13)).foregroundStyle(.brand)
                    if editable {
                        Text("Tocá un número para marcarlo como vendido o volver a liberarlo.")
                            .font(.system(size: 13)).foregroundStyle(.appSecondary).multilineTextAlignment(.center)
                    }
                    if hojas > 1 {
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 8) {
                                ForEach(0..<hojas, id: \.self) { i in
                                    Button("\(etiqueta(i * 100))–\(etiqueta(min(cantidad, (i + 1) * 100) - 1))") { hoja = i }
                                        .font(.system(size: 13, weight: .semibold))
                                        .padding(.horizontal, 12).padding(.vertical, 8)
                                        .background(i == hoja ? Color.brand : Color(hex: "#f3f4f6"), in: .capsule)
                                        .foregroundStyle(i == hoja ? Color.mint : Color.brand)
                                }
                            }
                        }
                    }
                    LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 0), count: 10), spacing: 0) {
                        ForEach(numeros, id: \.self) { celda($0) }
                    }
                }
                .padding(14)
            }
            .background(Color.white)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) { Button("Listo") { dismiss() } }
            }
        }
    }

    private func celda(_ n: Int) -> some View {
        let vendido = vendidos.contains(n)
        return Button {
            if vendido { vendidos.removeAll { $0 == n } } else { vendidos = (vendidos + [n]).sorted() }
        } label: {
            Text(etiqueta(n))
                .font(.system(size: cantidad > 100 ? 11 : 14, weight: .semibold))
                .strikethrough(vendido)
                .foregroundStyle(vendido ? Color.mint : Color.brand)
                .frame(maxWidth: .infinity)
                .aspectRatio(1, contentMode: .fit)
                .background(vendido ? Color.brand : Color.white)
                .border(Color.brand, width: 0.5)
        }
        .buttonStyle(.plain)
        .disabled(!editable)
        .accessibilityLabel("Número \(etiqueta(n)), \(vendido ? "vendido" : "libre")")
    }
}
