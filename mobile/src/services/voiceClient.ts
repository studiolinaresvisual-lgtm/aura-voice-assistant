import {
  AudioModule,
  AudioQuality,
  createAudioPlayer,
  IOSOutputFormat,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  type AudioPlayer,
  type AudioRecorder,
  type RecordingOptions,
} from 'expo-audio';
import { File, Paths } from 'expo-file-system';
import * as Haptics from 'expo-haptics';
import type { PhoneActionPayload, VoiceStatus } from '../types';
import {
  addLocalMemory,
  addLocalRule,
  addLocalSkill,
  appendConversationTurn,
  autoExtractMemories,
  buildLocalSystemInstruction,
  deepThinkWithAI,
  loadLocalBrain,
  queryLocalKnowledge,
  studyTopicLocally,
  updateLocalProfile,
} from './localBrain';
import { executePhoneAction } from './phoneActions';
import { selfModifyCodeOnGitHub } from './selfModify';
import { base64ToBytes, bytesToBase64, concatBytes, stripWavHeader, wrapPcmAsWav } from './wav';

export interface VoiceClientCallbacks {
  onStatusChange: (status: VoiceStatus, detail?: string) => void;
  onMeterLevel: (level: number) => void;
  onTranscript: (role: 'user' | 'assistant' | 'system', text: string) => void;
  onBrainEvent: (title: string, detail: string) => void;
  onAssistantName?: (name: string) => void;
}

const GEMINI_LIVE_MODEL = 'models/gemini-2.5-flash-native-audio-preview-12-2025';

const RECORDING_OPTIONS: RecordingOptions = {
  extension: '.wav',
  sampleRate: 16000,
  numberOfChannels: 1,
  bitRate: 256000,
  isMeteringEnabled: true,
  android: {
    outputFormat: 'default',
    audioEncoder: 'default',
  },
  ios: {
    outputFormat: IOSOutputFormat.LINEARPCM,
    audioQuality: AudioQuality.HIGH,
    linearPCMBitDepth: 16,
    linearPCMIsBigEndian: false,
    linearPCMIsFloat: false,
  },
  web: {
    mimeType: 'audio/wav',
    bitsPerSecond: 256000,
  },
};

const LIVE_TOOLS = [
  { googleSearch: {} },
  {
    functionDeclarations: [
      {
        name: 'pensar_profundo',
        description:
          'Activa tu núcleo de razonamiento profundo (con acceso a todo tu historial, memorias, biblioteca local y búsqueda en Google). Úsalo SIEMPRE ante preguntas complejas, análisis, estrategia, programación, comparaciones o decisiones importantes.',
        parameters: {
          type: 'OBJECT',
          properties: {
            pregunta: {
              type: 'STRING',
              description: 'La pregunta o problema exacto a analizar en profundidad.',
            },
            contexto: {
              type: 'STRING',
              description: 'Contexto adicional relevante de la conversación actual.',
            },
          },
          required: ['pregunta'],
        },
      },
      {
        name: 'guardar_regla',
        description:
          'Guarda una nueva regla permanente de comportamiento, tono o preferencia que el usuario indicó para mejorar cómo respondes en el futuro.',
        parameters: {
          type: 'OBJECT',
          properties: {
            regla: { type: 'STRING', description: 'La regla permanente a seguir.' },
            categoria: { type: 'STRING', description: 'Categoría corta (estilo, formato, tono, etc.).' },
          },
          required: ['regla'],
        },
      },
      {
        name: 'guardar_memoria',
        description:
          'Guarda un dato importante, contacto, preferencia o hecho personal del usuario en la memoria permanente local del iPhone.',
        parameters: {
          type: 'OBJECT',
          properties: {
            hecho: { type: 'STRING', description: 'El dato concreto a recordar.' },
            categoria: { type: 'STRING', description: 'Categoría (personal, contactos, proyectos, etc.).' },
          },
          required: ['hecho'],
        },
      },
      {
        name: 'crear_habilidad',
        description:
          'Guarda una habilidad o flujo repetible que el usuario te enseñó para ejecutarlo en el futuro.',
        parameters: {
          type: 'OBJECT',
          properties: {
            nombre: { type: 'STRING', description: 'Nombre de la habilidad.' },
            disparador: { type: 'STRING', description: 'Cuándo se activa.' },
            pasos: { type: 'STRING', description: 'Pasos exactos a seguir.' },
          },
          required: ['nombre', 'disparador', 'pasos'],
        },
      },
      {
        name: 'estudiar_tema',
        description:
          'Investiga a fondo un tema (ej. La Biblia, historia, finanzas) y almacena todo el conocimiento estructurado en la Biblioteca local del iPhone.',
        parameters: {
          type: 'OBJECT',
          properties: {
            tema: { type: 'STRING', description: 'Tema completo a estudiar y almacenar.' },
            enfoque: { type: 'STRING', description: 'Aspectos específicos a profundizar.' },
          },
          required: ['tema'],
        },
      },
      {
        name: 'consultar_conocimiento',
        description:
          'Busca información detallada dentro de la Biblioteca de Conocimiento local guardada en el iPhone.',
        parameters: {
          type: 'OBJECT',
          properties: {
            consulta: { type: 'STRING', description: 'Palabras clave o pregunta a buscar.' },
            tema: { type: 'STRING', description: 'Opcional: filtrar por tema.' },
          },
          required: ['consulta'],
        },
      },
      {
        name: 'ejecutar_accion_telefono',
        description:
          'Controla el iPhone ejecutando una acción real: llamar, facetime, whatsapp, telegram, sms, correo, mapa, google_maps, waze, spotify, apple_music, youtube, instagram, tiktok, uber, calendario, ajustes, abrir_url o atajo_ios (para linterna, alarmas, Wi-Fi, Bluetooth, brillo, volumen, recordatorios, domótica y cualquier Atajo de Apple).',
        parameters: {
          type: 'OBJECT',
          properties: {
            tipo: {
              type: 'STRING',
              description:
                'llamar | facetime | whatsapp | telegram | sms | correo | mapa | google_maps | waze | spotify | apple_music | youtube | instagram | tiktok | uber | calendario | ajustes | abrir_url | atajo_ios',
            },
            destino: {
              type: 'STRING',
              description: 'Teléfono, dirección, email, búsqueda, usuario, URL o nombre exacto del Atajo de Apple.',
            },
            mensaje: { type: 'STRING', description: 'Texto del mensaje o parámetro para el Atajo.' },
            asunto: { type: 'STRING', description: 'Asunto (solo correo).' },
          },
          required: ['tipo', 'destino'],
        },
      },
      {
        name: 'cambiar_perfil_voz',
        description:
          'Cambia inmediatamente tu propia voz, tu nombre o tu personalidad base cuando el usuario te lo pida hablando. Voces disponibles: Aoede, Kore (femeninas), Puck, Charon, Fenrir (masculinas).',
        parameters: {
          type: 'OBJECT',
          properties: {
            voz: {
              type: 'STRING',
              description: 'Nombre de la voz: Aoede | Kore | Puck | Charon | Fenrir',
            },
            nombre: { type: 'STRING', description: 'Nuevo nombre para ti si el usuario quiere renombrarte.' },
            personalidad: { type: 'STRING', description: 'Nueva personalidad base si el usuario quiere cambiarla.' },
          },
        },
      },
      {
        name: 'modificar_mi_codigo',
        description:
          'Auto-modifica tu propio código fuente en GitHub cuando el usuario te pida cambiar tu interfaz, colores, pantallas o agregar nuevas funciones avanzadas, y dispara una nueva compilación del .ipa.',
        parameters: {
          type: 'OBJECT',
          properties: {
            archivo: {
              type: 'STRING',
              description:
                'Ruta del archivo en el repo (ej. mobile/src/components/VoiceOrb.tsx, mobile/src/screens/VoiceScreen.tsx, mobile/src/services/phoneActions.ts).',
            },
            instruccion: {
              type: 'STRING',
              description: 'Descripción exacta del cambio de código que debes programar.',
            },
          },
          required: ['archivo', 'instruccion'],
        },
      },
    ],
  },
];

export class VoiceClient {
  private callbacks: VoiceClientCallbacks;
  private ws: WebSocket | null = null;
  private recorder: AudioRecorder | null = null;
  private player: AudioPlayer | null = null;
  private meterTimer: ReturnType<typeof setInterval> | null = null;

  private apiKey = '';
  private githubToken = '';
  private handsFreeMode = true;
  private vadThresholdDb = -34;
  private active = false;
  private status: VoiceStatus = 'idle';

  private outputAudioChunks: Uint8Array[] = [];
  private turnsSinceAutoMemory = 0;
  private hasSpoken = false;
  private lastSpeechAt = 0;
  private turnStartedAt = 0;
  private isFinishingTurn = false;

  constructor(callbacks: VoiceClientCallbacks) {
    this.callbacks = callbacks;
  }

  configure(
    apiKey: string,
    handsFreeMode: boolean,
    vadThresholdDb: number,
    githubToken = ''
  ): void {
    this.apiKey = apiKey.trim();
    this.githubToken = githubToken.trim();
    this.handsFreeMode = handsFreeMode;
    this.vadThresholdDb = vadThresholdDb;
  }

  getStatus(): VoiceStatus {
    return this.status;
  }

  private setStatus(next: VoiceStatus, detail?: string): void {
    this.status = next;
    this.callbacks.onStatusChange(next, detail);
  }

  async startSession(): Promise<void> {
    if (this.active && this.ws?.readyState === WebSocket.OPEN) {
      if (this.status === 'speaking') {
        await this.interrupt();
      } else if (this.status !== 'listening') {
        await this.startListening();
      }
      return;
    }

    if (!this.apiKey) {
      this.setStatus('error', 'Agrega tu API Key de Gemini en la pestaña Ajustes.');
      return;
    }

    const perm = await requestRecordingPermissionsAsync();
    if (!perm.granted) {
      this.setStatus('error', 'Activa el permiso de micrófono en Ajustes del iPhone.');
      return;
    }

    this.active = true;
    this.outputAudioChunks = [];
    this.setStatus('connecting', 'Conectando directo con Gemini Live...');

    const brain = await loadLocalBrain();
    this.callbacks.onAssistantName?.(brain.profile.name);

    const wsUrl = `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=${encodeURIComponent(
      this.apiKey
    )}`;
    const ws = new WebSocket(wsUrl);
    this.ws = ws;

    ws.onopen = () => {
      const setupMsg = {
        setup: {
          model: GEMINI_LIVE_MODEL,
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName: brain.profile.voiceName || 'Aoede',
                },
              },
            },
          },
          systemInstruction: {
            parts: [{ text: buildLocalSystemInstruction(brain) }],
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          tools: LIVE_TOOLS,
        },
      };
      ws.send(JSON.stringify(setupMsg));
    };

    ws.onmessage = (event) => {
      void this.handleRawMessage(event.data);
    };

    ws.onerror = () => {
      if (this.active) {
        this.setStatus(
          'error',
          'No se pudo conectar con Gemini Live API. Revisa tu conexión a internet y tu API Key.'
        );
      }
    };

    ws.onclose = (ev) => {
      if (this.active) {
        this.active = false;
        void this.stopRecordingInternal();
        const reason = ev?.reason ? ` (${ev.code}: ${ev.reason.slice(0, 80)})` : '';
        this.setStatus('idle', `Sesión finalizada${reason}`);
      }
    };
  }

  async stopSession(): Promise<void> {
    this.active = false;
    this.outputAudioChunks = [];
    await this.stopRecordingInternal();
    this.stopPlaybackInternal();
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.callbacks.onMeterLevel(0);
    this.setStatus('idle');
    // Extraer memorias importantes en segundo plano al cerrar la sesión
    if (this.apiKey && this.turnsSinceAutoMemory > 0) {
      this.turnsSinceAutoMemory = 0;
      void autoExtractMemories(this.apiKey).then((count) => {
        if (count > 0) {
          this.callbacks.onBrainEvent(
            'Memoria automática',
            `Guardé ${count} dato(s) importante(s) de nuestra charla`
          );
        }
      });
    }
  }

  async interrupt(): Promise<void> {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    this.outputAudioChunks = [];
    this.stopPlaybackInternal();
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          clientContent: {
            turns: [{ role: 'user', parts: [{ text: '' }] }],
            turnComplete: true,
          },
        })
      );
    }
    if (this.active) {
      await this.startListening();
    }
  }

  async finishManualTurn(): Promise<void> {
    if (this.status === 'listening') {
      await this.finalizeAndSendTurn();
    }
  }

  sendText(text: string): void {
    const trimmed = text.trim();
    if (!trimmed) return;
    if (this.ws?.readyState === WebSocket.OPEN) {
      void this.stopRecordingInternal();
      this.callbacks.onTranscript('user', trimmed);
      this.setStatus('thinking', 'Pensando...');
      this.ws.send(
        JSON.stringify({
          realtimeInput: { text: trimmed },
        })
      );
    }
  }

  sendImageFrame(base64Jpeg: string, prompt?: string): void {
    const clean = base64Jpeg.replace(/^data:image\/[a-z]+;base64,/i, '').trim();
    if (!clean) return;
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          realtimeInput: {
            video: {
              mimeType: 'image/jpeg',
              data: clean,
            },
          },
        })
      );
      this.callbacks.onTranscript('system', '👁️ Captura enviada a Aura — pregúntale lo que quieras');
      if (prompt) {
        this.ws.send(JSON.stringify({ realtimeInput: { text: prompt } }));
      }
    }
  }

  private async handleRawMessage(rawData: unknown): Promise<void> {
    let text = '';
    if (typeof rawData === 'string') {
      text = rawData;
    } else if (rawData instanceof ArrayBuffer) {
      text = new TextDecoder().decode(new Uint8Array(rawData));
    } else if (rawData && typeof (rawData as Blob).text === 'function') {
      text = await (rawData as Blob).text();
    } else {
      return;
    }

    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(text) as Record<string, unknown>;
    } catch {
      return;
    }

    // 1. Setup completo -> empezar a escuchar
    if (msg.setupComplete) {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      if (this.active) {
        await this.startListening();
      }
      return;
    }

    // 2. Llamadas a herramientas ejecutadas 100% localmente en el iPhone
    const toolCall = msg.toolCall as
      | { functionCalls?: Array<{ id?: string; name?: string; args?: Record<string, unknown> }> }
      | undefined;
    if (toolCall?.functionCalls && toolCall.functionCalls.length > 0) {
      const functionResponses = [];
      for (const call of toolCall.functionCalls) {
        const name = call.name ?? '';
        const args = call.args ?? {};
        const response = await this.executeLocalTool(name, args);
        functionResponses.push({
          id: call.id,
          name,
          response,
        });
      }
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ toolResponse: { functionResponses } }));
      }
    }

    // 3. Contenido de voz y transcripciones
    const serverContent = msg.serverContent as
      | {
          interrupted?: boolean;
          turnComplete?: boolean;
          inputTranscription?: { text?: string };
          outputTranscription?: { text?: string };
          modelTurn?: { parts?: Array<{ inlineData?: { data?: string } }> };
        }
      | undefined;

    if (!serverContent) return;

    if (serverContent.interrupted) {
      this.outputAudioChunks = [];
      this.stopPlaybackInternal();
      return;
    }

    if (serverContent.inputTranscription?.text) {
      this.callbacks.onTranscript('user', serverContent.inputTranscription.text);
      void appendConversationTurn('user', serverContent.inputTranscription.text);
    }

    if (serverContent.outputTranscription?.text) {
      this.callbacks.onTranscript('assistant', serverContent.outputTranscription.text);
      void appendConversationTurn('assistant', serverContent.outputTranscription.text);
    }

    if (serverContent.modelTurn?.parts) {
      for (const part of serverContent.modelTurn.parts) {
        if (part.inlineData?.data) {
          this.outputAudioChunks.push(base64ToBytes(part.inlineData.data));
        }
      }
    }

    if (serverContent.turnComplete) {
      this.turnsSinceAutoMemory++;
      if (this.turnsSinceAutoMemory >= 4 && this.apiKey) {
        this.turnsSinceAutoMemory = 0;
        void autoExtractMemories(this.apiKey).then((count) => {
          if (count > 0) {
            this.callbacks.onBrainEvent(
              'Memoria automática',
              `Guardé ${count} dato(s) nuevo(s) en tu memoria`
            );
          }
        });
      }
      if (this.outputAudioChunks.length > 0) {
        const pcm = concatBytes(this.outputAudioChunks);
        this.outputAudioChunks = [];
        const wavBytes = wrapPcmAsWav(pcm, 24000, 1, 16);
        await this.playWavBase64(bytesToBase64(wavBytes));
      } else if (this.status === 'thinking' && this.active && this.handsFreeMode) {
        await this.startListening();
      }
    }
  }

  private async executeLocalTool(
    name: string,
    args: Record<string, unknown>
  ): Promise<Record<string, unknown>> {
    try {
      if (name === 'pensar_profundo') {
        const pregunta = String(args.pregunta ?? '').trim();
        const contexto = args.contexto ? String(args.contexto) : undefined;
        this.callbacks.onTranscript('system', '🧠 Analizando en profundidad...');
        const analisis = await deepThinkWithAI(this.apiKey, pregunta, contexto);
        return { ok: true, analisis };
      }

      if (name === 'guardar_regla') {
        const { item } = await addLocalRule(
          String(args.regla ?? ''),
          String(args.categoria ?? 'general')
        );
        this.callbacks.onBrainEvent('Cerebro actualizado', `Regla guardada: "${item.rule}"`);
        this.callbacks.onTranscript('system', `🧠 Nueva regla: ${item.rule}`);
        return { ok: true, id: item.id, mensaje: 'Regla guardada localmente en el iPhone.' };
      }

      if (name === 'guardar_memoria') {
        const { item } = await addLocalMemory(
          String(args.hecho ?? ''),
          String(args.categoria ?? 'personal')
        );
        this.callbacks.onBrainEvent('Memoria guardada', item.fact);
        this.callbacks.onTranscript('system', `🧠 Memoria: ${item.fact}`);
        return { ok: true, id: item.id, mensaje: 'Memoria guardada localmente en el iPhone.' };
      }

      if (name === 'crear_habilidad') {
        const { item } = await addLocalSkill(
          String(args.nombre ?? 'Habilidad'),
          String(args.disparador ?? ''),
          String(args.pasos ?? '')
        );
        this.callbacks.onBrainEvent('Habilidad aprendida', item.name);
        this.callbacks.onTranscript('system', `⚡ Habilidad: ${item.name}`);
        return { ok: true, id: item.id, mensaje: 'Habilidad guardada localmente en el iPhone.' };
      }

      if (name === 'estudiar_tema') {
        const tema = String(args.tema ?? '').trim();
        const enfoque = args.enfoque ? String(args.enfoque) : undefined;
        if (!tema) return { ok: false, error: 'Falta el tema.' };

        this.callbacks.onBrainEvent('Estudiando tema...', `Guardando conocimiento sobre "${tema}"`);
        this.callbacks.onTranscript('system', `📚 Estudiando "${tema}"...`);

        void studyTopicLocally(this.apiKey, tema, enfoque)
          .then(({ item }) => {
            this.callbacks.onBrainEvent(
              'Conocimiento guardado',
              `"${item.topic}" (${item.sections.length} secciones en tu iPhone)`
            );
            this.callbacks.onTranscript(
              'system',
              `✅ Conocimiento almacenado en tu iPhone: "${item.topic}" (${item.sections.length} secciones)`
            );
          })
          .catch((err) => {
            this.callbacks.onTranscript(
              'system',
              `⚠️ Error estudiando "${tema}": ${err instanceof Error ? err.message : String(err)}`
            );
          });

        return {
          ok: true,
          estado: 'estudiando_en_segundo_plano',
          mensaje: `Estoy investigando y guardando todo sobre "${tema}" directamente en la biblioteca local de tu iPhone.`,
        };
      }

      if (name === 'consultar_conocimiento') {
        const hits = await queryLocalKnowledge(
          String(args.consulta ?? ''),
          args.tema ? String(args.tema) : undefined
        );
        if (hits.length === 0) {
          return {
            ok: true,
            encontrados: 0,
            mensaje: 'No encontré secciones sobre eso en la biblioteca local.',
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
        const action: PhoneActionPayload = {
          tipo: String(args.tipo ?? 'abrir_url') as PhoneActionPayload['tipo'],
          destino: String(args.destino ?? ''),
          mensaje: args.mensaje ? String(args.mensaje) : undefined,
          asunto: args.asunto ? String(args.asunto) : undefined,
        };
        const result = await executePhoneAction(action);
        this.callbacks.onTranscript('system', `📱 ${result.label}`);
        return { ok: result.ok, mensaje: result.label };
      }

      if (name === 'cambiar_perfil_voz') {
        const patch: { voiceName?: string; name?: string; basePersonality?: string } = {};
        if (args.voz) patch.voiceName = String(args.voz).trim();
        if (args.nombre) patch.name = String(args.nombre).trim();
        if (args.personalidad) patch.basePersonality = String(args.personalidad).trim();

        const updated = await updateLocalProfile(patch);
        this.callbacks.onAssistantName?.(updated.profile.name);
        this.callbacks.onBrainEvent(
          'Auto-ajuste aplicado',
          `Voz: ${updated.profile.voiceName} • Nombre: ${updated.profile.name}`
        );
        this.callbacks.onTranscript(
          'system',
          `🎙️ Voz/perfil actualizado (${updated.profile.voiceName}). Reconectando...`
        );

        // Reconecta la sesión en 1.5s para que el cambio de voz surta efecto inmediato
        setTimeout(() => {
          if (this.active) {
            void this.stopSession().then(() => this.startSession());
          }
        }, 1800);

        return {
          ok: true,
          mensaje: `Listo, cambié a voz ${updated.profile.voiceName} (${updated.profile.name}). En un segundo reconecto con mi nueva voz.`,
        };
      }

      if (name === 'modificar_mi_codigo') {
        const archivo = String(args.archivo ?? '').trim();
        const instruccion = String(args.instruccion ?? '').trim();
        if (!archivo || !instruccion) {
          return { ok: false, error: 'Falta indicar archivo e instrucción.' };
        }
        this.callbacks.onBrainEvent('Auto-modificando código...', `${archivo}`);
        this.callbacks.onTranscript('system', `🛠️ Editando mi propio código: ${archivo}...`);

        const result = await selfModifyCodeOnGitHub({
          geminiApiKey: this.apiKey,
          githubToken: this.githubToken,
          filePath: archivo,
          instruction: instruccion,
        });
        this.callbacks.onTranscript('system', `${result.ok ? '✅' : '⚠️'} ${result.message}`);
        return result;
      }

      return { ok: false, error: `Herramienta desconocida: ${name}` };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : 'Error ejecutando herramienta',
      };
    }
  }

  private async startListening(): Promise<void> {
    if (!this.active) return;
    this.stopPlaybackInternal();
    await this.stopRecordingInternal();

    try {
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
        shouldPlayInBackground: true,
      });

      const recorder = new AudioModule.AudioRecorder(RECORDING_OPTIONS);
      await recorder.prepareToRecordAsync(RECORDING_OPTIONS);

      this.hasSpoken = false;
      this.lastSpeechAt = 0;
      this.turnStartedAt = Date.now();
      this.isFinishingTurn = false;

      recorder.record();
      this.recorder = recorder;
      this.setStatus('listening', 'Escuchando...');

      this.meterTimer = setInterval(() => {
        if (!this.recorder || this.isFinishingTurn) return;
        const st = this.recorder.getStatus();
        if (!st.isRecording) return;

        const metering = typeof st.metering === 'number' ? st.metering : -60;
        const normalized = Math.max(0, Math.min(1, (metering + 55) / 45));
        this.callbacks.onMeterLevel(normalized);

        if (!this.handsFreeMode) return;

        const now = Date.now();
        if (metering > this.vadThresholdDb) {
          this.hasSpoken = true;
          this.lastSpeechAt = now;
        } else if (this.hasSpoken && now - this.lastSpeechAt > 1100) {
          void this.finalizeAndSendTurn();
        }

        if (this.hasSpoken && now - this.turnStartedAt > 25000) {
          void this.finalizeAndSendTurn();
        }
      }, 120);
    } catch (error) {
      this.setStatus(
        'error',
        `No se pudo iniciar el micrófono: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  private async finalizeAndSendTurn(): Promise<void> {
    if (this.isFinishingTurn || !this.recorder) return;
    this.isFinishingTurn = true;
    this.clearMeterTimer();

    const rec = this.recorder;
    this.recorder = null;
    this.callbacks.onMeterLevel(0);

    try {
      await rec.stop();
      const uri = rec.uri;
      if (!uri) {
        if (this.active && this.handsFreeMode) await this.startListening();
        return;
      }

      const file = new File(uri);
      const base64Wav = await file.base64();
      try {
        file.delete();
      } catch {
        // ignore
      }

      if (this.ws?.readyState === WebSocket.OPEN && base64Wav.length > 200) {
        this.setStatus('thinking', 'Pensando...');
        const wavBytes = base64ToBytes(base64Wav);
        const pcm = stripWavHeader(wavBytes);
        const CHUNK_SIZE = 16000;
        for (let offset = 0; offset < pcm.length; offset += CHUNK_SIZE) {
          const slice = pcm.subarray(offset, offset + CHUNK_SIZE);
          this.ws.send(
            JSON.stringify({
              realtimeInput: {
                audio: {
                  mimeType: 'audio/pcm;rate=16000',
                  data: bytesToBase64(slice),
                },
              },
            })
          );
        }
        this.ws.send(JSON.stringify({ realtimeInput: { audioStreamEnd: true } }));
      } else if (this.active && this.handsFreeMode) {
        await this.startListening();
      }
    } catch {
      if (this.active && this.handsFreeMode) {
        await this.startListening();
      }
    } finally {
      this.isFinishingTurn = false;
    }
  }

  private async playWavBase64(base64Wav: string): Promise<void> {
    await this.stopRecordingInternal();
    this.stopPlaybackInternal();

    try {
      await setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
        shouldPlayInBackground: true,
      });

      const file = new File(Paths.cache, `aura-reply-${Date.now()}.wav`);
      file.write(base64Wav, { encoding: 'base64' });

      const player = createAudioPlayer({ uri: file.uri });
      this.player = player;
      this.setStatus('speaking', 'Hablando... (toca para interrumpir)');

      player.addListener('playbackStatusUpdate', (st) => {
        if (st.didJustFinish) {
          this.stopPlaybackInternal();
          try {
            file.delete();
          } catch {
            // ignore
          }
          if (this.active && this.handsFreeMode) {
            void this.startListening();
          } else if (this.active) {
            this.setStatus('idle', 'Toca el orbe para hablar');
          }
        }
      });

      player.play();
    } catch (error) {
      this.setStatus(
        'error',
        `Error reproduciendo voz: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  private clearMeterTimer(): void {
    if (this.meterTimer) {
      clearInterval(this.meterTimer);
      this.meterTimer = null;
    }
  }

  private async stopRecordingInternal(): Promise<void> {
    this.clearMeterTimer();
    if (!this.recorder) return;
    const rec = this.recorder;
    this.recorder = null;
    try {
      await rec.stop();
    } catch {
      // ignore
    }
  }

  private stopPlaybackInternal(): void {
    if (!this.player) return;
    const pl = this.player;
    this.player = null;
    try {
      pl.pause();
      pl.remove();
    } catch {
      // ignore
    }
  }
}
