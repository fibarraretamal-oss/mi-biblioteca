import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../components/Button';
import { Chip } from '../components/Chip';
import { Field } from '../components/Field';
import { LinkCard } from '../components/LinkCard';
import { ScreenHeader } from '../components/ScreenHeader';
import { SyncStatus } from '../components/SyncStatus';
import type { RootStack } from '../navigation';
import { Alert } from '../platform/alert';
import { useLibrary } from '../state/Library';
import { useSync } from '../sync/Sync';
import { colors, column, radius, type } from '../theme';

const MIN_PASSWORD = 8;

function AccessForm() {
  const { account, signIn, signUp } = useSync();
  const { books } = useLibrary();
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [name, setName] = useState('');
  const [email, setEmail] = useState(account?.email ?? '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (busy) return;
    const mail = email.trim().toLowerCase();
    if (mode === 'up' && !name.trim()) return setError('Escribe tu nombre.');
    if (!/^\S+@\S+\.\S+$/.test(mail)) return setError('Escribe un correo válido.');
    if (mode === 'up' && password.length < MIN_PASSWORD) return setError(`La contraseña debe tener al menos ${MIN_PASSWORD} caracteres.`);
    if (!password) return setError('Escribe tu contraseña.');
    setError(null);
    setBusy(true);
    try {
      if (mode === 'up') await signUp(name.trim(), mail, password);
      else await signIn(mail, password);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Inténtalo otra vez.');
      setBusy(false);
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <Chip label="Entrar" selected={mode === 'in'} onPress={() => { setMode('in'); setError(null); }} />
        <Chip label="Crear cuenta" selected={mode === 'up'} onPress={() => { setMode('up'); setError(null); }} />
      </View>
      {mode === 'up' && <Field label="Nombre" value={name} onChangeText={setName} maxLength={60} autoCapitalize="words" help="Así te verá la otra persona." />}
      <Field label="Correo" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" />
      <Field
        label="Contraseña" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoCorrect={false}
        autoComplete={mode === 'up' ? 'new-password' : 'current-password'} onSubmitEditing={submit}
        help={mode === 'up' ? `Mínimo ${MIN_PASSWORD} caracteres. Guárdala bien, porque la app no puede recuperarla por correo.` : undefined}
      />
      {error && <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text>}
      <Button label={busy ? 'Conectando…' : mode === 'up' ? 'Crear cuenta' : 'Entrar'} disabled={busy} onPress={submit} />
      {books.length > 0 && <Text style={type.small}>La primera vez, los libros que ya registraste aquí se suben a tu cuenta.</Text>}
    </View>
  );
}

export function AccountScreen({ navigation }: NativeStackScreenProps<RootStack, 'Account'>) {
  const { account, state, syncNow, signOut } = useSync();
  const { bottom } = useSafeAreaInsets();

  const confirmSignOut = () => {
    Alert.alert('¿Cerrar sesión?', 'Tus libros quedan en este equipo, pero dejan de sincronizarse hasta que entres otra vez.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Cerrar sesión', style: 'destructive', onPress: () => void signOut() },
    ]);
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.screen}>
      <ScreenHeader title="Mi cuenta" onBack={() => navigation.goBack()} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { paddingBottom: bottom + 32 }]}>
        {account && (
          <View style={styles.card}>
            <View>
              <Text style={type.title}>{account.name}</Text>
              <Text style={type.body}>{account.email}</Text>
            </View>
            <SyncStatus />
            <View style={styles.row}>
              {state !== 'login' && <Button label="Sincronizar ahora" icon="sync-outline" disabled={state === 'syncing'} onPress={() => void syncNow()} style={styles.grow} />}
              <Button label="Cerrar sesión" kind="secondary" onPress={confirmSignOut} style={styles.grow} />
            </View>
          </View>
        )}
        {(!account || state === 'login') && <AccessForm />}
        {account && state !== 'login' && <LinkCard />}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, gap: 16, ...column },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.card, padding: 16, gap: 16 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  grow: { flexGrow: 1 },
  error: { color: colors.danger, fontSize: 15, lineHeight: 21 },
});
