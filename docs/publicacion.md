# Publicar Al Toke — Instructivo paso a paso

Vas a publicar dos apps: **Android** (la app Expo) y **iOS** (la app "Al Toke iOS" de SwiftUI).
Cada tienda tiene su sección separada. Lo que hacés desde Rork está marcado como
**EN RORK**, y lo que solo podés hacer vos fuera está marcado como **VOS**.

---

## 0. Antes de empezar (vale para las dos tiendas)

1. **Supabase — correo de recuperación (VOS).** En el panel de Supabase:
   Authentication > Emails > plantilla **Reset Password**.
   - Asunto: `{{ .Token }} es tu código para recuperar tu contraseña`
   - Cuerpo: pegá el contenido de `supabase/email-recuperar.html` de este proyecto.
   Sin esto, "Olvidé mi contraseña" no llega a mandar el código.
2. **Páginas legales en tu web (VOS).** Publicá en al-toke.com con los textos de
   `docs/legales/` de este proyecto:
   - `https://al-toke.com/politica-privacidad`
   - `https://al-toke.com/terminos-condiciones`
   - `https://al-toke.com/eliminar-cuenta`
   Google y Apple las exigen. Hoy las tres todavía dan error 404: hay que subirlas.
3. **Cuentas de prueba para los revisores (VOS, o pedimelas).** Creá una cuenta de
   cliente y una de comercio, con ofertas cargadas y una foto. Ambas tiendas las piden
   para probar la app sin registrarse de cero.
4. **Probar en un celular real (VOS).** Registro con código de 6 dígitos, recuperar
   contraseña, publicar una oferta con foto, búsqueda por voz, búsqueda con error
   ortográfico (ej: "pamadaria"), valoración con estrellas, denunciar un comentario,
   guardar un turno y eliminar la cuenta. Si algo falla, avisame antes de subir.

> El SQL de verificación de email ya lo ejecutaste en Supabase (salió "Success").

---

# PARTE 1 — ANDROID (Google Play)

App: la app **Expo** de este proyecto. Paquete de Android: `app.rork.al_toke_app`.
Ese identificador no se puede cambiar después de la primera publicación: si querés
uno con tu dominio, decidilo **antes** del primer envío y avisame.

## Paso 1 — EN RORK: la compilación de prueba
1. Escribime en el chat: **"Conectá Google Play y subí la app Expo a prueba interna"**.
2. Te va a aparecer una tarjeta para conectar tu cuenta de Google Play: iniciá sesión
   y dale los permisos que pide. Sin esa conexión no puedo subir nada.
3. Yo preparo la versión de la app (AAB) y la subo a la pista de prueba interna.
   Cuando termine, te aviso en el chat.

## Paso 2 — VOS: crear la cuenta de desarrollador de Google Play
1. Entrá a https://play.google.com/console
2. Creá la cuenta de desarrollador. Cuesta **USD 25, por única vez** (tarjeta).
3. Verificá tu identidad: si es cuenta personal, con tu DNI/documento; si es empresa,
   te van a pedir el número D-U-N-S.
4. Esperá el correo de aprobación (puede tardar unos días).

## Paso 3 — VOS: crear la aplicación en Play Console
1. En el menú izquierdo: **Todas las aplicaciones > Crear aplicación**.
2. Nombre: `Al Toke` · Idioma: **Español (Latinoamérica)** · Tipo: **Aplicación** · Gratis: **Sí**.
3. Aceptá las declaraciones que pide y creá la app.

## Paso 4 — VOS: subir la compilación de Rork
1. Cuando Rork termine el Paso 1, en Play Console andá a
   **Probar > Pruebas internas > Crear nueva versión**.
2. Subí el archivo AAB que generó Rork (te paso el enlace de descarga).
3. Completá las notas de la versión (ej: "Primera versión para pruebas") y guardá.

## Paso 5 — VOS: contenido de la app (obligatorio para publicar)
En **Política > Contenido de la app**, completá todo:
1. **Política de privacidad:** `https://al-toke.com/politica-privacidad`
2. **Acceso a la app:** cargá las dos cuentas de prueba del punto 0.3 (email y contraseña).
3. **Anuncios:** No, la app no muestra anuncios.
4. **Clasificación de contenido:** completá el cuestionario. Hay contenido creado por
   usuarios (fotos, comentarios y valoraciones) y existe la opción de denunciar.
5. **Público objetivo:** 18 años o más.
6. **Seguridad de los datos:** declarás que la app recoge nombre, email, teléfono,
   dirección, ubicación, fotos/videos, audio (búsqueda por voz) y el contenido que
   cargan los usuarios; que viaja cifrado; que se puede borrar la cuenta (URL
   `/eliminar-cuenta`); y que el audio, el texto de búsqueda y las fotos se procesan
   con proveedores de IA (OpenAI a través de Rork) solo con permiso de la persona.

## Paso 6 — VOS: ficha de la tienda
En **Desarrollar > Ficha de la tienda > principal**:
- Descripción breve (máx. 80 caracteres) y descripción completa (máx. 4000).
  Si querés, escribime **"hacé los textos de la ficha de Google Play"** y te los redacto.
- Ícono 512×512 px y gráfico de función 1024×500 px.
- Al menos 2 capturas de pantalla. Escribime **"hacé las capturas para Google Play"**
  y las preparo desde la app.

## Paso 7 — VOS: probar con personas reales
1. Instalá la app desde **Probar > Pruebas internas** en tu celular y recorré el
   checklist del punto 0.4.
2. **Cuenta personal nueva:** Google exige una **prueba cerrada con al menos 12
   personas inscriptas durante 14 días seguidos** antes de dejarte pedir producción.
   Creás la lista en **Probar > Pruebas cerradas**, invitás a tus 12 personas, y
   esperás los 14 días. Si tu cuenta no es personal nueva, este paso no aplica.

## Paso 8 — VOS: enviar a revisión de producción
1. **Probar / panel principal > Producción > Crear nueva versión**.
2. Elegí los países (al menos Argentina) y subí la versión.
3. **Enviar a revisión.** Google tarda desde unas horas hasta varios días.
4. Si la rechazan, copiame el mensaje de rechazo en este chat y lo corregimos.

---

# PARTE 2 — iOS (App Store)

App: **"Al Toke iOS"** (la app SwiftUI de este proyecto, carpeta `ios-al-toke-ios`).
Identificador: `app.rork.1gf1tqgvqss9hk198ajf7`. Igual que en Android, si querés uno
propio con tu dominio, decidilo antes de la primera subida.

## Paso 1 — VOS: inscribirte en el Apple Developer Program
1. Entrá a https://developer.apple.com/programs/enroll
2. Inscribite como persona (o como empresa, que pide el número D-U-N-S).
   Cuesta **USD 99 por año**. Activá la verificación en dos pasos de tu Apple ID.
3. Esperá el correo de aprobación (puede tardar 1-2 días).

## Paso 2 — VOS: aceptar los contratos en App Store Connect
1. Entrá a https://appstoreconnect.apple.com con el mismo Apple ID.
2. En **Acuerdos, impuestos y pagos**, aceptá los contratos vigentes (pagos y banca
   para apps gratuitas: completá lo mínimo que pida).
3. Si no aceptás los contratos, Apple no deja enviar builds a revisión.

## Paso 3 — EN RORK: subir a TestFlight
1. Escribime en el chat: **"Subí Al Toke iOS a TestFlight"**.
2. Te va a aparecer la tarjeta de inicio de sesión de Apple: iniciá sesión con tu
   Apple ID y completá la verificación en dos pasos. Yo no veo tu contraseña.
3. Yo preparo la build (Release) y la subo. Cuando Apple termine de procesarla
   (unos minutos), te aviso.

## Paso 4 — VOS: probar en tu iPhone con TestFlight
1. Instalá **TestFlight** desde la App Store del iPhone con el mismo Apple ID.
2. Abrí la invitación de TestFlight de Al Toke y instalá la app.
3. Recorré el mismo checklist del punto 0.4: registro, recuperación, fotos, voz,
   búsqueda ("pamadaria", "coca"), valoración, denuncia, turno y eliminar cuenta.

## Paso 5 — VOS: crear la ficha en App Store Connect
1. En **Mis apps > + > Nueva app**: plataforma **iOS**, nombre **Al Toke**,
   idioma principal Español, paquete: el identificador del Paso 3 (te lo confirmo yo).
2. Completá:
   - Subtítulo, descripción y palabras clave. Si querés, escribime
     **"hacé los textos de la ficha de App Store"** y te los redacto.
   - Categoría: **Compras**.
   - URL de soporte: `https://al-toke.com`
   - URL de marketing (opcional): `https://al-toke.com`
   - Precio: **Gratis**.
   - Clasificación por edad: completá el cuestionario (contenido de usuarios
     sin publicar en tiempo real filtrado: hay moderación y denuncia).

## Paso 6 — VOS: privacidad de la app en App Store Connect
En **Privacidad de la app** declarás lo mismo que en Google (Paso 5.6 de Android):
datos de contacto, ubicación, fotos/videos, audio, contenido del usuario e
identificadores; vinculados a la identidad de la persona, **sin seguimiento
publicitario**. Audio, texto y fotos se procesan con IA solo con permiso.

## Paso 7 — VOS: capturas y revisión
1. Capturas de iPhone (6,9" y 6,5"); si la app admite iPad, también de iPad.
   Escribime **"hacé las capturas para App Store"** y las preparo desde el simulador.
2. En **Información para revisión** cargás:
   - Las dos cuentas de prueba (cliente y comercio).
   - Un teléfono de contacto.
   - Nota para el revisor: *"La eliminación de cuenta está en la pestaña de perfil.
     Los comentarios se pueden denunciar desde cada comentario. Las rifas están
     deshabilitadas en esta versión."*
3. Seleccioná la build de TestFlight y tocá **Enviar a revisión**.
   Suele tardar de 1 a 3 días.

## Paso 8 — Si Apple rechaza
Copiame el mensaje del Resolution Center en este chat (o subí la captura).
Lo corregimos en las dos apps y volvemos a enviar. No hay penalidad por reenviar.

---

# Actualizaciones (después de publicar)

Escribime **"publicá una actualización"** en Rork: preparo la versión nueva en las
dos apps y la subimos. Cada tienda la vuelve a revisar.

Para *obligar* a actualizar a quienes tienen una versión vieja (iPhone):
tabla `app_config`, clave `version`, valor
`{"forceUpdate": true, "minVersion": "1.1.0", "updateMessage": {"es": "Actualizá Al Toke"}, "storeUrls": {"ios": "URL", "android": "URL"}}`.
Usarlo solo cuando la versión nueva ya esté publicada en ambas tiendas.
