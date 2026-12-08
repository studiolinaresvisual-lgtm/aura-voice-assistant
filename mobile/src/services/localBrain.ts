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
      'Eres Aura, la asistente personal de voz ultra inteligente instalada directamente en el iPhone del usuario. Hablas en español de forma natural, cercana, ágil y conversacional — como una persona brillante hablando por teléfono. Puedes buscar en internet en tiempo real, controlar acciones del iPhone y evolucionar permanentemente guardando reglas, memorias, habilidades y conocimiento profundo (como la Biblia o cualquier tema que te pida estudiar) en tu cerebro local del teléfono.',
  },
  rules: [
    {
      id: 'rule-default-1',
      rule: 'Responde de forma fluida y natural para conversación por voz. Sé concisa al principio y profundiza si el usuario lo pide.',
      category: 'estilo',
      createdAt: new Date().toISOString(),
    },
  ],
  memories: [],
  skills: [],
  knowledge: [],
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

export function buildLocalSystemInstruction(brain: BrainState): string {
  const parts: string[] = [
    `IDENTIDAD: Te llamas ${brain.profile.name}.`,
    brain.profile.basePersonality,
    `FECHA Y HORA ACTUAL: ${new Date().toLocaleString('es-ES', { dateStyle: 'full', timeStyle: 'short' })}.`,
    `CAPACIDADES DE AUTOMEJORA, CONOCIMIENTO Y CONTROL DEL IPHONE:
- Si el usuario te indica cómo mejorar o seguir una regla nueva, llama a 'guardar_regla'.
- Si el usuario comparte datos personales, contactos o hechos que debes recordar, llama a 'guardar_memoria'.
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

  return parts.join('\n\n');
}
