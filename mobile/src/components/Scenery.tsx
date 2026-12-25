import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors } from '../theme/theme';
import type { SceneKey } from '../types/chat';

const offset = { tokyo: '0%', paris: '-100%', coast: '-200%' } as const;

export function Scenery({ scene, editorialTint = false }: { scene: SceneKey; editorialTint?: boolean }) {
  return (
    <View style={{ overflow: 'hidden', aspectRatio: 3, width: '100%' }}>
      <Image source={require('../../assets/dates.jpg')} resizeMode="stretch" accessible={false}
        style={{ position: 'absolute', left: 0, top: offset[scene], width: '100%', height: '300%' }} />
      {editorialTint && (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrimSoft }]} />
      )}
    </View>
  );
}

export function SceneBackdrop({ scene }: { scene?: SceneKey | null }) {
  if (!scene) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, width: '100%', alignItems: 'center' }}>
      <View style={{ width: '100%', maxWidth: 720 }}>
        <Scenery scene={scene} />
        <LinearGradient colors={['rgba(248,246,242,0.45)', 'rgba(248,246,242,0.86)', colors.bg]} style={StyleSheet.absoluteFill} />
      </View>
    </View>
  );
}
