# Publicar Al Toke

## A. Preparación (una sola vez, para las dos tiendas)
1. Supabase > Authentication > Emails > "Reset Password": asunto `{{ .Token }} es tu código para recuperar tu contraseña` y pegar el contenido de `supabase/email-recuperar.html`. Sin esto la recuperación no manda código.
2. Publicar en al-toke.com tres páginas con los textos de `docs/legales/`: `/politica-privacidad`, `/terminos-condiciones` y `/eliminar-cuenta`.
3. Crear dos cuentas de prueba (un cliente y un comercio con ofertas cargadas) para los revisores.
4. Probar en un celular real: registro con código, recuperar contraseña, ofertas, búsqueda por voz, foto, valoración y eliminar cuenta.

## B. Google Play
1. Crear la cuenta en https://play.google.com/console (USD 25, pago único) y verificar identidad (DNI; para empresa, número D-U-N-S).
2. "Crear app": nombre Al Toke, idioma Español (Latinoamérica), Aplicación, Gratis.
3. En Rork, pedir: "conectá Google Play y subí a prueba interna". Paquete: `app.rork.al_toke_app`.
4. "Contenido de la app":
   - Política de privacidad: https://al-toke.com/politica-privacidad
   - Acceso a la app: cargar las cuentas de prueba.
   - Anuncios: No.
   - Clasificación de contenido: completar el cuestionario; hay contenido de usuarios (fotos y comentarios) con opción de denunciar.
   - Público objetivo: 18 años o más.
   - Seguridad de los datos: nombre, email, teléfono, dirección, ubicación, fotos/videos, audio (voz) y contenido del usuario. Cifrados en tránsito, con borrado de cuenta (URL /eliminar-cuenta). Audio, texto y fotos se procesan con proveedores de IA.
5. Ficha: descripción corta (80), completa (4000), ícono 512x512, gráfico 1024x500 y al menos 2 capturas (pedirlas en Rork).
6. Cuenta personal nueva: prueba cerrada con al menos 12 personas inscriptas durante 14 días seguidos. Después "Solicitar acceso a producción".
7. Producción > Crear versión > elegir países (Argentina) > Enviar a revisión.

## C. App Store (iPhone, app "Al Toke iOS")
1. Inscribirse en https://developer.apple.com/programs/enroll (USD 99 por año), con verificación en dos pasos. Empresa: requiere D-U-N-S.
2. Aceptar los contratos en https://appstoreconnect.apple.com
3. En Rork, pedir: "subí Al Toke iOS a TestFlight" e iniciar sesión con Apple cuando aparezca la tarjeta.
4. Instalar TestFlight en el iPhone y probar el paso A4.
5. En App Store Connect completar: subtítulo, descripción, palabras clave, categoría (Compras), URL de soporte (https://al-toke.com), URL de privacidad, precio Gratis y clasificación por edad.
6. "Privacidad de la app": los mismos datos del paso B4, vinculados al usuario y sin seguimiento publicitario.
7. Capturas de iPhone (pedirlas en Rork; y de iPad si la app lo admite).
8. "Información para revisión": cuentas de prueba, teléfono de contacto y nota: "La eliminación de cuenta está en el perfil. Los comentarios se pueden denunciar. Las rifas están deshabilitadas".
9. Enviar a revisión. Suele tardar de 1 a 3 días. Si la rechazan, pegá el mensaje en Rork.

## D. Actualizaciones
Pedir en Rork "publicá una actualización". Cada versión vuelve a revisión.
Para obligar a actualizar: tabla `app_config`, clave `version`, valor
`{"forceUpdate": true, "minVersion": "1.1.0", "updateMessage": {"es": "Actualizá Al Toke"}, "storeUrls": {"ios": "URL", "android": "URL"}}`.
Usarlo solo cuando la versión nueva ya esté publicada.
