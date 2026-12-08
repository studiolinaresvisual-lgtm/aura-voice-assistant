import {
  Behavior,
  GoogleGenAI,
  Modality,
  Type,
  type LiveServerMessage,
  type Tool,
} from '@google/genai';
import type WebSocket from 'ws';
import {
  addMemory,
  addRule,
  addSkill,
  buildSystemInstruction,
  loadBrain,
  queryKnowledge,
  studyTopicWithAI,
  type BrainState,
} from './brain.js';
import { stripWavHeader, wrapPcmAsWav } from './wav.js';

export interface PhoneActionPayload {
  tipo:
    | 'llamar'
    | 'whatsapp'
    | 'sms'
    | 'correo'
    | 'mapa'
    | 'abrir_url'
    | 'spotify'
    | 'youtube'
    | 'atajo_ios';
  destino: string;
  mensaje?: string;
  asunto?: string;
}

interface ClientMessage {
  type: 'audio_turn' | 'audio_chunk' | 'audio_end' | 'text' | 'interrupt' | 'reload_brain';
  data?: string; // base64 WAV or PCM
  text?: string;
}

const LIVE_TOOLS: Tool[] = [
  { googleSearch: {} },
  {
    functionDeclarations: [
      {
        name: 'guardar_regla',
        description:
          'Guarda una nueva regla permanente de comportamiento, tono o preferencia que el usuario indicó para mejorar cómo respondes en el futuro.',
        behavior: Behavior.NON_BLOCKING,
        parameters: {
          type: Type.OBJECT,
          properties: {
            regla: {
              type: Type.STRING,
              description: 'La regla o indicación permanente a seguir de ahora en adelante.',
            },
            categoria: {
              type: Type.STRING,
              description: 'Categoría corta (ej. estilo, formato, trabajo, tono, general).',
            },
          },
          required: ['regla'],
        },
      },
      {
        name: 'guardar_memoria',
        description:
          'Guarda un dato importante, preferencia, proyecto, contacto o hecho personal del usuario en la memoria permanente.',
        behavior: Behavior.NON_BLOCKING,
        parameters: {
          type: Type.OBJECT,
          properties: {
            hecho: {
              type: Type.STRING,
              description: 'El dato o hecho concreto a recordar permanentemente.',
            },
            categoria: {
              type: Type.STRING,
              description: 'Categoría (ej. personal, proyectos, contactos, gustos, rutinas).',
            },
          },
          required: ['hecho'],
        },
      },
      {
        name: 'crear_habilidad',
        description:
          'Guarda una habilidad, rutina o flujo paso a paso que el usuario te enseñó para ejecutarlo cuando se active en el futuro.',
        behavior: Behavior.NON_BLOCKING,
        parameters: {
          type: Type.OBJECT,
          properties: {
            nombre: { type: Type.STRING, description: 'Nombre corto de la habilidad.' },
            disparador: {
              type: Type.STRING,
              description: 'Cuándo o con qué frase debes activar esta habilidad.',
            },
            pasos: {
              type: Type.STRING,
              description: 'Instrucciones o pasos exactos a seguir.',
            },
          },
          required: ['nombre', 'disparador', 'pasos'],
        },
      },
      {
        name: 'estudiar_tema',
        description:
          'Investiga a fondo un tema (ej. La Biblia, historia, finanzas, derecho, programación) y almacena todo el conocimiento estructurado en tu Biblioteca permanente para futuras conversaciones.',
        behavior: Behavior.NON_BLOCKING,
        parameters: {
          type: Type.OBJECT,
          properties: {
            tema: {
              type: Type.STRING,
              description: 'El tema completo que el usuario te pide estudiar y memorizar.',
            },
            enfoque: {
              type: Type.STRING,
              description: 'Opcional: qué aspectos específicos profundizar.',
            },
          },
          required: ['tema'],
        },
      },
      {
        name: 'consultar_conocimiento',
        description:
          'Busca información detallada dentro de tu Biblioteca de Conocimiento permanente previamente estudiada o cargada por el usuario.',
        behavior: Behavior.NON_BLOCKING,
        parameters: {
          type: Type.OBJECT,
          properties: {
            consulta: {
              type: Type.STRING,
              description: 'Palabras clave o pregunta a buscar en la biblioteca.',
            },
            tema: {
              type: Type.STRING,
              description: 'Opcional: filtrar por un tema específico (ej. La Biblia).',
            },
          },
          required: ['consulta'],
        },
      },
      {
        name: 'ejecutar_accion_telefono',
        description:
          'Controla el iPhone del usuario ejecutando una acción real: llamar, enviar WhatsApp, SMS, correo, abrir Mapas, Spotify, YouTube, abrir una URL o disparar un Atajo de Apple (linterna, alarmas, recordatorios, domótica, modo silencio, etc.).',
        behavior: Behavior.NON_BLOCKING,
        parameters: {
          type: Type.OBJECT,
          properties: {
            tipo: {
              type: Type.STRING,
              description:
                'Tipo de acción: llamar | whatsapp | sms | correo | mapa | abrir_url | spotify | youtube | atajo_ios',
            },
            destino: {
              type: Type.STRING,
              description:
                'Teléfono, dirección, email, búsqueda, URL o nombre exacto del Atajo de Apple.',
            },
            mensaje: {
              type: Type.STRING,
              description: 'Texto del mensaje (para whatsapp, sms, correo) o parámetro para el atajo.',
            },
            asunto: {
              type: Type.STRING,
              description: 'Asunto (solo para correo).',
            },
          },
          required: ['tipo', 'destino'],
        },
      },
    ],
  },
];

function sendJson(ws: WebSocket, payload: Record<string, unknown>): void {
  if (ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

export class GeminiLiveBridge {
  private ws: WebSocket;
  private apiKey: string;
  private model: string;
  private session: Awaited<ReturnType<GoogleGenAI['live']['connect']>> | null = null;
  private outputAudioChunks: Buffer[] = [];
  private isConnecting = false;
  private closed = false;

  constructor(ws: WebSocket, apiKey: string, model: string) {
    this.ws = ws;
    this.apiKey = apiKey;
    this.model = model;
  }

  async connect(): Promise<void> {
    if (this.isConnecting || this.closed) return;
    this.isConnecting = true;

    try {
      const brain = loadBrain();
      const ai = new GoogleGenAI({ apiKey: this.apiKey, apiVersion: 'v1beta' });

      sendJson(this.ws, {
        type: 'status',
        status: 'connecting',
        assistantName: brain.profile.name,
      });

      this.session = await ai.live.connect({
        model: this.model,
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: brain.profile.voiceName || 'Aoede',
              },
            },
          },
          systemInstruction: {
            parts: [{ text: buildSystemInstruction(brain) }],
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          tools: LIVE_TOOLS,
        },
        callbacks: {
          onopen: () => {
            sendJson(this.ws, {
              type: 'status',
              status: 'ready',
              assistantName: brain.profile.name,
              voiceName: brain.profile.voiceName,
            });
          },
          onmessage: (message: LiveServerMessage) => {
            void this.handleServerMessage(message);
          },
          onerror: (err: ErrorEvent) => {
            sendJson(this.ws, {
              type: 'error',
              message: err.message || 'Error en la conexión con Gemini Live API.',
            });
          },
          onclose: () => {
            this.session = null;
            if (!this.closed) {
              sendJson(this.ws, { type: 'status', status: 'disconnected' });
            }
          },
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'No se pudo conectar con Gemini Live API';
      sendJson(this.ws, { type: 'error', message });
    } finally {
      this.isConnecting = false;
    }
  }

  private async handleServerMessage(message: LiveServerMessage): Promise<void> {
    // 1. Llamadas a herramientas (automejora, biblioteca de conocimiento, control del teléfono)
    if (message.toolCall?.functionCalls && message.toolCall.functionCalls.length > 0) {
      const functionResponses = [];

      for (const call of message.toolCall.functionCalls) {
        const name = call.name ?? '';
        const args = (call.args ?? {}) as Record<string, unknown>;
        const result = await this.executeTool(name, args);

        functionResponses.push({
          id: call.id,
          name,
          response: result,
        });
      }

      if (this.session) {
        this.session.sendToolResponse({ functionResponses });
      }
    }

    // 2. Contenido de audio y transcripciones del servidor
    const content = message.serverContent;
    if (!content) return;

    if (content.interrupted) {
      this.outputAudioChunks = [];
      sendJson(this.ws, { type: 'interrupted' });
      return;
    }

    if (content.inputTranscription?.text) {
      sendJson(this.ws, {
        type: 'transcript',
        role: 'user',
        text: content.inputTranscription.text,
      });
    }

    if (content.outputTranscription?.text) {
      sendJson(this.ws, {
        type: 'transcript',
        role: 'assistant',
        text: content.outputTranscription.text,
      });
    }

    if (content.modelTurn?.parts) {
      for (const part of content.modelTurn.parts) {
        if (part.inlineData?.data) {
          this.outputAudioChunks.push(Buffer.from(part.inlineData.data, 'base64'));
        }
      }
    }

    if (content.turnComplete) {
      if (this.outputAudioChunks.length > 0) {
        const pcmBuffer = Buffer.concat(this.outputAudioChunks);
        this.outputAudioChunks = [];
        const wavBuffer = wrapPcmAsWav(pcmBuffer, 24000, 1, 16);
        sendJson(this.ws, {
          type: 'audio_response',
          mimeType: 'audio/wav',
          data: wavBuffer.toString('base64'),
        });
      }
      sendJson(this.ws, { type: 'turn_complete' });
    }
  }

  private async executeTool(
    name: string,
    args: Record<string, unknown>
  ): Promise<Record<string, unknown>> {
    try {
      if (name === 'guardar_regla') {
        const { item, brain } = addRule(
          String(args.regla ?? ''),
          String(args.categoria ?? 'general')
        );
        this.notifyBrainUpdated(brain, `Nueva regla aprendida: "${item.rule}"`);
        return { ok: true, id: item.id, mensaje: 'Regla guardada permanentemente en el cerebro.' };
      }

      if (name === 'guardar_memoria') {
        const { item, brain } = addMemory(
          String(args.hecho ?? ''),
          String(args.categoria ?? 'personal')
        );
        this.notifyBrainUpdated(brain, `Memoria guardada: "${item.fact}"`);
        return { ok: true, id: item.id, mensaje: 'Dato guardado en memoria permanente.' };
      }

      if (name === 'crear_habilidad') {
        const { item, brain } = addSkill(
          String(args.nombre ?? 'Habilidad'),
          String(args.disparador ?? ''),
          String(args.pasos ?? '')
        );
        this.notifyBrainUpdated(brain, `Habilidad aprendida: "${item.name}"`);
        return { ok: true, id: item.id, mensaje: 'Habilidad guardada permanentemente.' };
      }

      if (name === 'estudiar_tema') {
        const tema = String(args.tema ?? '').trim();
        const enfoque = args.enfoque ? String(args.enfoque) : undefined;
        if (!tema) {
          return { ok: false, error: 'Falta el tema a estudiar.' };
        }

        sendJson(this.ws, {
          type: 'brain_event',
          title: 'Estudiando tema...',
          detail: `Investigando y almacenando conocimiento sobre "${tema}"`,
        });

        // Ejecutamos el estudio profundo en segundo plano para no bloquear la conversación de voz
        void studyTopicWithAI(this.apiKey, tema, enfoque)
          .then(({ item, brain }) => {
            this.notifyBrainUpdated(
              brain,
              `Conocimiento almacenado: "${item.topic}" (${item.sections.length} secciones)`
            );
          })
          .catch((err) => {
            sendJson(this.ws, {
              type: 'error',
              message: `Error al estudiar "${tema}": ${err instanceof Error ? err.message : String(err)}`,
            });
          });

        return {
          ok: true,
          estado: 'estudiando_en_segundo_plano',
          mensaje: `Estoy investigando y guardando todo el conocimiento estructurado sobre "${tema}" en mi biblioteca permanente. En unos segundos estará listo para consultarlo.`,
        };
      }

      if (name === 'consultar_conocimiento') {
        const consulta = String(args.consulta ?? '');
        const tema = args.tema ? String(args.tema) : undefined;
        const hits = queryKnowledge(consulta, tema);
        if (hits.length === 0) {
          return {
            ok: true,
            encontrados: 0,
            mensaje: 'No encontré secciones sobre eso en mi biblioteca guardada; puedo buscarlo en internet o estudiarlo ahora.',
          };
        }
        return {
          ok: true,
          encontrados: hits.length,
          resultados: hits.map((h) => ({
            tema: h.topic,
            seccion: h.sectionTitle,
            contenido: h.content,
          })),
        };
      }

      if (name === 'ejecutar_accion_telefono') {
        const payload: PhoneActionPayload = {
          tipo: String(args.tipo ?? 'abrir_url') as PhoneActionPayload['tipo'],
          destino: String(args.destino ?? ''),
          mensaje: args.mensaje ? String(args.mensaje) : undefined,
          asunto: args.asunto ? String(args.asunto) : undefined,
        };
        sendJson(this.ws, {
          type: 'phone_action',
          action: payload,
        });
        return {
          ok: true,
          mensaje: `Acción "${payload.tipo}" enviada al iPhone para ejecutarse inmediatamente.`,
        };
      }

      return { ok: false, error: `Herramienta desconocida: ${name}` };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : 'Error ejecutando herramienta',
      };
    }
  }

  private notifyBrainUpdated(brain: BrainState, detail: string): void {
    sendJson(this.ws, {
      type: 'brain_event',
      title: 'Cerebro actualizado',
      detail,
      counts: {
        rules: brain.rules.length,
        memories: brain.memories.length,
        skills: brain.skills.length,
        knowledge: brain.knowledge.length,
      },
    });
  }

  async handleClientMessage(raw: string): Promise<void> {
    let msg: ClientMessage;
    try {
      msg = JSON.parse(raw) as ClientMessage;
    } catch {
      return;
    }

    if (msg.type === 'reload_brain') {
      await this.reconnect();
      return;
    }

    if (!this.session) {
      await this.connect();
    }
    if (!this.session) return;

    if (msg.type === 'audio_turn' && msg.data) {
      // Recibe un WAV 16kHz PCM del iPhone, quita el header WAV y envía PCM puro + audioStreamEnd (Hybrid VAD)
      const wavBuffer = Buffer.from(msg.data, 'base64');
      const pcm = stripWavHeader(wavBuffer);
      const CHUNK_SIZE = 16000; // ~0.5s por chunk
      for (let offset = 0; offset < pcm.length; offset += CHUNK_SIZE) {
        const slice = pcm.subarray(offset, offset + CHUNK_SIZE);
        this.session.sendRealtimeInput({
          audio: {
            data: slice.toString('base64'),
            mimeType: 'audio/pcm;rate=16000',
          },
        });
      }
      this.session.sendRealtimeInput({ audioStreamEnd: true });
      return;
    }

    if (msg.type === 'audio_chunk' && msg.data) {
      this.session.sendRealtimeInput({
        audio: {
          data: msg.data,
          mimeType: 'audio/pcm;rate=16000',
        },
      });
      return;
    }

    if (msg.type === 'audio_end') {
      this.session.sendRealtimeInput({ audioStreamEnd: true });
      return;
    }

    if (msg.type === 'text' && msg.text) {
      sendJson(this.ws, { type: 'transcript', role: 'user', text: msg.text });
      this.session.sendRealtimeInput({ text: msg.text });
      return;
    }

    if (msg.type === 'interrupt') {
      this.outputAudioChunks = [];
      this.session.sendClientContent({
        turns: [{ role: 'user', parts: [{ text: '' }] }],
        turnComplete: true,
      });
    }
  }

  async reconnect(): Promise<void> {
    if (this.session) {
      try {
        this.session.close();
      } catch {
        // ignore
      }
      this.session = null;
    }
    this.outputAudioChunks = [];
    await this.connect();
  }

  close(): void {
    this.closed = true;
    if (this.session) {
      try {
        this.session.close();
      } catch {
        // ignore
      }
      this.session = null;
    }
  }
}
