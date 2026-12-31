import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Alert } from '../platform/alert';
import { Button } from '../components/Button';
import { ScreenHeader } from '../components/ScreenHeader';
import { pickBackup, saveBackupToFolder, shareBackup } from '../data/backupFiles';
import type { Backup } from '../domain/backup';
import { formatDateTime } from '../domain/books';
import { SyncStatus } from '../components/SyncStatus';
import type { RootStack } from '../navigation';
import { useLibrary } from '../state/Library';
import { useSync } from '../sync/Sync';
import { colors, column, radius, type } from '../theme';

const DEVICE = Platform.OS === 'web' ? 'el computador' : 'el teléfono';
const THIS_DEVICE = Platform.OS === 'web' ? 'este computador' : 'este teléfono';

const countBooks = (n: number) => `${n} ${n === 1 ? 'libro' : 'libros'}`;

export function SettingsScreen({ navigation }: NativeStackScreenProps<RootStack, 'Settings'>) {
  const { books, movements, goals, restore } = useLibrary();
  const { bottom } = useSafeAreaInsets();
  const { account } = useSync();
  const [busy, setBusy] = useState(false);

  const run = async (failure: string, task: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await task();
    } catch (e) {
      Alert.alert(failure, e instanceof Error ? e.message : 'Inténtalo otra vez.');
    } finally {
      setBusy(false);
    }
  };

  const apply = (backup: Backup, mode: 'replace' | 'merge') =>
    run('No se importó el respaldo', async () => {
      const count = await restore(backup, mode);
      Alert.alert('Respaldo importado', count === 0 ? 'Tu biblioteca ya tenía todos los libros del respaldo.' : count === 1 ? 'Se importó 1 libro.' : `Se importaron ${count} libros.`);
    });

  const importFile = () =>
    run('No se importó el respaldo', async () => {
      const backup = await pickBackup();
      if (!backup) return;
      const intro = `Contiene ${countBooks(backup.books.length)}${backup.exportedAt ? ` y se creó el ${formatDateTime(backup.exportedAt)}` : ''}.`;
      // El aviso se abre cuando esta tarea termina, para que los botones queden libres.
      setTimeout(() => {
        if (books.length === 0) {
          void apply(backup, 'replace');
          return;
        }
        Alert.alert('¿Cómo quieres importarlo?', `${intro} Combinar agrega lo que falta. Reemplazar borra los ${countBooks(books.length)} que tienes ahora.`, [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Reemplazar', style: 'destructive', onPress: () => void apply(backup, 'replace') },
          { text: 'Combinar', onPress: () => void apply(backup, 'merge') },
        ]);
      }, 0);
    });

  return (
    <View style={styles.screen}>
      <ScreenHeader title="Ajustes" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: bottom + 32 }]}>
        <View style={styles.card}>
          <Text style={type.title} accessibilityRole="header">Cuenta y sincronización</Text>
          {account ? <SyncStatus /> : <Text style={type.body}>Entra con tu cuenta para tener los mismos libros en el teléfono y en el computador, y compararlos con otra persona.</Text>}
          <Button label={account ? 'Ver mi cuenta' : 'Entrar o crear cuenta'} icon="person-circle-outline" kind={account ? 'secondary' : 'primary'} onPress={() => navigation.navigate('Account')} />
        </View>
        <View style={styles.card}>
          <Text style={type.title} accessibilityRole="header">Exportar respaldo</Text>
          <Text style={type.body}>Crea un archivo .zip con tus {countBooks(books.length)}, portadas, reseñas e historial. Guárdalo también fuera de {THIS_DEVICE}.</Text>
          {Platform.OS !== 'ios' && (
            <Button
              label={`Guardar en ${DEVICE}`} icon="download-outline" disabled={busy || books.length === 0}
              onPress={() => run('No se guardó el respaldo', async () => {
                const name = await saveBackupToFolder(books, movements, goals);
                if (name) Alert.alert('Respaldo guardado', name);
              })}
            />
          )}
          {Platform.OS !== 'web' && <Button
            label={Platform.OS === 'ios' ? 'Guardar o compartir' : 'Compartir archivo'} icon="share-outline"
            kind={Platform.OS === 'android' ? 'secondary' : 'primary'} disabled={busy || books.length === 0}
            onPress={() => run('No se creó el respaldo', () => shareBackup(books, movements, goals))}
          />}
        </View>
        <View style={styles.card}>
          <Text style={type.title} accessibilityRole="header">Importar respaldo</Text>
          <Text style={type.body}>Elige un archivo .zip creado con esta app. Podrás combinarlo con tu biblioteca o reemplazarla.</Text>
          <Button label="Elegir archivo" icon="folder-open-outline" kind="secondary" disabled={busy} onPress={importFile} />
        </View>
        {busy && <ActivityIndicator color={colors.blue} size="large" accessibilityLabel="Procesando" />}
        <Text style={type.small}>
          {account ? `Tus libros se guardan en ${THIS_DEVICE} y en tu cuenta. La app funciona sin internet y sincroniza al reconectarse. ` : `Todo se guarda solo en ${THIS_DEVICE} y funciona sin internet. `}{Platform.OS === 'web' ? 'Exporta un respaldo de vez en cuando por si cambias de equipo.' : 'Si desinstalas la app se borran los datos, así que exporta un respaldo antes.'}
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, gap: 16, ...column },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.card, padding: 16, gap: 12 },
});
