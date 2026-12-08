import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as Linking from 'expo-linking';
import { Ionicons } from '@expo/vector-icons';
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from './src/services/storage';
import { VoiceScreen } from './src/screens/VoiceScreen';
import { BrainScreen } from './src/screens/BrainScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import type { AppSettings } from './src/types';

type TabKey = 'voice' | 'brain' | 'settings';

export default function App() {
  const [tab, setTab] = useState<TabKey>('voice');
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [autoStartSignal, setAutoStartSignal] = useState(0);
  const [visionSignal, setVisionSignal] = useState(0);
  const [brainRefreshSignal, setBrainRefreshSignal] = useState(0);

  useEffect(() => {
    void loadSettings().then(setSettings);
  }, []);

  useEffect(() => {
    const handleUrl = (url: string | null) => {
      if (!url) return;
      const lower = url.toLowerCase();
      if (lower.includes('vision')) {
        setTab('voice');
        setVisionSignal((n) => n + 1);
      } else if (lower.includes('listen')) {
        setTab('voice');
        setAutoStartSignal((n) => n + 1);
      }
    };

    void Linking.getInitialURL().then(handleUrl);
    const sub = Linking.addEventListener('url', ({ url }) => handleUrl(url));
    return () => sub.remove();
  }, []);

  const handleSaveSettings = (next: AppSettings) => {
    setSettings(next);
    void saveSettings(next);
  };

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.root} edges={['top', 'left', 'right']}>
        <StatusBar style="light" />

        <View style={styles.content}>
          {tab === 'voice' && (
            <VoiceScreen
              settings={settings}
              autoStartSignal={autoStartSignal}
              visionSignal={visionSignal}
              onBrainUpdated={() => setBrainRefreshSignal((n) => n + 1)}
            />
          )}
          {tab === 'brain' && (
            <BrainScreen
              apiKey={settings.geminiApiKey}
              refreshSignal={brainRefreshSignal}
            />
          )}
          {tab === 'settings' && (
            <SettingsScreen
              settings={settings}
              onSaveSettings={handleSaveSettings}
            />
          )}
        </View>

        <SafeAreaView edges={['bottom']} style={styles.tabBarWrap}>
          <View style={styles.tabBar}>
            <TabButton
              icon="mic"
              label="Voz"
              active={tab === 'voice'}
              onPress={() => setTab('voice')}
            />
            <TabButton
              icon="library"
              label="Cerebro"
              active={tab === 'brain'}
              onPress={() => setTab('brain')}
            />
            <TabButton
              icon="settings-outline"
              label="Ajustes"
              active={tab === 'settings'}
              onPress={() => setTab('settings')}
            />
          </View>
        </SafeAreaView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const TabButton: React.FC<{
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  active: boolean;
  onPress: () => void;
}> = ({ icon, label, active, onPress }) => (
  <Pressable onPress={onPress} style={styles.tabBtn}>
    <Ionicons name={icon} size={22} color={active ? '#38BDF8' : '#64748B'} />
    <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{label}</Text>
  </Pressable>
);

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#070913' },
  content: { flex: 1 },
  tabBarWrap: { backgroundColor: '#0A0E1C', borderTopWidth: 1, borderTopColor: '#1E293B' },
  tabBar: { flexDirection: 'row', height: 58, alignItems: 'center', justifyContent: 'space-around' },
  tabBtn: { alignItems: 'center', justifyContent: 'center', gap: 3, paddingHorizontal: 18, paddingVertical: 6 },
  tabLabel: { color: '#64748B', fontSize: 11, fontWeight: '600' },
  tabLabelActive: { color: '#38BDF8' },
});
