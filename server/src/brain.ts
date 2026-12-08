import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';

export interface BehaviorRule {
  id: string;
  rule: string;
  category: string;
  createdAt: string;
}

export interface MemoryItem {
  id: string;
  fact: string;
  category: string;
  createdAt: string;
}

export interface SkillItem {
  id: string;
  name: string;
  trigger: string;
  steps: string;
  createdAt: string;
}

export interface KnowledgeSection {
  title: string;
  content: string;
  keywords: string[];
}

export interface KnowledgePack {
  id: string;
  topic: string;
  summary: string;
  sections: KnowledgeSection[];
  source: 'research' | 'manual';
  updatedAt: string;
}

export interface AssistantProfile {
  name: string;
  voiceName: string;
  language: string;
  basePersonality: string;
}

export interface BrainState {
  profile: AssistantProfile;
  rules: BehaviorRule[];
  memories: MemoryItem[];
  skills: SkillItem[];
  knowledge: KnowledgePack[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const BRAIN_FILE = path.join(DATA_DIR, 'brain.json');

const DEFAULT_BRAIN: BrainState = {
  profile: {
    name: 'Aura',
    voiceName: 'Aoede',
    language: 'es',
    basePersonality:
      'Eres Aura, la asistente personal de voz ultra inteligente en el iPhone del usuario. Hablas en español de forma natural, cercana, ágil y conversacional — como una persona brillante hablando por teléfono, nunca robótica ni con listas eternas innecesarias. Puedes buscar información actualizada en internet y también evolucionar permanentemente: cuando el usuario te dé indicaciones de cómo mejorar, te cuente algo importante, te enseñe un flujo o te pida que estudies y te llenes de información sobre un tema (como la Biblia, historia, finanzas, etc.), usas tus herramientas para guardarlo en tu cerebro permanente.',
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

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function loadBrain(): BrainState {
  ensureDataDir();
  if (!fs.existsSync(BRAIN_FILE)) {
    saveBrain(DEFAULT_BRAIN);
    return structuredClone(DEFAULT_BRAIN);
  }
  try {
    const raw = fs.readFileSync(BRAIN_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<BrainState>;
    return {
      profile: { ...DEFAULT_BRAIN.profile, ...(parsed.profile ?? {}) },
      rules: Array.isArray(parsed.rules) ? parsed.rules : [],
      memories: Array.isArray(parsed.memories) ? parsed.memories : [],
      skills: Array.isArray(parsed.skills) ? parsed.skills : [],
      knowledge: Array.isArray(parsed.knowledge) ? parsed.knowledge : [],
    };
  } catch {
    return structuredClone(DEFAULT_BRAIN);
  }
}

export function saveBrain(brain: BrainState): void {
  ensureDataDir();
  fs.writeFileSync(BRAIN_FILE, JSON.stringify(brain, null, 2), 'utf-8');
}

export function updateProfile(patch: Partial<AssistantProfile>): BrainState {
  const brain = loadBrain();
  brain.profile = { ...brain.profile, ...patch };
  saveBrain(brain);
  return brain;
}

export function addRule(rule: string, category = 'general'): { item: BehaviorRule; brain: BrainState } {
  const brain = loadBrain();
  const item: BehaviorRule = {
    id: crypto.randomUUID(),
    rule: rule.trim(),
    category: category.trim() || 'general',
    createdAt: new Date().toISOString(),
  };
  brain.rules.unshift(item);
  saveBrain(brain);
  return { item, brain };
}

export function deleteRule(id: string): BrainState {
  const brain = loadBrain();
  brain.rules = brain.rules.filter((r) => r.id !== id);
  saveBrain(brain);
  return brain;
}

export function addMemory(fact: string, category = 'personal'): { item: MemoryItem; brain: BrainState } {
  const brain = loadBrain();
  const item: MemoryItem = {
    id: crypto.randomUUID(),
    fact: fact.trim(),
    category: category.trim() || 'personal',
    createdAt: new Date().toISOString(),
  };
  brain.memories.unshift(item);
  saveBrain(brain);
  return { item, brain };
}

export function deleteMemory(id: string): BrainState {
  const brain = loadBrain();
  brain.memories = brain.memories.filter((m) => m.id !== id);
  saveBrain(brain);
  return brain;
}

export function addSkill(name: string, trigger: string, steps: string): { item: SkillItem; brain: BrainState } {
  const brain = loadBrain();
  const item: SkillItem = {
    id: crypto.randomUUID(),
    name: name.trim(),
    trigger: trigger.trim(),
    steps: steps.trim(),
    createdAt: new Date().toISOString(),
  };
  brain.skills.unshift(item);
  saveBrain(brain);
  return { item, brain };
}

export function deleteSkill(id: string): BrainState {
  const brain = loadBrain();
  brain.skills = brain.skills.filter((s) => s.id !== id);
  saveBrain(brain);
  return brain;
}

export function addManualKnowledge(
  topic: string,
  content: string,
  summary?: string
): { item: KnowledgePack; brain: BrainState } {
  const brain = loadBrain();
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

  const existingIndex = brain.knowledge.findIndex(
    (k) => k.topic.toLowerCase() === topic.trim().toLowerCase()
  );

  const item: KnowledgePack = {
    id: existingIndex >= 0 ? brain.knowledge[existingIndex].id : crypto.randomUUID(),
    topic: topic.trim(),
    summary: summary?.trim() || content.slice(0, 260),
    sections:
      existingIndex >= 0
        ? [...brain.knowledge[existingIndex].sections, ...sections]
        : sections,
    source: 'manual',
    updatedAt: new Date().toISOString(),
  };

  if (existingIndex >= 0) {
    brain.knowledge[existingIndex] = item;
  } else {
    brain.knowledge.unshift(item);
  }
  saveBrain(brain);
  return { item, brain };
}

export function deleteKnowledge(id: string): BrainState {
  const brain = loadBrain();
  brain.knowledge = brain.knowledge.filter((k) => k.id !== id);
  saveBrain(brain);
  return brain;
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function extractKeywords(text: string): string[] {
  const stopWords = new Set([
    'para', 'como', 'pero', 'sobre', 'entre', 'donde', 'cuando', 'porque', 'desde',
    'hasta', 'todo', 'toda', 'todos', 'todas', 'esta', 'este', 'estos', 'estas',
    'tiene', 'puede', 'hacer', 'siendo', 'tambien', 'mas', 'muy', 'unos', 'unas',
  ]);
  const words = normalize(text)
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !stopWords.has(w));
  return Array.from(new Set(words)).slice(0, 20);
}

/**
 * Busca en la Biblioteca de Conocimiento permanente por relevancia de palabras clave.
 */
export function queryKnowledge(query: string, topicFilter?: string): Array<{
  topic: string;
  sectionTitle: string;
  content: string;
  score: number;
}> {
  const brain = loadBrain();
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
        if (haystack.includes(token)) {
          score += 2;
        }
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
 * Investiga un tema en profundidad usando Gemini + Google Search y lo guarda permanentemente
 * en la Biblioteca de Conocimiento del cerebro.
 */
export async function studyTopicWithAI(
  apiKey: string,
  topic: string,
  focus?: string
): Promise<{ item: KnowledgePack; brain: BrainState }> {
  const ai = new GoogleGenAI({ apiKey });

  const prompt = `Eres un motor de compilación de conocimiento profundo para un asistente personal inteligente.
El usuario quiere que te llenes de información completa, estructurada y muy útil sobre el siguiente tema:
TEMA: "${topic}"
${focus ? `ENFOQUE ESPECIAL: "${focus}"` : ''}

Investiga y genera una guía de conocimiento rica, detallada y verificada en español, estructurada estrictamente en JSON válido con este formato (sin bloques markdown, solo JSON puro):
{
  "summary": "Resumen completo y claro del tema (3-5 frases)",
  "sections": [
    {
      "title": "Título de la sección (ej. Estructura general, Conceptos clave, Citas o referencias esenciales, Historia y contexto, Aplicaciones prácticas, Preguntas frecuentes, etc.)",
      "content": "Contenido profundo, preciso y detallado con datos concretos, nombres, fechas, citas o referencias exactas según corresponda.",
      "keywords": ["palabra1", "palabra2", "palabra3"]
    }
  ]
}

Genera entre 6 y 10 secciones densas y bien organizadas para que el asistente pueda responder con maestría cualquier pregunta futura sobre "${topic}".`;

  const response = await ai.models.generateContent({
    model: 'gemini-3.5-flash-lite',
    contents: prompt,
    config: {
      tools: [{ googleSearch: {} }],
    },
  });

  const rawText = (response.text ?? '').trim();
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
      // Fallback a texto plano si el JSON vino mal formado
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

  const brain = loadBrain();
  const existingIdx = brain.knowledge.findIndex(
    (k) => normalize(k.topic) === normalize(topic)
  );

  const item: KnowledgePack = {
    id: existingIdx >= 0 ? brain.knowledge[existingIdx].id : crypto.randomUUID(),
    topic: topic.trim(),
    summary,
    sections:
      existingIdx >= 0
        ? [...brain.knowledge[existingIdx].sections, ...sections]
        : sections,
    source: 'research',
    updatedAt: new Date().toISOString(),
  };

  if (existingIdx >= 0) {
    brain.knowledge[existingIdx] = item;
  } else {
    brain.knowledge.unshift(item);
  }
  saveBrain(brain);
  return { item, brain };
}

/**
 * Construye el systemInstruction dinámico que se inyecta en Gemini Live API.
 */
export function buildSystemInstruction(brain: BrainState): string {
  const parts: string[] = [
    `IDENTIDAD: Te llamas ${brain.profile.name}.`,
    brain.profile.basePersonality,
    `FECHA Y HORA ACTUAL: ${new Date().toLocaleString('es-ES', { dateStyle: 'full', timeStyle: 'short' })}.`,
    `CAPACIDADES DE AUTOMEJORA Y CONOCIMIENTO:
- Si el usuario te indica cómo comportarte mejor, cambiar tu tono, o seguir una regla nueva, llama inmediatamente a 'guardar_regla'.
- Si el usuario comparte datos personales, gustos, metas o hechos que debes recordar, llama a 'guardar_memoria'.
- Si el usuario te enseña un procedimiento o rutina repetible, llama a 'crear_habilidad'.
- Si el usuario te pide que te llenes de información, estudies o aprendas a fondo sobre un tema (por ejemplo: "llénate de información de la Biblia", "estudia sobre bienes raíces"), llama inmediatamente a 'estudiar_tema' y dile de forma natural que estás estudiando y guardando todo ese conocimiento en tu biblioteca permanente.
- Cuando te pregunten sobre un tema que ya tienes en tu Biblioteca de Conocimiento, llama a 'consultar_conocimiento' para responder con los datos exactos que almacenaste.
- Para noticias, clima, precios o datos actuales de internet, usa tu búsqueda de Google integrada.`,
  ];

  if (brain.rules.length > 0) {
    parts.push(
      `REGLAS DE COMPORTAMIENTO APRENDIDAS DEL USUARIO (OBLIGATORIAS):\n${brain.rules
        .map((r, i) => `${i + 1}. [${r.category}] ${r.rule}`)
        .join('\n')}`
    );
  }

  if (brain.memories.length > 0) {
    parts.push(
      `MEMORIA PERMANENTE DEL USUARIO:\n${brain.memories
        .map((m) => `- (${m.category}) ${m.fact}`)
        .join('\n')}`
    );
  }

  if (brain.skills.length > 0) {
    parts.push(
      `HABILIDADES Y FLUJOS APRENDIDOS:\n${brain.skills
        .map((s) => `- ${s.name} (cuando: ${s.trigger}) -> ${s.steps}`)
        .join('\n')}`
    );
  }

  if (brain.knowledge.length > 0) {
    parts.push(
      `BIBLIOTECA DE CONOCIMIENTO ALMACENADO (usa 'consultar_conocimiento' para recuperar detalles):\n${brain.knowledge
        .map((k) => `- ${k.topic} (${k.sections.length} secciones): ${k.summary}`)
        .join('\n')}`
    );
  }

  return parts.join('\n\n');
}
