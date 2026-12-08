import type { AssistantProfile, BrainState } from '../types';

function cleanBase(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

export async function checkServerHealth(serverUrl: string): Promise<{
  ok: boolean;
  hasApiKey: boolean;
  model: string;
  assistantName: string;
  lanIp: string;
}> {
  const res = await fetch(`${cleanBase(serverUrl)}/api/health`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function fetchBrain(serverUrl: string): Promise<BrainState> {
  const res = await fetch(`${cleanBase(serverUrl)}/api/brain`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function updateBrainProfile(
  serverUrl: string,
  patch: Partial<AssistantProfile>
): Promise<BrainState> {
  const res = await fetch(`${cleanBase(serverUrl)}/api/brain/profile`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function createRule(
  serverUrl: string,
  rule: string,
  category = 'general'
): Promise<BrainState> {
  const res = await fetch(`${cleanBase(serverUrl)}/api/brain/rules`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rule, category }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function removeRule(serverUrl: string, id: string): Promise<BrainState> {
  const res = await fetch(`${cleanBase(serverUrl)}/api/brain/rules/${id}`, { method: 'DELETE' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function createMemory(
  serverUrl: string,
  fact: string,
  category = 'personal'
): Promise<BrainState> {
  const res = await fetch(`${cleanBase(serverUrl)}/api/brain/memories`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fact, category }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function removeMemory(serverUrl: string, id: string): Promise<BrainState> {
  const res = await fetch(`${cleanBase(serverUrl)}/api/brain/memories/${id}`, { method: 'DELETE' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function removeSkill(serverUrl: string, id: string): Promise<BrainState> {
  const res = await fetch(`${cleanBase(serverUrl)}/api/brain/skills/${id}`, { method: 'DELETE' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function studyTopic(
  serverUrl: string,
  topic: string,
  focus?: string
): Promise<{ brain: BrainState }> {
  const res = await fetch(`${cleanBase(serverUrl)}/api/brain/knowledge/study`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ topic, focus }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  return res.json();
}

export async function addManualKnowledge(
  serverUrl: string,
  topic: string,
  content: string
): Promise<BrainState> {
  const res = await fetch(`${cleanBase(serverUrl)}/api/brain/knowledge/manual`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ topic, content }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function removeKnowledge(serverUrl: string, id: string): Promise<BrainState> {
  const res = await fetch(`${cleanBase(serverUrl)}/api/brain/knowledge/${id}`, { method: 'DELETE' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}
