import { useNavigation } from '@react-navigation/native';
import { useEffect, useState } from 'react';
import { Keyboard, StyleSheet, Text, TextInput, View } from 'react-native';
import { Alert } from '../platform/alert';
import { parseInteger } from '../domain/books';
import type { Book } from '../domain/types';
import { useLibrary } from '../state/Library';
import { colors, radius, TOUCH, type } from '../theme';
import { Button } from './Button';
import { ProgressBar } from './ProgressBar';

/** Barra de avance y campo de página. La barra se mueve mientras se escribe. */
export function PageUpdater({ book }: { book: Book }) {
  const { savePage } = useLibrary();
  const navigation = useNavigation();
  const [text, setText] = useState(String(book.currentPage));
  const [busy, setBusy] = useState(false);

  useEffect(() => setText(String(book.currentPage)), [book.currentPage]);

  const page = parseInteger(text);
  const valid = page !== null && page <= book.totalPages;
  const changed = valid && page !== book.currentPage;

  const save = async () => {
    if (!changed || busy) return;
    Keyboard.dismiss();
    setBusy(true);
    try {
      const saved = await savePage(book, page);
      if (saved.status === 'leido') navigation.navigate('Review', { bookId: book.id, justFinished: true });
    } catch {
      Alert.alert('No se guardó la página', 'Inténtalo otra vez.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.box}>
      <ProgressBar page={valid ? page : book.currentPage} total={book.totalPages} />
      <View style={styles.row}>
        <Text style={type.label}>Voy en la página</Text>
        <TextInput
          value={text}
          onChangeText={setText}
          onSubmitEditing={save}
          keyboardType="number-pad"
          returnKeyType="done"
          selectTextOnFocus
          maxLength={6}
          accessibilityLabel={`Página actual de ${book.title}`}
          style={[styles.input, !valid && text !== '' && { borderColor: colors.danger }]}
        />
        <Button label="Guardar" onPress={save} disabled={!changed || busy} style={styles.button} accessibilityLabel={`Guardar página de ${book.title}`} />
      </View>
      {!valid && text !== '' && <Text style={styles.error}>Escribe un número entre 0 y {book.totalPages}.</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  input: {
    minWidth: 72, flexGrow: 1, minHeight: TOUCH, borderWidth: 1.5, borderColor: colors.border, borderRadius: radius.control,
    backgroundColor: colors.surfaceSoft, textAlign: 'center', fontSize: 17, fontWeight: '700', color: colors.text,
  },
  button: { flexGrow: 1 },
  error: { color: colors.danger, fontSize: 13, lineHeight: 18 },
});
