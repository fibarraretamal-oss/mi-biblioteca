import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, Text, View } from 'react-native';
import { formatDateTime } from '../domain/books';
import { useSync } from '../sync/Sync';
import { colors, type } from '../theme';
import type { IconName } from './Button';

const LOOK: Record<ReturnType<typeof useSync>['state'], { icon: IconName; color: string }> = {
  idle: { icon: 'cloud-done-outline', color: colors.blue },
  syncing: { icon: 'sync-outline', color: colors.blue },
  offline: { icon: 'cloud-offline-outline', color: colors.textSoft },
  error: { icon: 'alert-circle-outline', color: colors.danger },
  login: { icon: 'log-in-outline', color: colors.danger },
};

/** Estado de la sincronización en una o dos líneas. */
export function SyncStatus() {
  const { state, error, lastSync } = useSync();
  const message = {
    idle: 'Sincronizado',
    syncing: 'Sincronizando…',
    offline: 'Sin conexión. Tus cambios se subirán al reconectarte.',
    error: error ?? 'No se pudo sincronizar.',
    login: 'Tu sesión venció. Entra de nuevo desde Ajustes para seguir sincronizando.',
  }[state];
  return (
    <View style={styles.row} accessibilityLiveRegion="polite">
      <Ionicons name={LOOK[state].icon} size={20} color={LOOK[state].color} />
      <View style={styles.text}>
        <Text style={type.body}>{message}</Text>
        {lastSync !== null && state !== 'syncing' && <Text style={type.stamp}>Última vez: {formatDateTime(lastSync)}</Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  text: { flex: 1 },
});
