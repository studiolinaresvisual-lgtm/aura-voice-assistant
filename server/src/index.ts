import 'dotenv/config';
import http from 'node:http';
import os from 'node:os';
import express from 'express';
import cors from 'cors';
import { WebSocketServer } from 'ws';
import {
  addManualKnowledge,
  addMemory,
  addRule,
  addSkill,
  deleteKnowledge,
  deleteMemory,
  deleteRule,
  deleteSkill,
  loadBrain,
  studyTopicWithAI,
  updateProfile,
} from './brain.js';
import { GeminiLiveBridge } from './geminiLive.js';

const PORT = Number(process.env.PORT ?? 8787);
const GEMINI_API_KEY = process.env.GEMINI_API_KEY ?? '';
const GEMINI_LIVE_MODEL = process.env.GEMINI_LIVE_MODEL ?? 'gemini-3.8-live';

const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' }));

function getLocalLanIp(): string {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name] ?? []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return '127.0.0.1';
}

// Health check
app.get('/api/health', (_req, res) => {
  const brain = loadBrain();
  res.json({
    ok: true,
    hasApiKey: Boolean(GEMINI_API_KEY && GEMINI_API_KEY !== 'TU_API_KEY_DE_GEMINI_AQUI'),
    model: GEMINI_LIVE_MODEL,
    assistantName: brain.profile.name,
    lanIp: getLocalLanIp(),
    port: PORT,
  });
});

// Leer todo el cerebro
app.get('/api/brain', (_req, res) => {
  res.json(loadBrain());
});

// Actualizar perfil (nombre, voz, personalidad)
app.put('/api/brain/profile', (req, res) => {
  const brain = updateProfile(req.body ?? {});
  res.json(brain);
});

// Reglas de comportamiento
app.post('/api/brain/rules', (req, res) => {
  const { rule, category } = req.body ?? {};
  if (!rule || typeof rule !== 'string') {
    res.status(400).json({ error: 'El campo "rule" es obligatorio.' });
    return;
  }
  const { brain } = addRule(rule, category);
  res.json(brain);
});

app.delete('/api/brain/rules/:id', (req, res) => {
  res.json(deleteRule(req.params.id));
});

// Memorias
app.post('/api/brain/memories', (req, res) => {
  const { fact, category } = req.body ?? {};
  if (!fact || typeof fact !== 'string') {
    res.status(400).json({ error: 'El campo "fact" es obligatorio.' });
    return;
  }
  const { brain } = addMemory(fact, category);
  res.json(brain);
});

app.delete('/api/brain/memories/:id', (req, res) => {
  res.json(deleteMemory(req.params.id));
});

// Habilidades
app.post('/api/brain/skills', (req, res) => {
  const { name, trigger, steps } = req.body ?? {};
  if (!name || !steps) {
    res.status(400).json({ error: 'Los campos "name" y "steps" son obligatorios.' });
    return;
  }
  const { brain } = addSkill(name, trigger ?? '', steps);
  res.json(brain);
});

app.delete('/api/brain/skills/:id', (req, res) => {
  res.json(deleteSkill(req.params.id));
});

// Biblioteca de Conocimiento (estudiar con IA o cargar texto manual)
app.post('/api/brain/knowledge/study', async (req, res) => {
  const { topic, focus } = req.body ?? {};
  if (!topic || typeof topic !== 'string') {
    res.status(400).json({ error: 'El campo "topic" es obligatorio.' });
    return;
  }
  if (!GEMINI_API_KEY || GEMINI_API_KEY === 'TU_API_KEY_DE_GEMINI_AQUI') {
    res.status(400).json({ error: 'Configura GEMINI_API_KEY en server/.env primero.' });
    return;
  }
  try {
    const { item, brain } = await studyTopicWithAI(GEMINI_API_KEY, topic, focus);
    res.json({ item, brain });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'No se pudo estudiar el tema.',
    });
  }
});

app.post('/api/brain/knowledge/manual', (req, res) => {
  const { topic, content, summary } = req.body ?? {};
  if (!topic || !content) {
    res.status(400).json({ error: 'Los campos "topic" y "content" son obligatorios.' });
    return;
  }
  const { brain } = addManualKnowledge(topic, content, summary);
  res.json(brain);
});

app.delete('/api/brain/knowledge/:id', (req, res) => {
  res.json(deleteKnowledge(req.params.id));
});

// Servidor HTTP + WebSocket para voz en tiempo real
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws) => {
  if (!GEMINI_API_KEY || GEMINI_API_KEY === 'TU_API_KEY_DE_GEMINI_AQUI') {
    ws.send(
      JSON.stringify({
        type: 'error',
        message: 'Falta GEMINI_API_KEY en server/.env. Obtén tu clave en aistudio.google.com/apikey.',
      })
    );
    ws.close();
    return;
  }

  const bridge = new GeminiLiveBridge(ws, GEMINI_API_KEY, GEMINI_LIVE_MODEL);
  void bridge.connect();

  ws.on('message', (data) => {
    void bridge.handleClientMessage(data.toString());
  });

  ws.on('close', () => {
    bridge.close();
  });
});

server.listen(PORT, '0.0.0.0', () => {
  const lanIp = getLocalLanIp();
  console.log(`\n✨ Aura Voice Server corriendo!`);
  console.log(`   Local:   http://localhost:${PORT}`);
  console.log(`   iPhone:  http://${lanIp}:${PORT}`);
  console.log(`   Modelo:  ${GEMINI_LIVE_MODEL}`);
  console.log(
    `   API Key: ${GEMINI_API_KEY && GEMINI_API_KEY !== 'TU_API_KEY_DE_GEMINI_AQUI' ? 'Configurada ✓' : 'PENDIENTE (crea server/.env)'}\n`
  );
});
