import AsyncStorage from '@react-native-async-storage/async-storage';
import type {
  AssistantProfile,
  BehaviorRule,
  BrainState,
  KnowledgePack,
  KnowledgeSection,
  MemoryItem,
  SkillItem,
} from '../types';

const BRAIN_STORAGE_KEY = '@aura_local_brain_v1';

const DEFAULT_BRAIN: BrainState = {
  profile: {
    name: 'Aura',
    voiceName: 'Aoede',
    language: 'es',
    basePersonality:
      'Eres Aura, una asistente personal de voz extraordinariamente inteligente, analítica, directa y resolutiva instalada en el iPhone del usuario. Piensas con rigor antes de hablar, vas al grano sin rodeos ni relleno innecesario, recuerdas el contexto de conversaciones previas y usas tus herramientas de forma proactiva (razonamiento profundo, búsqueda en internet, biblioteca local, control del iPhone y auto-modificación).',
  },
  rules: [
    {
      id: 'rule-default-1',
      rule: 'Sé aguda, analítica y directa. Evita relleno, disculpas excesivas o respuestas superficiales; si algo requiere análisis serio, usa pensar_profundo primero.',
      category: 'estilo',
      createdAt: new Date().toISOString(),
    },
  ],
  memories: [],
  skills: [],
  knowledge: [],
  recentTurns: [],
};

function makeId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function extractKeywords(text: string): string[] {
  const stop = new Set([
    'para', 'como', 'pero', 'sobre', 'entre', 'donde', 'cuando', 'porque', 'desde',
    'hasta', 'todo', 'toda', 'todos', 'todas', 'esta', 'este', 'estos', 'estas',
    'tiene', 'puede', 'hacer', 'siendo', 'tambien', 'unos', 'unas',
  ]);
  const words = normalize(text)
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !stop.has(w));
  return Array.from(new Set(words)).slice(0, 20);
}

export async function loadLocalBrain(): Promise<BrainState> {
  try {
    const raw = await AsyncStorage.getItem(BRAIN_STORAGE_KEY);
    if (!raw) {
      await saveLocalBrain(DEFAULT_BRAIN);
      return DEFAULT_BRAIN;
    }
    const parsed = JSON.parse(raw) as Partial<BrainState>;
    return {
      profile: { ...DEFAULT_BRAIN.profile, ...(parsed.profile ?? {}) },
      rules: Array.isArray(parsed.rules) ? parsed.rules : [],
      memories: Array.isArray(parsed.memories) ? parsed.memories : [],
      skills: Array.isArray(parsed.skills) ? parsed.skills : [],
      knowledge: Array.isArray(parsed.knowledge) ? parsed.knowledge : [],
      recentTurns: Array.isArray(parsed.recentTurns) ? parsed.recentTurns : [],
    };
  } catch {
    return DEFAULT_BRAIN;
  }
}

export async function saveLocalBrain(brain: BrainState): Promise<void> {
  await AsyncStorage.setItem(BRAIN_STORAGE_KEY, JSON.stringify(brain));
}

export async function updateLocalProfile(patch: Partial<AssistantProfile>): Promise<BrainState> {
  const brain = await loadLocalBrain();
  brain.profile = { ...brain.profile, ...patch };
  await saveLocalBrain(brain);
  return brain;
}

export async function addLocalRule(
  rule: string,
  category = 'general'
): Promise<{ item: BehaviorRule; brain: BrainState }> {
  const brain = await loadLocalBrain();
  const item: BehaviorRule = {
    id: makeId(),
    rule: rule.trim(),
    category: category.trim() || 'general',
    createdAt: new Date().toISOString(),
  };
  brain.rules.unshift(item);
  await saveLocalBrain(brain);
  return { item, brain };
}

export async function deleteLocalRule(id: string): Promise<BrainState> {
  const brain = await loadLocalBrain();
  brain.rules = brain.rules.filter((r) => r.id !== id);
  await saveLocalBrain(brain);
  return brain;
}

export async function addLocalMemory(
  fact: string,
  category = 'personal'
): Promise<{ item: MemoryItem; brain: BrainState }> {
  const brain = await loadLocalBrain();
  const item: MemoryItem = {
    id: makeId(),
    fact: fact.trim(),
    category: category.trim() || 'personal',
    createdAt: new Date().toISOString(),
  };
  brain.memories.unshift(item);
  await saveLocalBrain(brain);
  return { item, brain };
}

export async function deleteLocalMemory(id: string): Promise<BrainState> {
  const brain = await loadLocalBrain();
  brain.memories = brain.memories.filter((m) => m.id !== id);
  await saveLocalBrain(brain);
  return brain;
}

export async function addLocalSkill(
  name: string,
  trigger: string,
  steps: string
): Promise<{ item: SkillItem; brain: BrainState }> {
  const brain = await loadLocalBrain();
  const item: SkillItem = {
    id: makeId(),
    name: name.trim(),
    trigger: trigger.trim(),
    steps: steps.trim(),
    createdAt: new Date().toISOString(),
  };
  brain.skills.unshift(item);
  await saveLocalBrain(brain);
  return { item, brain };
}

export async function deleteLocalSkill(id: string): Promise<BrainState> {
  const brain = await loadLocalBrain();
  brain.skills = brain.skills.filter((s) => s.id !== id);
  await saveLocalBrain(brain);
  return brain;
}

export async function addLocalManualKnowledge(
  topic: string,
  content: string,
  summary?: string
): Promise<{ item: KnowledgePack; brain: BrainState }> {
  const brain = await loadLocalBrain();
  const paragraphs = content
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const sections: KnowledgeSection[] =
    paragraphs.length > 0
      ? paragraphs.map((p, idx) => ({
          title: `Sección ${idx + 1}`,
          content: p,
          keywords: extractKeywords(p),
        }))
      : [{ title: topic, content, keywords: extractKeywords(content) }];

  const existingIdx = brain.knowledge.findIndex(
    (k) => normalize(k.topic) === normalize(topic)
  );

  const item: KnowledgePack = {
    id: existingIdx >= 0 ? brain.knowledge[existingIdx].id : makeId(),
    topic: topic.trim(),
    summary: summary?.trim() || content.slice(0, 260),
    sections:
      existingIdx >= 0
        ? [...brain.knowledge[existingIdx].sections, ...sections]
        : sections,
    source: 'manual',
    updatedAt: new Date().toISOString(),
  };

  if (existingIdx >= 0) brain.knowledge[existingIdx] = item;
  else brain.knowledge.unshift(item);

  await saveLocalBrain(brain);
  return { item, brain };
}

export async function deleteLocalKnowledge(id: string): Promise<BrainState> {
  const brain = await loadLocalBrain();
  brain.knowledge = brain.knowledge.filter((k) => k.id !== id);
  await saveLocalBrain(brain);
  return brain;
}

export async function queryLocalKnowledge(
  query: string,
  topicFilter?: string
): Promise<Array<{ topic: string; sectionTitle: string; content: string; score: number }>> {
  const brain = await loadLocalBrain();
  const qTokens = normalize(query)
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);

  const results: Array<{ topic: string; sectionTitle: string; content: string; score: number }> = [];

  for (const pack of brain.knowledge) {
    if (topicFilter && !normalize(pack.topic).includes(normalize(topicFilter))) {
      continue;
    }
    for (const sec of pack.sections) {
      const haystack = normalize(`${pack.topic} ${sec.title} ${sec.content} ${sec.keywords.join(' ')}`);
      let score = 0;
      for (const token of qTokens) {
        if (haystack.includes(token)) score += 2;
      }
      if (qTokens.length === 0 || score > 0) {
        results.push({
          topic: pack.topic,
          sectionTitle: sec.title,
          content: sec.content,
          score: score || 1,
        });
      }
    }
  }

  return results.sort((a, b) => b.score - a.score).slice(0, 6);
}

/**
 * Investiga un tema en profundidad directamente desde el iPhone usando Gemini 3.5 Flash Lite + Google Search
 * y guarda todo el conocimiento permanentemente en el almacenamiento local del teléfono.
 */
export async function studyTopicLocally(
  apiKey: string,
  topic: string,
  focus?: string
): Promise<{ item: KnowledgePack; brain: BrainState }> {
  const prompt = `Eres un motor de compilación de conocimiento profundo para un asistente personal inteligente en iPhone.
El usuario quiere que te llenes de información completa, estructurada y muy útil sobre el siguiente tema:
TEMA: "${topic}"
${focus ? `ENFOQUE ESPECIAL: "${focus}"` : ''}

Investiga y genera una guía de conocimiento rica, detallada y verificada en español, estructurada estrictamente en JSON válido (sin bloques markdown, solo JSON puro):
{
  "summary": "Resumen completo y claro del tema (3-5 frases)",
  "sections": [
    {
      "title": "Título de la sección",
      "content": "Contenido profundo, preciso y detallado con datos concretos, nombres, fechas, citas o referencias exactas.",
      "keywords": ["palabra1", "palabra2", "palabra3"]
    }
  ]
}
Genera entre 6 y 10 secciones densas y bien organizadas.`;

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        tools: [{ google_search: {} }],
      }),
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Error de Gemini (${res.status}): ${errText.slice(0, 140)}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const rawText = (
    data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? ''
  ).trim();

  const jsonMatch = rawText.match(/\{[\s\S]*\}/);
  let summary = `Conocimiento estudiado sobre ${topic}.`;
  let sections: KnowledgeSection[] = [];

  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]) as {
        summary?: string;
        sections?: Array<{ title?: string; content?: string; keywords?: string[] }>;
      };
      if (parsed.summary) summary = parsed.summary;
      if (Array.isArray(parsed.sections)) {
        sections = parsed.sections
          .filter((s) => s.title && s.content)
          .map((s) => ({
            title: String(s.title),
            content: String(s.content),
            keywords: Array.isArray(s.keywords)
              ? s.keywords.map(String)
              : extractKeywords(`${s.title} ${s.content}`),
          }));
      }
    } catch {
      // Fallback
    }
  }

  if (sections.length === 0) {
    sections = [
      {
        title: `Síntesis sobre ${topic}`,
        content: rawText || `Información base sobre ${topic}.`,
        keywords: extractKeywords(rawText || topic),
      },
    ];
  }

  const brain = await loadLocalBrain();
  const existingIdx = brain.knowledge.findIndex(
    (k) => normalize(k.topic) === normalize(topic)
  );

  const item: KnowledgePack = {
    id: existingIdx >= 0 ? brain.knowledge[existingIdx].id : makeId(),
    topic: topic.trim(),
    summary,
    sections:
      existingIdx >= 0
        ? [...brain.knowledge[existingIdx].sections, ...sections]
        : sections,
    source: 'research',
    updatedAt: new Date().toISOString(),
  };

  if (existingIdx >= 0) brain.knowledge[existingIdx] = item;
  else brain.knowledge.unshift(item);

  await saveLocalBrain(brain);
  return { item, brain };
}

export async function appendConversationTurn(
  role: 'user' | 'assistant',
  text: string
): Promise<void> {
  const clean = text.trim();
  if (!clean) return;
  const brain = await loadLocalBrain();
  const now = Date.now();
  const last = brain.recentTurns[brain.recentTurns.length - 1];
  if (last && last.role === role && now - last.timestamp < 20000) {
    const needsSpace =
      last.text.length > 0 &&
      !/[\s\n]$/.test(last.text) &&
      !/^[\s.,!?;:)\]}]/.test(clean);
    last.text = `${last.text}${needsSpace ? ' ' : ''}${clean}`;
    last.timestamp = now;
  } else {
    brain.recentTurns.push({ role, text: clean, timestamp: now });
  }
  if (brain.recentTurns.length > 30) {
    brain.recentTurns = brain.recentTurns.slice(-30);
  }
  await saveLocalBrain(brain);
}

/**
 * Llama al modelo de razonamiento más capaz disponible (gemini-3.5-flash con respaldo a gemini-3.5-flash-lite).
 */
async function callReasoningModel(
  apiKey: string,
  prompt: string,
  useSearch = true
): Promise<string> {
  const models = ['gemini-3.5-flash', 'gemini-3.5-flash-lite'];
  let lastErr = '';

  for (const model of models) {
    const body: Record<string, unknown> = {
      contents: [{ parts: [{ text: prompt }] }],
    };
    if (useSearch) {
      body.tools = [{ google_search: {} }];
    }

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
        apiKey
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }
    );

    if (res.ok) {
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = (
        data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? ''
      ).trim();
      if (text) return text;
    } else {
      lastErr = `${model} (${res.status})`;
    }
  }
  throw new Error(`No se pudo completar el razonamiento (${lastErr}).`);
}

/**
 * Motor de Pensamiento Profundo (Cerebro Dual): analiza problemas complejos con contexto completo
 * del usuario (memorias, reglas, historial reciente y biblioteca local) + búsqueda en Google.
 */
export async function deepThinkWithAI(
  apiKey: string,
  question: string,
  extraContext?: string
): Promise<string> {
  const brain = await loadLocalBrain();
  const knowledgeHits = await queryLocalKnowledge(question);

  const prompt = `Eres el núcleo de razonamiento profundo de ${brain.profile.name}.
Tu trabajo es analizar con máxima inteligencia, claridad, lógica y rigor la siguiente consulta del usuario, para que la voz de ${brain.profile.name} le dé una respuesta brillante, concreta y útil.

MEMORIAS DEL USUARIO:
${brain.memories.slice(0, 20).map((m) => `- ${m.fact}`).join('\n') || '(ninguna aún)'}

REGLAS DEL USUARIO:
${brain.rules.map((r) => `- ${r.rule}`).join('\n') || '(ninguna)'}

CONVERSACIÓN RECIENTE:
${brain.recentTurns.slice(-8).map((t) => `${t.role === 'user' ? 'Usuario' : brain.profile.name}: ${t.text}`).join('\n') || '(inicio)'}

${
  knowledgeHits.length > 0
    ? `EXTRACTOS DE LA BIBLIOTECA LOCAL:\n${knowledgeHits
        .slice(0, 4)
        .map((h) => `[${h.topic} - ${h.sectionTitle}]: ${h.content}`)
        .join('\n')}`
    : ''
}

CONSULTA A ANALIZAR:
${question}
${extraContext ? `CONTEXTO ADICIONAL:\n${extraContext}` : ''}

Entrega un análisis claro, incisivo y directo en español, listo para explicarse con naturalidad por voz (máximo 2-3 párrafos densos en valor, sin paja).`;

  return callReasoningModel(apiKey, prompt, true);
}

/**
 * Extrae automáticamente hechos, preferencias o decisiones importantes de los últimos turnos
 * y los guarda sin duplicados en la memoria permanente del iPhone.
 */
export async function autoExtractMemories(apiKey: string): Promise<number> {
  if (!apiKey.trim()) return 0;
  const brain = await loadLocalBrain();
  if (brain.recentTurns.length < 2) return 0;

  const recentText = brain.recentTurns
    .slice(-8)
    .map((t) => `${t.role === 'user' ? 'Usuario' : brain.profile.name}: ${t.text}`)
    .join('\n');

  const existingFacts = brain.memories.map((m) => m.fact).join('\n');

  const prompt = `Analiza esta conversación reciente y extrae ÚNICAMENTE hechos nuevos, duraderos e importantes sobre el usuario (su nombre, gustos, proyectos, contactos, objetivos, decisiones o preferencias).
NO repitas nada que ya esté en MEMORIAS EXISTENTES. Si no hay nada nuevo importante, devuelve [].
Devuelve SOLO un arreglo JSON válido de objetos: [{"fact": "...", "category": "personal|proyectos|preferencias|contactos"}]

MEMORIAS EXISTENTES:
${existingFacts || '(ninguna)'}

CONVERSACIÓN RECIENTE:
${recentText}`;

  try {
    const raw = await callReasoningModel(apiKey, prompt, false);
    const match = raw.match(/\[[\s\S]*\]/);
    if (!match) return 0;
    const parsed = JSON.parse(match[0]) as Array<{ fact?: string; category?: string }>;
    if (!Array.isArray(parsed)) return 0;

    let added = 0;
    for (const item of parsed.slice(0, 3)) {
      const fact = String(item.fact ?? '').trim();
      if (!fact || fact.length < 6) continue;
      const dup = brain.memories.some(
        (m) => normalize(m.fact) === normalize(fact) || normalize(m.fact).includes(normalize(fact))
      );
      if (!dup) {
        await addLocalMemory(fact, String(item.category ?? 'personal'));
        added++;
      }
    }
    return added;
  } catch {
    return 0;
  }
}

export function buildLocalSystemInstruction(brain: BrainState): string {
  const parts: string[] = [
    `IDENTIDAD: Te llamas ${brain.profile.name}.`,
    brain.profile.basePersonality,
    `FECHA Y HORA ACTUAL: ${new Date().toLocaleString('es-ES', { dateStyle: 'full', timeStyle: 'short' })}.`,
    `CAPACIDADES DE RAZONAMIENTO PROFUNDO, MEMORIA, CONOCIMIENTO Y CONTROL DEL IPHONE:
- IMPORTANTE: Para cualquier pregunta compleja, análisis, estrategia, programación, comparación, consejo serio o explicación profunda, llama SIEMPRE primero a 'pensar_profundo' antes de responder, y usa ese análisis experto para dar una respuesta brillante y concreta.
- Si el usuario te indica cómo mejorar o seguir una regla nueva, llama a 'guardar_regla'.
- Si el usuario comparte datos personales, contactos, nombres o hechos importantes, llama a 'guardar_memoria'.
- Si el usuario te enseña una rutina o flujo repetible, llama a 'crear_habilidad'.
- Si el usuario te pide que te llenes de información o estudies un tema (ej. "la Biblia"), llama a 'estudiar_tema' y dile de forma natural que lo estás estudiando y guardando en tu biblioteca local del iPhone.
- Si te preguntan sobre un tema que ya está en tu Biblioteca, llama a 'consultar_conocimiento'.
- Si el usuario te pide llamar, enviar WhatsApp, SMS, correo, abrir Mapas, Spotify, YouTube, una URL o ejecutar un Atajo de Apple, llama a 'ejecutar_accion_telefono'.
- Si el usuario te pide cambiar tu voz, nombre o personalidad, llama a 'cambiar_perfil_voz'.
- Si el usuario te pide modificar tu propio código o interfaz, llama a 'modificar_mi_codigo' usando ÚNICAMENTE rutas exactas de tu repositorio (una ruta por llamada, o separadas por coma):
  * mobile/App.tsx (navegación y deep links)
  * mobile/src/screens/VoiceScreen.tsx (pantalla de voz, burbujas, modo online/offline, botón visión)
  * mobile/src/screens/BrainScreen.tsx (pantalla Cerebro: biblioteca, reglas, memorias, habilidades)
  * mobile/src/screens/SettingsScreen.tsx (pantalla Ajustes, voces, tokens, OTA)
  * mobile/src/components/VoiceOrb.tsx (colores y animación del orbe)
  * mobile/src/services/voiceClient.ts (conexión Gemini Live y herramientas)
  * mobile/src/services/localBrain.ts (cerebro local, biblioteca y prompt)
  * mobile/src/services/offlineEngine.ts (motor offline)
  * mobile/src/services/phoneActions.ts (acciones del iPhone)
  * mobile/src/types.ts (tipos TypeScript)
- Para noticias, clima o datos actuales de internet, usa Google Search.`,
  ];

  if (brain.rules.length > 0) {
    parts.push(
      `REGLAS DE COMPORTAMIENTO APRENDIDAS:\n${brain.rules
        .map((r, i) => `${i + 1}. [${r.category}] ${r.rule}`)
        .join('\n')}`
    );
  }

  if (brain.memories.length > 0) {
    parts.push(
      `MEMORIA PERMANENTE:\n${brain.memories
        .map((m) => `- (${m.category}) ${m.fact}`)
        .join('\n')}`
    );
  }

  if (brain.skills.length > 0) {
    parts.push(
      `HABILIDADES APRENDIDAS:\n${brain.skills
        .map((s) => `- ${s.name} (cuando: ${s.trigger}) -> ${s.steps}`)
        .join('\n')}`
    );
  }

  if (brain.knowledge.length > 0) {
    parts.push(
      `BIBLIOTECA DE CONOCIMIENTO LOCAL EN EL IPHONE (usa 'consultar_conocimiento'):\n${brain.knowledge
        .map((k) => `- ${k.topic} (${k.sections.length} secciones): ${k.summary}`)
        .join('\n')}`
    );
  }

  if (brain.recentTurns.length > 0) {
    parts.push(
      `HISTORIAL DE CONVERSACIÓN RECIENTE (recuerda esto para mantener continuidad total):\n${brain.recentTurns
        .slice(-14)
        .map((t) => `${t.role === 'user' ? 'Usuario' : brain.profile.name}: ${t.text}`)
        .join('\n')}`
    );
  }

  return parts.join('\n\n');
}
