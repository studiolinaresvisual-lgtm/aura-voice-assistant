import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { VoiceStatus } from '../types';

interface VoiceOrbProps {
  status: VoiceStatus;
  meterLevel: number; // 0..1
  onPress: () => void;
}

const STATUS_COLORS: Record<VoiceStatus, { core: string; glow: string; ring: string }> = {
  idle: { core: '#3B82F6', glow: 'rgba(59,130,246,0.28)', ring: 'rgba(147,197,253,0.35)' },
  connecting: { core: '#F59E0B', glow: 'rgba(245,158,11,0.32)', ring: 'rgba(253,230,138,0.45)' },
  listening: { core: '#06B6D4', glow: 'rgba(6,182,212,0.42)', ring: 'rgba(103,232,249,0.65)' },
  thinking: { core: '#A855F7', glow: 'rgba(168,85,247,0.42)', ring: 'rgba(216,180,254,0.65)' },
  speaking: { core: '#10B981', glow: 'rgba(16,185,129,0.42)', ring: 'rgba(110,231,183,0.65)' },
  error: { core: '#EF4444', glow: 'rgba(239,68,68,0.38)', ring: 'rgba(252,165,165,0.55)' },
};

export const VoiceOrb: React.FC<VoiceOrbProps> = ({ status, meterLevel, onPress }) => {
  const pulse = useRef(new Animated.Value(1)).current;
  const levelAnim = useRef(new Animated.Value(1)).current;
  const colors = STATUS_COLORS[status];

  useEffect(() => {
    const duration =
      status === 'thinking' ? 650 : status === 'speaking' ? 800 : status === 'listening' ? 1200 : 2000;

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: status === 'idle' ? 1.06 : 1.15,
          duration,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 1,
          duration,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, status]);

  useEffect(() => {
    Animated.timing(levelAnim, {
      toValue: 1 + meterLevel * 0.45,
      duration: 110,
      useNativeDriver: true,
    }).start();
  }, [levelAnim, meterLevel]);

  const iconName: keyof typeof Ionicons.glyphMap =
    status === 'listening'
      ? 'mic'
      : status === 'speaking'
      ? 'volume-high'
      : status === 'thinking'
      ? 'sparkles'
      : status === 'connecting'
      ? 'radio'
      : status === 'error'
      ? 'alert-circle'
      : 'mic-outline';

  return (
    <Pressable onPress={onPress} style={styles.container}>
      <Animated.View
        style={[
          styles.outerGlow,
          {
            backgroundColor: colors.glow,
            transform: [{ scale: Animated.multiply(pulse, levelAnim) }],
          },
        ]}
      />
      <Animated.View
        style={[
          styles.ring,
          {
            borderColor: colors.ring,
            transform: [{ scale: pulse }],
          },
        ]}
      />
      <View style={[styles.core, { backgroundColor: colors.core }]}>
        <Ionicons name={iconName} size={46} color="#FFFFFF" />
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  container: {
    width: 220,
    height: 220,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outerGlow: {
    position: 'absolute',
    width: 190,
    height: 190,
    borderRadius: 95,
  },
  ring: {
    position: 'absolute',
    width: 152,
    height: 152,
    borderRadius: 76,
    borderWidth: 2,
  },
  core: {
    width: 118,
    height: 118,
    borderRadius: 59,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 18,
    elevation: 10,
  },
});
