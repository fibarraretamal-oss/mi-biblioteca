import { useNavigation } from '@react-navigation/native';
import { useState } from 'react';
import { sortBooks, SECTION_NAME, stateLabel } from '../domain/books';
import { linkedTo } from '../domain/joint';
import type { Book } from '../domain/types';
import { sameWork } from '../domain/works';
import { Alert } from '../platform/alert';
import { useLibrary } from '../state/Library';
import { useSync } from '../sync/Sync';
import { Button } from './Button';
import { OptionSheet } from './OptionSheet';
import type { Option } from './OptionSheet';

/** Acciones sobre un libro de la otra persona. Crean o cambian mi registro; el suyo no se toca. */
export function AdoptButton({ book }: { book: Book }) {
  const { books, adopt } = useLibrary();
  const { partner } = useSync();
  const navigation = useNavigation();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const mine = linkedTo(book, books);
  const similar = mine ? undefined : sortBooks(books.filter((b) => sameWork(b, book)), 'movement')[0];
  const shared = mine?.ownership === 'compartido' || book.ownership === 'compartido';

  const run = (as: 'leido' | 'leyendo' | 'compartido') => async () => {
    if (busy) return;
    setBusy(true);
    try {
      const saved = await adopt(book, as);
      if (as === 'leido') navigation.navigate('Review', { bookId: saved.id, justFinished: true });
    } catch {
      Alert.alert('No se guardó el cambio', 'Inténtalo otra vez.');
    } finally {
      setBusy(false);
    }
  };

  const options: Option[] = [];
  if (mine) options.push({ label: 'Ver mi registro', detail: `Lo tienes en ${SECTION_NAME[mine.status]}.`, icon: 'open-outline', onPress: () => navigation.navigate('Detail', { bookId: mine.id }) });
  if (similar) options.push({ label: 'Ver el mío', detail: `"${similar.title}" · ${stateLabel(similar)}`, icon: 'open-outline', onPress: () => navigation.navigate('Detail', { bookId: similar.id }) });
  if (mine?.status !== 'leido') options.push({ label: 'Ya lo leí', detail: 'Pasa a tus Leídos y puedes calificarlo.', icon: 'checkmark-done-outline', onPress: run('leido') });
  if (mine?.status !== 'leyendo') options.push({ label: mine?.status === 'leido' ? 'Lo estoy leyendo otra vez' : 'Lo estoy leyendo', detail: 'Pasa a tu sección Leyendo.', icon: 'book-outline', onPress: run('leyendo') });
  if (book.status !== 'deseado' && mine?.ownership !== 'compartido') {
    options.push({ label: 'Es de los dos', detail: 'Aparece también en Mis libros y cuenta una sola vez en el total de ambos.', icon: 'people-outline', onPress: run('compartido') });
  }

  const owner = partner?.name ?? 'la otra persona';
  const message = similar
    ? 'Ya tienes un libro con ese título. Si es otro ejemplar, puedes registrar este aparte.'
    : shared ? undefined : `Sigue siendo de ${owner}, a menos que elijas "Es de los dos".`;
  return (
    <>
      <Button
        label={mine ? `Ya está en ${SECTION_NAME[mine.status]}` : 'Marcar este libro'}
        icon={mine ? 'checkmark-circle-outline' : 'add-circle-outline'}
        kind="secondary"
        disabled={busy}
        accessibilityLabel={mine ? `Ya está en ${SECTION_NAME[mine.status]}: ${book.title}` : `Marcar ${book.title}`}
        onPress={() => setOpen(true)}
      />
      {open && <OptionSheet title={book.title} message={message} options={options} onClose={() => setOpen(false)} />}
    </>
  );
}
