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

/**
 * Permite que Aura lea uno de sus propios archivos en GitHub, genere la modificación
 * solicitada usando Gemini y haga commit automático para disparar una nueva compilación del .ipa.
 */
export async function selfModifyCodeOnGitHub(params: {
  geminiApiKey: string;
  githubToken: string;
  filePath: string;
  instruction: string;
}): Promise<{ ok: boolean; message: string; commitUrl?: string }> {
  const { geminiApiKey, githubToken, filePath, instruction } = params;
  const cleanPath = filePath.trim().replace(/^\/+/, '');

  if (!githubToken.trim()) {
    return {
      ok: false,
      message:
        'Para modificar mi propio código fuente necesito que pegues un Token Personal de GitHub (con permiso repo) en la pestaña Ajustes.',
    };
  }

  const headers = {
    Authorization: `Bearer ${githubToken.trim()}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
  };

  // 1. Leer el archivo actual desde GitHub
  const apiUrl = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${cleanPath}?ref=${GITHUB_BRANCH}`;
  const getRes = await fetch(apiUrl, { headers });
  if (!getRes.ok) {
    return {
      ok: false,
      message: `No encontré el archivo "${cleanPath}" en GitHub (HTTP ${getRes.status}).`,
    };
  }

  const fileData = (await getRes.json()) as { sha: string; content: string };
  const currentCode = decodeUtf8Base64(fileData.content);

  // 2. Pedir a Gemini que produzca el archivo actualizado completo y válido
  const prompt = `Eres el motor de auto-modificación de Aura Voz (React Native + Expo + TypeScript).
Modifica el archivo "${cleanPath}" siguiendo exactamente esta instrucción del usuario:
"${instruction}"

REGLAS ESTRICTAS:
- Devuelve ÚNICAMENTE el código fuente completo actualizado del archivo, sin explicaciones ni bloques markdown (\`\`\`).
- Mantén 100% compatibilidad con TypeScript estricto y las importaciones existentes.

CÓDIGO ACTUAL:
${currentCode}`;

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

  // Quitar posibles fences markdown si el modelo los incluyó
  newCode = newCode.replace(/^```[a-zA-Z]*\n/, '').replace(/\n```$/, '').trim();

  if (!newCode || newCode.length < 20) {
    return { ok: false, message: 'No se pudo generar un código válido para la modificación.' };
  }

  // 3. Hacer commit directamente al repositorio de GitHub (dispara GitHub Actions automáticamente)
  const putRes = await fetch(
    `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${cleanPath}`,
    {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        message: `Aura auto-mejora: ${instruction.slice(0, 72)}`,
        content: encodeUtf8Base64(newCode),
        sha: fileData.sha,
        branch: GITHUB_BRANCH,
      }),
    }
  );

  if (!putRes.ok) {
    const errText = await putRes.text();
    return {
      ok: false,
      message: `No se pudo guardar el cambio en GitHub (HTTP ${putRes.status}): ${errText.slice(0, 100)}`,
    };
  }

  const putData = (await putRes.json()) as { commit?: { html_url?: string } };
  return {
    ok: true,
    message: `Modifiqué "${cleanPath}" en tu GitHub. En unos 30 segundos se publicará la actualización automática OTA; solo cierra y vuelve a abrir la app (o toca "Buscar actualización" en Ajustes) sin usar Sideloadly.`,
    commitUrl: putData.commit?.html_url,
  };
}
