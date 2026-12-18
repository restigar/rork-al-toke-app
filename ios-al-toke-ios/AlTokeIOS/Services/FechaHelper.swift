import Foundation

// MARK: - Utilidades de fecha y distancia

enum FechaHelper {
    /// Combina una fecha con una hora "HH:mm".
    static func fecha(_ dia: Date, hora: String, finDelDia: Bool = false) -> Date {
        let calendar = Calendar.current
        var componentes = calendar.dateComponents([.year, .month, .day], from: dia)
        if let partes = hora.split(separator: ":").compactMap({ Int($0) }) as [Int]?, partes.count == 2 {
            componentes.hour = partes[0]
            componentes.minute = partes[1]
            componentes.second = finDelDia ? 59 : 0
        } else {
            componentes.hour = finDelDia ? 23 : 0
            componentes.minute = finDelDia ? 59 : 0
            componentes.second = finDelDia ? 59 : 0
        }
        return calendar.date(from: componentes) ?? dia
    }

    /// Misma lógica que cargar-oferta.tsx: la oferta inicia en el horario de apertura
    /// del comercio ese día y finaliza en el horario de cierre de ese día.
    static func horarioApertura(horarios: [DiaHorario], fecha: Date) -> String {
        guard !horarios.isEmpty else { return "00:00" }
        let nombreDia = nombreDiaSemana(fecha)
        guard let horario = horarios.first(where: { $0.dia == nombreDia }), horario.abierto else {
            return "00:00"
        }
        return horario.mananaInicio
    }

    static func horarioCierre(horarios: [DiaHorario], fecha: Date) -> String {
        guard !horarios.isEmpty else { return "23:59" }
        let nombreDia = nombreDiaSemana(fecha)
        guard let horario = horarios.first(where: { $0.dia == nombreDia }), horario.abierto else {
            return "23:59"
        }
        return horario.horarioCorrido ? horario.mananaFin : (horario.tardeFin.isEmpty ? horario.mananaFin : horario.tardeFin)
    }

    static func nombreDiaSemana(_ date: Date) -> String {
        let index = Calendar.current.component(.weekday, from: date)
        // weekday: 1 = domingo ... 7 = sábado
        let dias = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"]
        return dias[index - 1]
    }

    static func formatear(_ date: Date) -> String {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "es_AR")
        formatter.dateFormat = "dd/MM/yyyy"
        return formatter.string(from: date)
    }

    static func formatearCompleto(_ date: Date) -> String {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "es_AR")
        formatter.dateFormat = "dd/MM/yyyy HH:mm"
        return formatter.string(from: date)
    }

    /// Distancia Haversine en kilómetros (misma fórmula que Expo).
    static func distanciaKm(lat1: Double, lon1: Double, lat2: Double, lon2: Double) -> Double {
        let radio = 6371.0
        let dLat = (lat2 - lat1) * Double.pi / 180
        let dLon = (lon2 - lon1) * Double.pi / 180
        let a = sin(dLat / 2) * sin(dLat / 2)
            + cos(lat1 * Double.pi / 180) * cos(lat2 * Double.pi / 180)
            * sin(dLon / 2) * sin(dLon / 2)
        return radio * 2 * atan2(sqrt(a), sqrt(1 - a))
    }
}
