import Foundation

/// Textos de la pantalla de inicio en los mismos 4 idiomas que Android.
enum Idioma {
    static var actual: String { UserDefaults.standard.string(forKey: "idiomaInicio") ?? "es" }

    static func t(_ es: String, _ en: String, _ pt: String, _ fr: String) -> String {
        switch actual {
        case "en": en
        case "pt": pt
        case "fr": fr
        default: es
        }
    }
}
