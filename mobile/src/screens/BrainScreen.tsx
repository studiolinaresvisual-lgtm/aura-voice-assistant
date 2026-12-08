import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  addLocalManualKnowledge,
  addLocalMemory,
  addLocalRule,
  deleteLocalKnowledge,
  deleteLocalMemory,
  deleteLocalRule,
  deleteLocalSkill,
  loadLocalBrain,
  queryLocalKnowledge,
  studyTopicLocally,
} from '../services/localBrain';
import type { BrainState } from '../types';

interface BrainScreenProps {
  apiKey: string;
  refreshSignal: number;
}

type SectionTab = 'knowledge' | 'rules' | 'memories' | 'skills';

export const BrainScreen: React.FC<BrainScreenProps> = ({ apiKey, refreshSignal }) => {
  const [brain, setBrain] = useState<BrainState | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<SectionTab>('knowledge');

  const [topicInput, setTopicInput] = useState('');
  const [manualText, setManualText] = useState('');
  const [searchOffline, setSearchOffline] = useState('');
  const [offlineResults, setOfflineResults] = useState<
    Array<{ topic: string; sectionTitle: string; content: string }>
  >([]);
  const [studying, setStudying] = useState(false);
  const [ruleInput, setRuleInput] = useState('');
  const [memoryInput, setMemoryInput] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setBrain(await loadLocalBrain());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, refreshSignal]);

  const handleStudyTopic = async () => {
    const clean = topicInput.trim();
    if (!clean) return;
    if (!apiKey.trim()) {
      Alert.alert('Falta API Key', 'Agrega tu clave de Gemini en Ajustes.');
      return;
    }
    setStudying(true);
    try {
      const { brain: updated } = await studyTopicLocally(apiKey, clean);
      setBrain(updated);
      setTopicInput('');
      Alert.alert(
        '¡Guardado en tu iPhone!',
        `Aura estudió "${clean}" y almacenó ese conocimiento en tu teléfono (disponible incluso offline).`
      );
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'No se pudo estudiar el tema');
    } finally {
      setStudying(false);
    }
  };

  const handleAddManualKnowledge = async () => {
    const cleanTopic = topicInput.trim();
    const cleanContent = manualText.trim();
    if (!cleanTopic || !cleanContent) {
      Alert.alert('Faltan datos', 'Escribe un título y el texto que quieres guardar.');
      return;
    }
    const { brain: updated } = await addLocalManualKnowledge(cleanTopic, cleanContent);
    setBrain(updated);
    setTopicInput('');
    setManualText('');
  };

  const handleSearchOffline = async (q: string) => {
    setSearchOffline(q);
    if (!q.trim()) {
      setOfflineResults([]);
      return;
    }
    setOfflineResults(await queryLocalKnowledge(q));
  };

  const handleAddRule = async () => {
    if (!ruleInput.trim()) return;
    const { brain: updated } = await addLocalRule(ruleInput.trim());
    setBrain(updated);
    setRuleInput('');
  };

  const handleAddMemory = async () => {
    if (!memoryInput.trim()) return;
    const { brain: updated } = await addLocalMemory(memoryInput.trim());
    setBrain(updated);
    setMemoryInput('');
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Cerebro local de {brain?.profile.name ?? 'Aura'}</Text>
        <Text style={styles.subtitle}>
          Guardado directamente en tu iPhone (funciona incluso sin internet)
        </Text>
      </View>

      <View style={styles.tabs}>
        {(
          [
            ['knowledge', `Biblioteca (${brain?.knowledge.length ?? 0})`],
            ['rules', `Reglas (${brain?.rules.length ?? 0})`],
            ['memories', `Memoria (${brain?.memories.length ?? 0})`],
            ['skills', `Habilidades (${brain?.skills.length ?? 0})`],
          ] as Array<[SectionTab, string]>
        ).map(([key, label]) => (
          <Pressable
            key={key}
            onPress={() => setActiveTab(key)}
            style={[styles.tabPill, activeTab === key && styles.tabPillActive]}
          >
            <Text style={[styles.tabText, activeTab === key && styles.tabTextActive]}>
              {label}
            </Text>
          </Pressable>
        ))}
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor="#38BDF8" />}
      >
        {activeTab === 'knowledge' && (
          <>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Buscar en tu Biblioteca (funciona offline)</Text>
              <TextInput
                value={searchOffline}
                onChangeText={handleSearchOffline}
                placeholder="Busca en lo que ya guardaste (ej. Salmos, Génesis...)"
                placeholderTextColor="#64748B"
                style={styles.input}
              />
              {offlineResults.map((hit, idx) => (
                <View key={idx} style={styles.hitBox}>
                  <Text style={styles.badge}>
                    {hit.topic} • {hit.sectionTitle}
                  </Text>
                  <Text style={styles.cardBody}>{hit.content}</Text>
                </View>
              ))}
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Llenarla de conocimiento sobre un tema</Text>
              <TextInput
                value={topicInput}
                onChangeText={setTopicInput}
                placeholder="Ej: La Biblia, Finanzas, Historia..."
                placeholderTextColor="#64748B"
                style={styles.input}
              />
              <Pressable
                onPress={handleStudyTopic}
                disabled={studying}
                style={[styles.primaryBtn, studying && styles.btnDisabled]}
              >
                {studying ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons name="sparkles" size={16} color="#FFFFFF" />
                    <Text style={styles.primaryBtnText}>Investigar y guardar en el iPhone</Text>
                  </>
                )}
              </Pressable>

              <Text style={styles.orLabel}>O pega tus propios textos (funciona offline):</Text>
              <TextInput
                value={manualText}
                onChangeText={setManualText}
                placeholder="Pega aquí texto, versículos, documentos o apuntes..."
                placeholderTextColor="#64748B"
                multiline
                numberOfLines={3}
                style={[styles.input, styles.textArea]}
              />
              <Pressable onPress={handleAddManualKnowledge} style={styles.secondaryBtn}>
                <Text style={styles.secondaryBtnText}>Guardar texto localmente</Text>
              </Pressable>
            </View>

            {brain?.knowledge.map((pack) => (
              <View key={pack.id} style={styles.card}>
                <View style={styles.cardHeader}>
                  <Text style={styles.cardTitle}>{pack.topic}</Text>
                  <Pressable onPress={async () => setBrain(await deleteLocalKnowledge(pack.id))}>
                    <Ionicons name="trash-outline" size={18} color="#F87171" />
                  </Pressable>
                </View>
                <Text style={styles.badge}>
                  {pack.sections.length} secciones • {pack.source === 'research' ? 'Estudiado con IA' : 'Manual'}
                </Text>
                <Text style={styles.cardBody}>{pack.summary}</Text>
              </View>
            ))}
          </>
        )}

        {activeTab === 'rules' && (
          <>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Nueva regla de automejora</Text>
              <TextInput
                value={ruleInput}
                onChangeText={setRuleInput}
                placeholder="Ej: Respóndeme siempre de forma breve y directa..."
                placeholderTextColor="#64748B"
                style={styles.input}
              />
              <Pressable onPress={handleAddRule} style={styles.primaryBtn}>
                <Text style={styles.primaryBtnText}>Agregar regla</Text>
              </Pressable>
            </View>

            {brain?.rules.map((r) => (
              <View key={r.id} style={styles.card}>
                <View style={styles.cardHeader}>
                  <Text style={styles.badge}>{r.category.toUpperCase()}</Text>
                  <Pressable onPress={async () => setBrain(await deleteLocalRule(r.id))}>
                    <Ionicons name="trash-outline" size={18} color="#F87171" />
                  </Pressable>
                </View>
                <Text style={styles.cardBody}>{r.rule}</Text>
              </View>
            ))}
          </>
        )}

        {activeTab === 'memories' && (
          <>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Guardar un recuerdo o dato</Text>
              <TextInput
                value={memoryInput}
                onChangeText={setMemoryInput}
                placeholder="Ej: Mi contacto de mamá es +1..., trabajo en..."
                placeholderTextColor="#64748B"
                style={styles.input}
              />
              <Pressable onPress={handleAddMemory} style={styles.primaryBtn}>
                <Text style={styles.primaryBtnText}>Guardar memoria</Text>
              </Pressable>
            </View>

            {brain?.memories.map((m) => (
              <View key={m.id} style={styles.card}>
                <View style={styles.cardHeader}>
                  <Text style={styles.badge}>{m.category.toUpperCase()}</Text>
                  <Pressable onPress={async () => setBrain(await deleteLocalMemory(m.id))}>
                    <Ionicons name="trash-outline" size={18} color="#F87171" />
                  </Pressable>
                </View>
                <Text style={styles.cardBody}>{m.fact}</Text>
              </View>
            ))}
          </>
        )}

        {activeTab === 'skills' && (
          <>
            {brain?.skills.length === 0 && (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Aún no tiene habilidades personalizadas</Text>
                <Text style={styles.cardBody}>
                  Enséñale por voz: "Aura, aprende esta habilidad: cuando te diga modo noche, ejecuta mi atajo de iOS llamado Buenas Noches".
                </Text>
              </View>
            )}
            {brain?.skills.map((s) => (
              <View key={s.id} style={styles.card}>
                <View style={styles.cardHeader}>
                  <Text style={styles.cardTitle}>{s.name}</Text>
                  <Pressable onPress={async () => setBrain(await deleteLocalSkill(s.id))}>
                    <Ionicons name="trash-outline" size={18} color="#F87171" />
                  </Pressable>
                </View>
                <Text style={styles.badge}>Cuando: {s.trigger}</Text>
                <Text style={styles.cardBody}>{s.steps}</Text>
              </View>
            ))}
          </>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#070913' },
  header: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 10 },
  title: { color: '#F8FAFC', fontSize: 24, fontWeight: '700' },
  subtitle: { color: '#64748B', fontSize: 12, marginTop: 2 },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, marginBottom: 10 },
  tabPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 18,
    backgroundColor: '#111827',
    borderWidth: 1,
    borderColor: '#1F2937',
  },
  tabPillActive: { backgroundColor: '#1D4ED8', borderColor: '#3B82F6' },
  tabText: { color: '#94A3B8', fontSize: 12, fontWeight: '600' },
  tabTextActive: { color: '#FFFFFF' },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 16, paddingBottom: 24, gap: 12 },
  card: {
    backgroundColor: '#0F1426',
    borderRadius: 16,
    padding: 15,
    borderWidth: 1,
    borderColor: '#1E293B',
    gap: 8,
  },
  hitBox: {
    backgroundColor: '#172038',
    borderRadius: 12,
    padding: 10,
    gap: 4,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardTitle: { color: '#F8FAFC', fontSize: 15, fontWeight: '700', flex: 1 },
  cardBody: { color: '#CBD5E1', fontSize: 13, lineHeight: 20 },
  badge: { color: '#38BDF8', fontSize: 11, fontWeight: '700' },
  input: {
    backgroundColor: '#172038',
    color: '#F8FAFC',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  textArea: { minHeight: 74, textAlignVertical: 'top' },
  primaryBtn: {
    backgroundColor: '#2563EB',
    borderRadius: 12,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  btnDisabled: { opacity: 0.6 },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  secondaryBtn: { backgroundColor: '#1E293B', borderRadius: 12, paddingVertical: 10, alignItems: 'center' },
  secondaryBtnText: { color: '#E2E8F0', fontWeight: '600', fontSize: 13 },
  orLabel: { color: '#64748B', fontSize: 12, marginTop: 4 },
});
