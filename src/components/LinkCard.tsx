import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Alert } from '../platform/alert';
import { useSync } from '../sync/Sync';
import { colors, fonts, radius, type } from '../theme';
import { Button } from './Button';
import { Field } from './Field';

/** Vincula esta cuenta con la de la otra persona mediante un código. */
export function LinkCard() {
  const { partner, inviteCode, createInvite, acceptInvite, leavePartner } = useSync();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (task: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await task();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Inténtalo otra vez.');
    } finally {
      setBusy(false);
    }
  };

  if (partner) {
    const confirm = () =>
      Alert.alert(`¿Desvincular a ${partner.name}?`, 'Dejarán de ver los libros del otro. Pueden vincularse de nuevo con otro código.', [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Desvincular', style: 'destructive', onPress: () => void run(leavePartner) },
      ]);
    return (
      <View style={styles.card}>
        <Text style={type.title} accessibilityRole="header">Tu cuenta está vinculada con {partner.name}</Text>
        <Text style={type.body}>{partner.name} ve tus libros, tu avance y tus reseñas, y tú los suyos. Ninguno puede cambiar lo del otro.</Text>
        {error && <Text style={styles.error}>{error}</Text>}
        <Button label="Desvincular" kind="danger" disabled={busy} onPress={confirm} />
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <Text style={type.title} accessibilityRole="header">Vincular a la otra persona</Text>
      <Text style={type.body}>Uno crea un código y el otro lo escribe en su app. Al vincularse, cada uno verá los libros, el avance y las reseñas del otro.</Text>
      {inviteCode ? (
        <View style={styles.codeBox}>
          <Text style={styles.code} selectable accessibilityLabel={`Código ${inviteCode.split('').join(' ')}`}>{inviteCode.slice(0, 4)}-{inviteCode.slice(4)}</Text>
          <Text style={[type.small, styles.center]}>Compártelo con la otra persona. Sirve una vez y vence a los 7 días.</Text>
        </View>
      ) : (
        <Button label="Crear código" icon="key-outline" disabled={busy} onPress={() => void run(createInvite)} />
      )}
      <Field label="Tengo un código" value={code} onChangeText={setCode} autoCapitalize="characters" autoCorrect={false} maxLength={12} placeholder="ABCD-2345" />
      {error && <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text>}
      <Button label="Vincular" kind="secondary" disabled={busy || code.replace(/[^A-Za-z0-9]/g, '').length !== 8} onPress={() => void run(() => acceptInvite(code))} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.card, padding: 16, gap: 14 },
  codeBox: { backgroundColor: colors.background, borderRadius: radius.control, padding: 14, gap: 6 },
  code: { fontFamily: fonts.title, fontSize: 30, lineHeight: 40, letterSpacing: 2, textAlign: 'center', color: colors.text },
  center: { textAlign: 'center' },
  error: { color: colors.danger, fontSize: 15, lineHeight: 21 },
});
