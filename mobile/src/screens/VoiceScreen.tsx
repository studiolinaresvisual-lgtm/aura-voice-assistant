import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { useKeepAwake } from 'expo-keep-awake';
import { VoiceOrb } from '../components/VoiceOrb';
import { VoiceClient } from '../services/voiceClient';
import { loadLocalBrain } from '../services/localBrain';
import {
  processOfflineInput,
  speakOffline,
  stopOfflineSpeech,
} from '../services/offlineEngine';
import type { AppSettings, TranscriptItem, VoiceStatus } from '../types';

interface VoiceScreenProps {
  settings: AppSettings;
  autoStartSignal: number;
  visionSignal?: number;
  onBrainUpdated?: () => void;
}

export const VoiceScreen: React.FC<VoiceScreenProps> = ({
  settings,
  autoStartSignal,
  visionSignal = 0,
  onBrainUpdated,
}) => {
  useKeepAwake();

  const [assistantName, setAssistantName] = useState('Aura');
  const [offlineMode, setOfflineMode] = useState(false);
  const [status, setStatus] = useState<VoiceStatus>('idle');
  const [statusDetail, setStatusDetail] = useState('Toca el orbe para hablar (Modo Híbrido)');
  const [meterLevel, setMeterLevel] = useState(0);
  const [messages, setMessages] = useState<TranscriptItem[]>([]);
  const [banner, setBanner] = useState<string | null>(null);
  const [textInput, setTextInput] = useState('');

  const clientRef = useRef<VoiceClient | null>(null);
  const listRef = useRef<FlatList<TranscriptItem>>(null);

  const pushMessage = (role: 'user' | 'assistant' | 'system', text: string) => {
    setMessages((prev) => {
      const now = Date.now();
      const last = prev[prev.length - 1];
      if (role !== 'system' && last && last.role === role && now - last.timestamp < 20000) {
        const needsSpace =
          last.text.length > 0 &&
          !/[\s\n]$/.test(last.text) &&
          !/^[\s.,!?;:)\]}]/.test(text);
        const merged = {
          ...last,
          text: `${last.text}${needsSpace ? ' ' : ''}${text}`,
          timestamp: now,
        };
        return [...prev.slice(0, -1), merged];
      }
      return [
        ...prev,
        {
          id: `${now}-${Math.random().toString(36).slice(2, 7)}`,
          role,
          text,
          timestamp: now,
        },
      ];
    });
  };

  useEffect(() => {
    void loadLocalBrain().then((b) => setAssistantName(b.profile.name));

    const client = new VoiceClient({
      onStatusChange: (next, detail) => {
        setStatus(next);
        if (next === 'error') {
          setOfflineMode(true);
          setStatusDetail('Sin internet — cambiado automáticamente a Modo Offline local');
          return;
        }
        if (detail) {
          setStatusDetail(detail);
        } else if (next === 'idle') {
          setStatusDetail('Toca el orbe para conversar');
        }
      },
      onMeterLevel: setMeterLevel,
      onAssistantName: setAssistantName,
      onTranscript: pushMessage,
      onBrainEvent: (title, detail) => {
        setBanner(`${title}: ${detail}`);
        onBrainUpdated?.();
        setTimeout(() => setBanner(null), 5000);
      },
    });

    client.configure(
      settings.geminiApiKey,
      settings.handsFreeMode,
      settings.vadThresholdDb,
      settings.githubToken
    );
    clientRef.current = client;

    return () => {
      stopOfflineSpeech();
      void client.stopSession();
    };
  }, []);

  useEffect(() => {
    clientRef.current?.configure(
      settings.geminiApiKey,
      settings.handsFreeMode,
      settings.vadThresholdDb,
      settings.githubToken
    );
  }, [settings]);

  useEffect(() => {
    if (autoStartSignal > 0 && !offlineMode) {
      void clientRef.current?.startSession();
    }
  }, [autoStartSignal, offlineMode]);

  const toggleMode = () => {
    const nextOffline = !offlineMode;
    setOfflineMode(nextOffline);
    if (nextOffline) {
      void clientRef.current?.stopSession();
      setStatus('idle');
      setStatusDetail('Modo Offline activo — consulta tu Biblioteca y controla tu iPhone sin internet');
    } else {
      stopOfflineSpeech();
      setStatus('idle');
      setStatusDetail('Modo Online (Gemini 3.8 Live) listo — toca el orbe para hablar');
    }
  };

  const handleOrbPress = () => {
    if (offlineMode) {
      if (status === 'speaking') {
        stopOfflineSpeech();
        setStatus('idle');
        setStatusDetail('Modo Offline activo — escribe o dicta con el teclado del iPhone');
      } else {
        setStatusDetail('En Modo Offline, usa el micrófono del teclado abajo o escribe tu orden');
      }
      return;
    }

    const client = clientRef.current;
    if (!client) return;

    if (status === 'idle' || status === 'error') {
      void client.startSession();
    } else if (status === 'speaking') {
      void client.interrupt();
    } else if (status === 'listening') {
      void client.finishManualTurn();
    }
  };

  const handleStop = () => {
    stopOfflineSpeech();
    void clientRef.current?.stopSession();
    setStatus('idle');
  };

  const handleSendText = async () => {
    const clean = textInput.trim();
    if (!clean) return;
    setTextInput('');

    if (offlineMode) {
      pushMessage('user', clean);
      setStatus('thinking');
      setStatusDetail('Consultando tu cerebro local...');
      const reply = await processOfflineInput(clean);
      if (reply.systemNote) pushMessage('system', reply.systemNote);
      if (reply.brainUpdated) onBrainUpdated?.();
      pushMessage('assistant', reply.text);
      setStatus('speaking');
      setStatusDetail('Hablando en modo offline (toca el orbe para callar)');
      speakOffline(reply.text, () => {
        setStatus('idle');
        setStatusDetail('Modo Offline listo');
      });
      return;
    }

    if (!clientRef.current) return;
    if (status === 'idle' || status === 'error') {
      void clientRef.current.startSession().then(() => {
        setTimeout(() => clientRef.current?.sendText(clean), 1000);
      });
    } else {
      clientRef.current.sendText(clean);
    }
  };

  const sendImageToLive = async (base64Jpeg: string, autoPrompt?: string) => {
    if (!clientRef.current) return;
    if (status === 'idle' || status === 'error') {
      setOfflineMode(false);
      await clientRef.current.startSession();
      setTimeout(() => {
        clientRef.current?.sendImageFrame(base64Jpeg, autoPrompt);
      }, 1300);
    } else {
      clientRef.current.sendImageFrame(base64Jpeg, autoPrompt);
    }
  };

  const handleClipboardVision = async () => {
    try {
      const img = await Clipboard.getImageAsync({ format: 'jpeg' });
      if (!img?.data) {
        Alert.alert(
          'Sin captura en portapapeles',
          'Haz una captura de pantalla (o usa tu Atajo de "aura://vision") y toca de nuevo.'
        );
        return;
      }
      await sendImageToLive(
        img.data,
        'Acabo de compartirte una captura de lo que estoy viendo en mi pantalla. Dime brevemente qué ves y pregúntame en qué te ayudo con ello.'
      );
    } catch {
      Alert.alert('Error', 'No se pudo leer la imagen del portapapeles.');
    }
  };

  const handleVisionPress = () => {
    Alert.alert('Mostrar pantalla a Aura', '¿Cómo quieres mostrarle lo que ves?', [
      { text: 'Leer captura del portapapeles', onPress: () => void handleClipboardVision() },
      {
        text: 'Elegir captura / foto',
        onPress: async () => {
          const res = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            base64: true,
            quality: 0.65,
          });
          const asset = res.assets?.[0];
          if (!res.canceled && asset?.base64) {
            await sendImageToLive(
              asset.base64,
              'Mira esta imagen de mi pantalla. Confírmame qué ves y espera mi indicación.'
            );
          }
        },
      },
      { text: 'Cancelar', style: 'cancel' },
    ]);
  };

  const handleUploadPress = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const file = result.assets[0];
        const notificationText = `[Archivo adjunto: ${file.name}]`;
        pushMessage('user', notificationText);

        const promptText = `He subido un archivo llamado "${file.name}". Por favor, tenlo en cuenta para nuestra conversación.`;
        if (offlineMode) {
          pushMessage('assistant', `Recibí tu archivo "${file.name}". ¿Qué te gustaría hacer con él?`);
        } else {
          if (!clientRef.current) return;
          if (status === 'idle' || status === 'error') {
            await clientRef.current.startSession();
            setTimeout(() => {
              clientRef.current?.sendText(promptText);
            }, 1000);
          } else {
            clientRef.current.sendText(promptText);
          }
        }
      }
    } catch (error) {
      Alert.alert('Error', 'No se pudo seleccionar el archivo.');
    }
  };

  useEffect(() => {
    if (visionSignal > 0) {
      void handleClipboardVision();
    }
  }, [visionSignal]);

  const isSessionActive = status !== 'idle' && status !== 'error';

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={90}
    >
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>{assistantName}</Text>
          <Text style={styles.subtitle}>
            {offlineMode ? 'Modo Offline • 100% en iPhone' : 'Cerebro Dual • Voz + Análisis Profundo'}
          </Text>
        </View>

        <View style={styles.headerActions}>
          <Pressable
            onPress={toggleMode}
            style={[styles.modePill, offlineMode ? styles.modeOffline : styles.modeOnline]}
          >
            <Ionicons
              name={offlineMode ? 'airplane' : 'globe-outline'}
              size={14}
              color={offlineMode ? '#FDE68A' : '#7DD3FC'}
            />
            <Text style={[styles.modeText, offlineMode ? styles.modeTextOffline : styles.modeTextOnline]}>
              {offlineMode ? 'Offline' : 'Online'}
            </Text>
          </Pressable>

          {isSessionActive && (
            <Pressable onPress={handleStop} style={styles.stopButton}>
              <Ionicons name="stop" size={14} color="#FCA5A5" />
            </Pressable>
          )}
        </View>
      </View>

      {banner && (
        <View style={styles.banner}>
          <Ionicons name="sparkles" size={16} color="#C084FC" />
          <Text style={styles.bannerText} numberOfLines={2}>
            {banner}
          </Text>
        </View>
      )}

      <View style={styles.orbSection}>
        <VoiceOrb status={status} meterLevel={meterLevel} onPress={handleOrbPress} />
        <Text style={styles.statusText}>{statusDetail}</Text>
      </View>

      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(item) => item.id}
        style={styles.transcriptList}
        contentContainerStyle={styles.transcriptContent}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
        ListEmptyComponent={
          <View style={styles.emptyHints}>
            <Text style={styles.hintTitle}>
              {offlineMode ? 'En Modo Offline puedes pedir:' : 'Prueba decirle:'}
            </Text>
            {offlineMode ? (
              <>
                <Text style={styles.hintItem}>• Pregunta sobre temas de tu Biblioteca (ej. "La Biblia")</Text>
                <Text style={styles.hintItem}>• "Recuerda que..." / "Nueva regla: ..."</Text>
                <Text style={styles.hintItem}>• "Llama a..." / "Ejecuta el atajo..."</Text>
                <Text style={styles.hintItem}>• Usa el micrófono del teclado iOS para dictarle sin internet</Text>
              </>
            ) : (
              <>
                <Text style={styles.hintItem}>• "Llénate de información sobre la Biblia"</Text>
                <Text style={styles.hintItem}>• "A partir de ahora respóndeme más directo"</Text>
                <Text style={styles.hintItem}>• "Mándale un WhatsApp a..." / "Abre Spotify"</Text>
                <Text style={styles.hintItem}>• "Ejecuta mi atajo de linterna"</Text>
              </>
            )}
          </View>
        }
        renderItem={({ item }) => (
          <View
            style={[
              styles.bubble,
              item.role === 'user'
                ? styles.userBubble
                : item.role === 'system'
                ? styles.systemBubble
                : styles.assistantBubble,
            ]}
          >
            <Text
              style={[
                styles.bubbleText,
                item.role === 'system' && styles.systemBubbleText,
              ]}
            >
              {item.text}
            </Text>
          </View>
        )}
      />

      <View style={styles.inputBar}>
        <Pressable onPress={handleVisionPress} style={styles.visionBtn}>
          <Ionicons name="eye-outline" size={20} color="#7DD3FC" />
        </Pressable>
        <Pressable onPress={() => void handleUploadPress()} style={styles.visionBtn}>
          <Ionicons name="cloud-upload-outline" size={20} color="#34D399" />
        </Pressable>
        <TextInput
          value={textInput}
          onChangeText={setTextInput}
          placeholder={
            offlineMode
              ? 'Escribe o dicta sin internet...'
              : `Escribe o háblale a ${assistantName}...`
          }
          placeholderTextColor="#64748B"
          style={styles.textInput}
          returnKeyType="send"
          onSubmitEditing={() => void handleSendText()}
        />
        <Pressable onPress={() => void handleSendText()} style={styles.sendBtn}>
          <Ionicons name="arrow-up" size={20} color="#FFFFFF" />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#070913' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 8,
  },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { color: '#F8FAFC', fontSize: 26, fontWeight: '700', letterSpacing: 0.4 },
  subtitle: { color: '#64748B', fontSize: 12, marginTop: 2 },
  modePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 18,
    borderWidth: 1,
  },
  modeOnline: { backgroundColor: 'rgba(14,165,233,0.14)', borderColor: 'rgba(56,189,248,0.4)' },
  modeOffline: { backgroundColor: 'rgba(245,158,11,0.16)', borderColor: 'rgba(251,191,36,0.45)' },
  modeText: { fontSize: 12, fontWeight: '700' },
  modeTextOnline: { color: '#7DD3FC' },
  modeTextOffline: { color: '#FDE68A' },
  stopButton: {
    backgroundColor: 'rgba(239,68,68,0.16)',
    borderColor: 'rgba(239,68,68,0.35)',
    borderWidth: 1,
    padding: 8,
    borderRadius: 18,
  },
  banner: {
    marginHorizontal: 16,
    marginBottom: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: 'rgba(168,85,247,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(192,132,252,0.35)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bannerText: { color: '#E9D5FF', fontSize: 12, flex: 1 },
  orbSection: { alignItems: 'center', justifyContent: 'center', paddingVertical: 6 },
  statusText: { color: '#94A3B8', fontSize: 14, marginTop: 4, textAlign: 'center', paddingHorizontal: 24 },
  transcriptList: { flex: 1, marginTop: 8 },
  transcriptContent: { paddingHorizontal: 16, paddingBottom: 12, gap: 8 },
  emptyHints: {
    backgroundColor: '#0F1426',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1E293B',
    marginTop: 8,
  },
  hintTitle: { color: '#94A3B8', fontSize: 13, fontWeight: '600', marginBottom: 8 },
  hintItem: { color: '#CBD5E1', fontSize: 13, lineHeight: 22 },
  bubble: { maxWidth: '86%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16 },
  userBubble: { alignSelf: 'flex-end', backgroundColor: '#1D4ED8' },
  assistantBubble: {
    alignSelf: 'flex-start',
    backgroundColor: '#131A2E',
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  systemBubble: {
    alignSelf: 'center',
    backgroundColor: 'rgba(16,185,129,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(16,185,129,0.3)',
  },
  bubbleText: { color: '#F8FAFC', fontSize: 14, lineHeight: 20 },
  systemBubbleText: { color: '#A7F3D0', fontSize: 12 },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#1E293B',
    backgroundColor: '#0A0E1C',
  },
  textInput: {
    flex: 1,
    backgroundColor: '#131A2E',
    color: '#F8FAFC',
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 14,
  },
  visionBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#131A2E',
    borderWidth: 1,
    borderColor: '#1E293B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
});