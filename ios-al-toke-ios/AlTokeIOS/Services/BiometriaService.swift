import Foundation
import LocalAuthentication
import Security

/// Ingreso con Face ID / Touch ID, igual que la huella en Android:
/// guarda email y contraseña en el Keychain solo si la persona lo activa.
enum BiometriaService {
    private static let service = "app.altoke.biometria"
    private static let flagKey = "biometriaActivada"

    static var disponible: Bool {
        var error: NSError?
        return LAContext().canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &error)
    }

    static var activada: Bool {
        UserDefaults.standard.bool(forKey: flagKey) && credenciales() != nil
    }

    static var nombre: String {
        let c = LAContext()
        _ = c.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: nil)
        return c.biometryType == .touchID ? "Touch ID" : "Face ID"
    }

    static func activar(email: String, password: String) {
        guard let data = try? JSONSerialization.data(withJSONObject: ["e": email, "p": password]) else { return }
        let q: [String: Any] = [kSecClass as String: kSecClassGenericPassword,
                                kSecAttrService as String: service,
                                kSecAttrAccount as String: "credenciales"]
        SecItemDelete(q as CFDictionary)
        var add = q
        add[kSecValueData as String] = data
        add[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        SecItemAdd(add as CFDictionary, nil)
        UserDefaults.standard.set(true, forKey: flagKey)
    }

    static func desactivar() {
        let q: [String: Any] = [kSecClass as String: kSecClassGenericPassword,
                                kSecAttrService as String: service,
                                kSecAttrAccount as String: "credenciales"]
        SecItemDelete(q as CFDictionary)
        UserDefaults.standard.set(false, forKey: flagKey)
    }

    static func autenticar() async -> Bool {
        let c = LAContext()
        c.localizedCancelTitle = "Cancelar"
        return (try? await c.evaluatePolicy(.deviceOwnerAuthenticationWithBiometrics,
                                            localizedReason: "Ingresá a Al Toke")) ?? false
    }

    static func credenciales() -> (email: String, password: String)? {
        let q: [String: Any] = [kSecClass as String: kSecClassGenericPassword,
                                kSecAttrService as String: service,
                                kSecAttrAccount as String: "credenciales",
                                kSecReturnData as String: true,
                                kSecMatchLimit as String: kSecMatchLimitOne]
        var r: AnyObject?
        guard SecItemCopyMatching(q as CFDictionary, &r) == errSecSuccess,
              let data = r as? Data,
              let d = try? JSONSerialization.jsonObject(with: data) as? [String: String],
              let e = d["e"], let p = d["p"] else { return nil }
        return (e, p)
    }
}
