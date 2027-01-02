# Paridad Expo (Android) e iOS

Regla permanente: toda modificación se replica en las dos apps sin preguntar.
Las dos tienen que quedar iguales en pantallas, textos y comportamiento.

- Expo: `expo/`
- iOS (SwiftUI): `ios-al-toke-ios/AlTokeIOS/`
- Búsqueda: la lógica de `expo/lib/busqueda.ts` y la de iOS (`Busqueda` en
  `Models/Rifa.swift`) son espejo: sinónimos por rubro/producto y tolerancia a
  errores ortográficos. El prompt de IA también es el mismo en las dos apps.
- Comentarios de clientes: botón desplegable en la tarjeta del comercio, en
  las dos apps. No se muestran en la pantalla de ofertas del comercio.
