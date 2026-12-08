import * as Speech from 'expo-speech';
import {
  addLocalMemory,
  addLocalRule,
  loadLocalBrain,
  queryLocalKnowledge,
} from './localBrain';
import { executePhoneAction } from './phoneActions';

export interface OfflineReply {
  text: string;
  systemNote?: string;
  brainUpdated?: boolean;
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

/**
 * Habla en voz alta usando el motor neuronal nativo de iOS (100% offline).
 */
export function speakOffline(text: string, onDone?: () => void): void {
  Speech.stop();
  Speech.speak(text, {
    language: 'es-ES',
    pitch: 1.0,
    rate: 1.02,
    onDone,
    onStopped: onDone,
    onError: onDone,
  });
}

export function stopOfflineSpeech(): void {
  Speech.stop();
}

/**
 * Motor local 100% offline dentro del iPhone:
 * 1. Control del teléfono sin internet (llamadas, SMS, Atajos de Apple, apps).
 * 2. Automejora offline (guardar recuerdos y reglas en el Cerebro local).
 * 3. Consulta inteligente (RAG local) sobre tu Biblioteca de Conocimiento (ej. La Biblia),
 *    memorias, reglas y habilidades guardadas en el teléfono.
 * 4. Fecha, hora y comandos rápidos sin conexión.
 */
export async function processOfflineInput(input: string): Promise<OfflineReply> {
  const raw = input.trim();
  const q = normalize(raw);

  // 1. Fecha y hora local
  if (/\b(que hora es|dime la hora|hora actual)\b/.test(q)) {
    const hora = new Date().toLocaleTimeString('es-ES', {
      hour: '2-digit',
      minute: '2-digit',
    });
    return { text: `Son las ${hora}.` };
  }

  if (/\b(que dia es|que fecha es|fecha de hoy)\b/.test(q)) {
    const fecha = new Date().toLocaleDateString('es-ES', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    return { text: `Hoy es ${fecha}.` };
  }

  // 2. Automejora offline: guardar regla
  const ruleMatch = raw.match(/^(?:nueva regla|aprende esta regla|a partir de ahora|regla)[:\s]+(.+)/i);
  if (ruleMatch?.[1]) {
    const { item } = await addLocalRule(ruleMatch[1].trim(), 'offline');
    return {
      text: `Perfecto, guardé esa nueva regla en tu iPhone aunque estemos sin internet.`,
      systemNote: `🧠 Regla guardada offline: "${item.rule}"`,
      brainUpdated: true,
    };
  }

  // 3. Automejora offline: guardar memoria
  const memMatch = raw.match(/^(?:recuerda que|guarda en memoria|memoriza que|anota que)[:\s]+(.+)/i);
  if (memMatch?.[1]) {
    const { item } = await addLocalMemory(memMatch[1].trim(), 'offline');
    return {
      text: `Listo, ya lo guardé en tu memoria local del iPhone.`,
      systemNote: `🧠 Memoria guardada offline: "${item.fact}"`,
      brainUpdated: true,
    };
  }

  // 4. Control del iPhone sin internet
  const callMatch = raw.match(/^(?:llama a|llamar a|marca a)\s+(.+)/i);
  if (callMatch?.[1]) {
    const target = callMatch[1].trim();
    const res = await executePhoneAction({ tipo: 'llamar', destino: target });
    return {
      text: res.ok ? `Llamando a ${target}.` : `No pude iniciar la llamada a ${target}.`,
      systemNote: `📱 ${res.label}`,
    };
  }

  const shortcutMatch = raw.match(/(?:ejecuta|corre|abre|activa)\s+(?:el\s+|mi\s+)?atajo\s+(?:de\s+|llamado\s+)?["']?([^"']+)["']?/i);
  if (shortcutMatch?.[1]) {
    const name = shortcutMatch[1].trim();
    const res = await executePhoneAction({ tipo: 'atajo_ios', destino: name });
    return {
      text: `Ejecutando tu atajo ${name}.`,
      systemNote: `📱 ${res.label}`,
    };
  }

  const smsMatch = raw.match(/(?:manda|envia)\s+(?:un\s+)?sms\s+a\s+([\d+\s-]+)(?:[:,\s]+(.+))?/i);
  if (smsMatch?.[1]) {
    const res = await executePhoneAction({
      tipo: 'sms',
      destino: smsMatch[1].trim(),
      mensaje: smsMatch[2]?.trim(),
    });
    return {
      text: `Preparando tu mensaje SMS.`,
      systemNote: `📱 ${res.label}`,
    };
  }

  // 5. Revisar si coincide con alguna Habilidad aprendida
  const brain = await loadLocalBrain();
  for (const skill of brain.skills) {
    if (skill.trigger && q.includes(normalize(skill.trigger))) {
      return {
        text: `Activando habilidad ${skill.name}: ${skill.steps}`,
        systemNote: `⚡ Habilidad offline: ${skill.name}`,
      };
    }
  }

  // 6. Buscar en la Biblioteca de Conocimiento local (ej. La Biblia, apuntes)
  const knowledgeHits = await queryLocalKnowledge(raw);
  if (knowledgeHits.length > 0) {
    const best = knowledgeHits[0];
    const second = knowledgeHits[1];
    const answer = second
      ? `Según lo que tengo guardado sobre ${best.topic} (${best.sectionTitle}): ${best.content}\n\nTambién encontré en ${second.sectionTitle}: ${second.content}`
      : `Según mi biblioteca sobre ${best.topic} (${best.sectionTitle}): ${best.content}`;
    return {
      text: answer,
      systemNote: `📚 Respuesta offline desde "${best.topic}"`,
    };
  }

  // 7. Buscar en memorias personales guardadas
  const tokens = q.split(/\s+/).filter((w) => w.length >= 4);
  const memHit = brain.memories.find((m) =>
    tokens.some((t) => normalize(m.fact).includes(t))
  );
  if (memHit) {
    return {
      text: `En tu memoria local tengo guardado: ${memHit.fact}`,
      systemNote: `🧠 Recuperado de memoria offline`,
    };
  }

  // 8. Respuesta orientativa cuando no hay internet ni coincidencia en biblioteca
  const topicsList =
    brain.knowledge.length > 0
      ? `Temas disponibles offline: ${brain.knowledge.map((k) => k.topic).join(', ')}.`
      : 'Aún no has guardado temas en tu Biblioteca para consulta offline.';

  return {
    text: `Estoy en modo offline en tu iPhone. ${topicsList} También puedo llamar, ejecutar tus Atajos de Apple, decirte la hora o guardar reglas y recuerdos nuevos diciendo "Recuerda que..." o "Nueva regla: ...".`,
  };
}
