import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Updates from 'expo-updates';
import { loadLocalBrain, updateLocalProfile } from '../services/localBrain';
import type { AppSettings } from '../types';

interface SettingsScreenProps {
  settings: AppSettings;
  onSaveSettings: (next: AppSettings) => void;
}

const VOICES = ['Aoede', 'Puck', 'Charon', 'Kore', 'Fenrir'];

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  settings,
  onSaveSettings,
}) => {
  const [geminiApiKey, setGeminiApiKey] = useState(settings.geminiApiKey);
  const [githubToken, setGithubToken] = useState(settings.githubToken ?? '');
  const [handsFreeMode, setHandsFreeMode] = useState(settings.handsFreeMode);
  const [assistantName, setAssistantName] = useState('Aura');
  const [voiceName, setVoiceName] = useState('Aoede');
  const [checkingUpdate, setCheckingUpdate] = useState(false);

  const handleCheckOtaUpdate = async () => {
    setCheckingUpdate(true);
    try {
      const check = await Updates.checkForUpdateAsync();
      if (!check.isAvailable) {
        Alert.alert('Todo al día', 'Ya tienes la última versión instalada en tu iPhone.');
        return;
      }
      await Updates.fetchUpdateAsync();
      Alert.alert(
        'Actualización descargada',
        'Se reiniciará Aura Voz para aplicar las mejoras automáticamente.',
        [{ text: 'Aplicar ahora', onPress: () => void Updates.reloadAsync() }]
      );
    } catch (e) {
      Alert.alert(
        'Aviso OTA',
        e instanceof Error
          ? e.message
          : 'Solo disponible en la app nativa instalada con el último .ipa.'
      );
    } finally {
      setCheckingUpdate(false);
    }
  };

  useEffect(() => {
    void loadLocalBrain().then((b) => {
      setAssistantName(b.profile.name);
      setVoiceName(b.profile.voiceName);
    });
  }, []);

  const handleSaveAll = async () => {
    const next: AppSettings = {
      ...settings,
      geminiApiKey: geminiApiKey.trim(),
      githubToken: githubToken.trim(),
      handsFreeMode,
    };
    onSaveSettings(next);
    await updateLocalProfile({
      name: assistantName.trim() || 'Aura',
      voiceName,
    });
    Alert.alert('Guardado en tu iPhone', 'Tu asistente quedó actualizada.');
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Ajustes</Text>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Conexión directa a Gemini (sin PC)</Text>
        <Text style={styles.label}>Tu API Key de Gemini</Text>
        <TextInput
          value={geminiApiKey}
          onChangeText={setGeminiApiKey}
          autoCapitalize="none"
          autoCorrect={false}
          secureTextEntry
          placeholder="Pega tu API Key de Gemini"
          placeholderTextColor="#64748B"
          style={styles.input}
        />
        <Text style={styles.hint}>
          Se guarda de forma privada dentro de tu iPhone. No necesita ningún servidor en tu computadora.
        </Text>

        <Text style={styles.label}>Token de GitHub (opcional — para auto-modificar su propio código)</Text>
        <TextInput
          value={githubToken}
          onChangeText={setGithubToken}
          autoCapitalize="none"
          autoCorrect={false}
          secureTextEntry
          placeholder="ghp_... (opcional)"
          placeholderTextColor="#64748B"
          style={styles.input}
        />
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Identidad y Voz</Text>
        <Text style={styles.label}>Nombre de tu asistente</Text>
        <TextInput
          value={assistantName}
          onChangeText={setAssistantName}
          placeholder="Aura"
          placeholderTextColor="#64748B"
          style={styles.input}
        />

        <Text style={styles.label}>Voz de Gemini Live</Text>
        <View style={styles.voiceGrid}>
          {VOICES.map((v) => (
            <Pressable
              key={v}
              onPress={() => setVoiceName(v)}
              style={[styles.voicePill, voiceName === v && styles.voicePillActive]}
            >
              <Text style={[styles.voiceText, voiceName === v && styles.voiceTextActive]}>{v}</Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.switchLabel}>Conversación manos libres (VAD)</Text>
            <Text style={styles.switchSub}>
              Detecta automáticamente cuando terminas de hablar y vuelve a escuchar al responder
            </Text>
          </View>
          <Switch value={handsFreeMode} onValueChange={setHandsFreeMode} />
        </View>

        <Pressable onPress={handleSaveAll} style={styles.primaryBtn}>
          <Text style={styles.primaryBtnText}>Guardar cambios</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Auto-actualizaciones (sin Sideloadly)</Text>
        <Text style={styles.hint}>
          Cuando tú o Aura modifiquen su código en GitHub, la app descarga las mejoras automáticamente al abrirse.
        </Text>
        <Pressable
          onPress={() => void handleCheckOtaUpdate()}
          disabled={checkingUpdate}
          style={styles.primaryBtn}
        >
          {checkingUpdate ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryBtnText}>Buscar y aplicar actualización ahora</Text>
          )}
        </Pressable>
      </View>

      <View style={styles.card}>
        <View style={styles.guideHeader}>
          <Ionicons name="mic-circle" size={22} color="#38BDF8" />
          <Text style={styles.cardTitle}>Activarla diciendo "{assistantName}" (iOS 18+)</Text>
        </View>
        <Text style={styles.guideStep}>
          1. Abre la app <Text style={styles.bold}>Atajos (Shortcuts)</Text> en tu iPhone y crea un atajo nuevo llamado <Text style={styles.bold}>{assistantName}</Text>.
        </Text>
        <Text style={styles.guideStep}>
          2. Agrega la acción <Text style={styles.bold}>"Abrir URL"</Text> con el enlace:{' '}
          <Text style={styles.code}>aura://listen</Text>
        </Text>
        <Text style={styles.guideStep}>
          3. Ve a <Text style={styles.bold}>Ajustes → Accesibilidad → Atajos vocales</Text>, toca <Text style={styles.bold}>Agregar acción</Text>, elige tu atajo "{assistantName}" y graba la palabra "{assistantName}" 3 veces.
        </Text>
        <Text style={styles.guideStep}>
          4. ¡Listo! Cada vez que digas "{assistantName}" en tu iPhone, se abrirá automáticamente escuchando tu voz.
        </Text>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#070913' },
  content: { padding: 16, gap: 14, paddingBottom: 32 },
  title: { color: '#F8FAFC', fontSize: 24, fontWeight: '700', marginBottom: 2 },
  card: {
    backgroundColor: '#0F1426',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1E293B',
    gap: 10,
  },
  cardTitle: { color: '#F8FAFC', fontSize: 16, fontWeight: '700' },
  label: { color: '#94A3B8', fontSize: 12, fontWeight: '600' },
  hint: { color: '#64748B', fontSize: 12, lineHeight: 18 },
  input: {
    backgroundColor: '#172038',
    color: '#F8FAFC',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  primaryBtn: {
    backgroundColor: '#2563EB',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  voiceGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  voicePill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: '#172038',
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  voicePillActive: { backgroundColor: '#1D4ED8', borderColor: '#3B82F6' },
  voiceText: { color: '#94A3B8', fontSize: 13, fontWeight: '600' },
  voiceTextActive: { color: '#FFFFFF' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 4 },
  switchLabel: { color: '#F8FAFC', fontSize: 14, fontWeight: '600' },
  switchSub: { color: '#64748B', fontSize: 12, marginTop: 2 },
  guideHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  guideStep: { color: '#CBD5E1', fontSize: 13, lineHeight: 20 },
  bold: { color: '#F8FAFC', fontWeight: '700' },
  code: { color: '#38BDF8', fontWeight: '700' },
});
