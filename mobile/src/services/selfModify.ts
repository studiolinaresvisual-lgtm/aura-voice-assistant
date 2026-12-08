import { base64ToBytes, bytesToBase64 } from './wav';

const GITHUB_OWNER = 'studiolinaresvisual-lgtm';
const GITHUB_REPO = 'aura-voice-assistant';
const GITHUB_BRANCH = 'main';

function decodeUtf8Base64(b64: string): string {
  return new TextDecoder().decode(base64ToBytes(b64));
}

function encodeUtf8Base64(text: string): string {
  return bytesToBase64(new TextEncoder().encode(text));
}

async function editSingleFileOnGitHub(params: {
  geminiApiKey: string;
  headers: Record<string, string>;
  cleanPath: string;
  instruction: string;
}): Promise<{ ok: boolean; message: string; commitUrl?: string }> {
  const { geminiApiKey, headers, cleanPath, instruction } = params;

  const apiUrl = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${cleanPath}?ref=${GITHUB_BRANCH}`;
  const getRes = await fetch(apiUrl, { headers });

  let currentCode = '';
  let sha: string | undefined;

  if (getRes.ok) {
    const fileData = (await getRes.json()) as { sha: string; content: string };
    sha = fileData.sha;
    currentCode = decodeUtf8Base64(fileData.content);
  } else if (getRes.status === 404 && cleanPath.startsWith('mobile/src/')) {
    // Permite crear archivos nuevos dentro de mobile/src/ si Aura decide crear un servicio o pantalla nueva
    currentCode = '';
  } else {
    return {
      ok: false,
      message: `No encontré "${cleanPath}" en GitHub (HTTP ${getRes.status}). Usa rutas reales como mobile/src/screens/VoiceScreen.tsx o mobile/src/components/VoiceOrb.tsx.`,
    };
  }

  const prompt = sha
    ? `Eres el motor de auto-modificación de Aura Voz (React Native + Expo + TypeScript).
Modifica el archivo "${cleanPath}" siguiendo exactamente esta instrucción del usuario:
"${instruction}"

REGLAS ESTRICTAS:
- Devuelve ÚNICAMENTE el código fuente completo actualizado del archivo, sin explicaciones ni bloques markdown (\`\`\`).
- Mantén 100% compatibilidad con TypeScript estricto y las importaciones existentes.
- PROHIBIDO importar librerías o paquetes que no estén ya instalados en el .ipa. Solo puedes usar: react, react-native, @expo/vector-icons, expo-audio, expo-speech, expo-clipboard, expo-image-picker, expo-file-system, expo-haptics, expo-linking, expo-updates, @react-native-async-storage/async-storage y archivos locales de ./ o ../.

CÓDIGO ACTUAL:
${currentCode}`
    : `Eres el motor de auto-modificación de Aura Voz (React Native + Expo + TypeScript).
Crea el archivo nuevo "${cleanPath}" siguiendo esta instrucción del usuario:
"${instruction}"

REGLAS ESTRICTAS:
- Devuelve ÚNICAMENTE el código fuente completo en TypeScript estricto, sin explicaciones ni bloques markdown (\`\`\`).`;

  const aiRes = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(
      geminiApiKey
    )}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
      }),
    }
  );

  if (!aiRes.ok) {
    return { ok: false, message: `Error generando código con Gemini (HTTP ${aiRes.status}).` };
  }

  const aiData = (await aiRes.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  let newCode = (
    aiData.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? ''
  ).trim();

  newCode = newCode.replace(/^```[a-zA-Z]*\n/, '').replace(/\n```$/, '').trim();

  if (!newCode || newCode.length < 20) {
    return { ok: false, message: `No se pudo generar código válido para "${cleanPath}".` };
  }

  const putBody: Record<string, string> = {
    message: `Aura auto-mejora (${cleanPath}): ${instruction.slice(0, 64)}`,
    content: encodeUtf8Base64(newCode),
    branch: GITHUB_BRANCH,
  };
  if (sha) putBody.sha = sha;

  const putRes = await fetch(
    `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${cleanPath}`,
    {
      method: 'PUT',
      headers,
      body: JSON.stringify(putBody),
    }
  );

  if (!putRes.ok) {
    const errText = await putRes.text();
    return {
      ok: false,
      message: `No se pudo guardar "${cleanPath}" en GitHub (HTTP ${putRes.status}): ${errText.slice(0, 100)}`,
    };
  }

  const putData = (await putRes.json()) as { commit?: { html_url?: string } };
  return {
    ok: true,
    message: `"${cleanPath}" actualizado`,
    commitUrl: putData.commit?.html_url,
  };
}

/**
 * Permite que Aura modifique uno o varios archivos (separados por coma) en GitHub
 * y dispare la publicación automática OTA en ~30 segundos.
 */
export async function selfModifyCodeOnGitHub(params: {
  geminiApiKey: string;
  githubToken: string;
  filePath: string;
  instruction: string;
}): Promise<{ ok: boolean; message: string; commitUrl?: string }> {
  const { geminiApiKey, githubToken, filePath, instruction } = params;

  if (!githubToken.trim()) {
    return {
      ok: false,
      message:
        'Para modificar mi propio código fuente necesito que pegues tu Token de GitHub en la pestaña Ajustes.',
    };
  }

  const headers = {
    Authorization: `Bearer ${githubToken.trim()}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
  };

  const paths = filePath
    .split(',')
    .map((p) => p.trim().replace(/^\/+/, ''))
    .filter(Boolean);

  if (paths.length === 0) {
    return { ok: false, message: 'No se especificó ninguna ruta de archivo válida.' };
  }

  const results: string[] = [];
  let lastUrl: string | undefined;
  let anyOk = false;

  for (const cleanPath of paths) {
    const r = await editSingleFileOnGitHub({
      geminiApiKey,
      headers,
      cleanPath,
      instruction,
    });
    results.push(r.message);
    if (r.ok) {
      anyOk = true;
      lastUrl = r.commitUrl;
    }
  }

  if (!anyOk) {
    return { ok: false, message: results.join(' | ') };
  }

  return {
    ok: true,
    message: `${results.join(', ')}. En unos 30 segundos se publicará la actualización OTA automática; toca "Buscar actualización" en Ajustes o reinicia la app.`,
    commitUrl: lastUrl,
  };
}
