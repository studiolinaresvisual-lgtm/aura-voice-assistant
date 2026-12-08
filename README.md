# Aura Voz — Tu propia "Siri" superinteligente para iPhone

Asistente de voz móvil para iPhone (Expo + React Native + Gemini 3.8 Live API) con:
- **Conversación fluida por voz en tiempo real** (manos libres con detección automática de voz e interrupción al instante).
- **Conexión a internet en vivo** (Google Search integrado).
- **Automejora permanente**: cambia su tono, guarda reglas, memorias y habilidades cuando se lo dices hablando.
- **Biblioteca de Conocimiento (RAG local)**: dile *"llénate de información sobre la Biblia"* (o cualquier tema) y ella investiga a fondo y almacena todo ese conocimiento permanentemente.
- **Control real del iPhone**: llamadas, WhatsApp, SMS, correos, Mapas, Spotify, YouTube y ejecución de cualquier **Atajo de Apple** (linterna, alarmas, recordatorios, domótica, modo enfoque).
- **Activación diciendo su nombre en iOS 18+**: mediante **Atajos Vocales (Vocal Shortcuts)** apuntando a `aura://listen`.

---

## 1. Arrancar el servidor en tu PC Windows

1. Obtén una API Key de Gemini en https://aistudio.google.com/apikey
2. Copia `server/.env.example` a `server/.env` y pega tu clave en `GEMINI_API_KEY=...`
3. Inicia el servidor:
   ```powershell
   cd server
   npm.cmd run dev
   ```
4. Anota la dirección que aparece como **`iPhone: http://192.168.x.x:8787`**.

---

## 2. Probar hoy mismo en tu iPhone (sin Mac)

1. Instala **Expo Go** desde la App Store en tu iPhone (asegúrate de estar en el mismo Wi-Fi que tu PC).
2. En otra terminal en Windows:
   ```powershell
   cd mobile
   npx.cmd expo start
   ```
3. Escanea el código QR con la cámara de tu iPhone.
4. En la app, ve a **Ajustes**, pega tu URL `http://192.168.x.x:8787`, toca **Probar conexión** y **Guardar cambios**.
5. Ve a **Voz**, toca el orbe azul ¡y empieza a hablar!

---

## 3. Activarla diciendo su nombre en iOS 18+ (Atajos Vocales)

1. Abre la app **Atajos (Shortcuts)** en tu iPhone y crea un atajo nuevo llamado **Aura** (o el nombre que elijas).
2. Agrega la acción **"Abrir URL"**:
   - Si usas **app compilada con EAS Build**: pon `aura://listen`
   - Si estás probando en **Expo Go**: pon `exp://<IP_DE_TU_PC>:8081/--/listen`
3. Ve a **Ajustes del iPhone → Accesibilidad → Atajos vocales → Agregar acción**.
4. Selecciona el atajo **Aura** y graba su nombre 3 veces.
5. ¡Listo! Cada vez que digas su nombre, tu iPhone abrirá la app directamente escuchándote.

---

## 4. Compilar como app nativa independiente para tu iPhone (sin Mac)

Cuando quieras instalarla como app propia (con el esquema `aura://listen` permanente):
```powershell
cd mobile
npx.cmd eas login
npx.cmd eas build --platform ios --profile preview
```
*(Requiere una cuenta gratuita de Expo + Apple Developer para distribución directa en iPhone.)*
