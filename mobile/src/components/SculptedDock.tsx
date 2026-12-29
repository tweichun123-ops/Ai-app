import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { applePress, colors, radius, shadows } from '../theme/theme';

export type DockTab = {
  key: string;
  label: string;
};

const defaultTabs: DockTab[] = [
  { key: 'chat', label: '对话' },
  { key: 'journey', label: '旅程' },
  { key: 'wardrobe', label: '衣橱' },
  { key: 'vip', label: '会员' },
];

// Zero-SVG floating obsidian capsule dock with dusty-rose active pill.
export function SculptedDock({
  active,
  onNavigate,
  tabs = defaultTabs,
}: {
  active: string;
  onNavigate: (tabKey: string) => void;
  tabs?: DockTab[];
}) {
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={[s.wrap, { bottom: Math.max(14, insets.bottom + 8) }]}>
      <View style={s.dock}>
        {tabs.map(tab => {
          const isActive = tab.key === active;
          return (
            <Pressable
              key={tab.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: isActive }}
              onPress={() => onNavigate(tab.key)}
              style={({ pressed }) => [
                s.item,
                isActive ? s.itemActive : s.itemIdle,
                pressed && applePress,
              ]}
            >
              <Text style={[s.label, isActive && s.labelActive]} numberOfLines={1}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 20,
  },
  dock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    width: '90%',
    maxWidth: 320,
    backgroundColor: colors.appleDark,
    borderRadius: radius.dock,
    padding: 6,
    ...shadows.dock,
  },
  item: {
    flex: 1,
    height: 44,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  itemActive: {
    backgroundColor: colors.primary,
  },
  itemIdle: {
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
  },
  label: {
    color: '#E4E0E2',
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: -0.1,
  },
  labelActive: {
    color: colors.inkInverse,
    fontWeight: '700',
  },
});
