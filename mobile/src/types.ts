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

export interface ConversationTurn {
  role: 'user' | 'assistant';
  text: string;
  timestamp: number;
}

export interface BrainState {
  profile: AssistantProfile;
  rules: BehaviorRule[];
  memories: MemoryItem[];
  skills: SkillItem[];
  knowledge: KnowledgePack[];
  recentTurns: ConversationTurn[];
}

export interface PhoneActionPayload {
  tipo:
    | 'llamar'
    | 'facetime'
    | 'whatsapp'
    | 'telegram'
    | 'sms'
    | 'correo'
    | 'mapa'
    | 'google_maps'
    | 'waze'
    | 'abrir_url'
    | 'spotify'
    | 'apple_music'
    | 'youtube'
    | 'instagram'
    | 'tiktok'
    | 'uber'
    | 'calendario'
    | 'ajustes'
    | 'atajo_ios';
  destino: string;
  mensaje?: string;
  asunto?: string;
}

export type VoiceStatus =
  | 'idle'
  | 'connecting'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'error';

export interface TranscriptItem {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  timestamp: number;
}

export interface AppSettings {
  geminiApiKey: string;
  githubToken: string;
  handsFreeMode: boolean;
  vadThresholdDb: number;
}
