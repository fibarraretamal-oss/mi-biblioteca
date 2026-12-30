import Ionicons from '@expo/vector-icons/Ionicons';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useEffect, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme';
import type { IconName } from './Button';

const ICONS: Record<string, [active: IconName, idle: IconName]> = {
  'Mis libros': ['library', 'library-outline'],
  'Libros que quiero': ['bookmark', 'bookmark-outline'],
  Leyendo: ['book', 'book-outline'],
  Juntos: ['people', 'people-outline'],
  Leídos: ['checkmark-done-circle', 'checkmark-done-circle-outline'],
};

/** Barra inferior en el teléfono; columna lateral en pantallas anchas. */
export function TabBar({ state, navigation, side }: BottomTabBarProps & { side: boolean }) {
  const { top, bottom } = useSafeAreaInsets();
  const [keyboard, setKeyboard] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboard(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(false));
    return () => { show.remove(); hide.remove(); };
  }, []);

  if (keyboard) return null;
  return (
    <View style={side ? [styles.side, { paddingTop: top + 20 }] : [styles.bar, { paddingBottom: bottom + 6 }]} accessibilityRole="tablist">
      {state.routes.map((route, index) => {
        const active = state.index === index;
        const [on, off] = ICONS[route.name];
        const press = () => {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!active && !event.defaultPrevented) navigation.navigate(route.name);
        };
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityLabel={route.name}
            accessibilityState={{ selected: active }}
            onPress={press}
            style={side ? [styles.sideTab, active && { backgroundColor: colors.pink }] : [styles.tab, route.name.length > 12 && styles.wideTab]}
          >
            <View style={!side && [styles.pill, active && { backgroundColor: colors.pink }]}>
              <Ionicons name={active ? on : off} size={22} color={active ? colors.blue : colors.textSoft} />
            </View>
            <Text numberOfLines={1} maxFontSizeMultiplier={1.1} adjustsFontSizeToFit style={[side ? styles.sideLabel : styles.label, active && styles.labelActive]}>
              {route.name}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', paddingTop: 8, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
  side: { width: 236, gap: 6, paddingHorizontal: 12, backgroundColor: colors.surface, borderRightWidth: 1, borderRightColor: colors.border },
  sideTab: { minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, borderRadius: 14 },
  sideLabel: { fontSize: 15, color: colors.textSoft },
  tab: { flex: 1, minHeight: 50, alignItems: 'center', gap: 3, paddingHorizontal: 1 },
  // "Libros que quiero" necesita más ancho para leerse completo.
  wideTab: { flex: 1.4 },
  pill: { width: 52, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 11, color: colors.textSoft },
  labelActive: { color: colors.text, fontWeight: '700' },
});
