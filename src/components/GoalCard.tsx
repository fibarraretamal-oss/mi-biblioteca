import { useNavigation } from '@react-navigation/native';
import { StyleSheet, Text, View } from 'react-native';
import { formatNumber, readInYear } from '../domain/books';
import type { Book, Goal } from '../domain/types';
import { colors, fonts, radius, type } from '../theme';
import { Button } from './Button';

const targetOf = (goals: Goal[], year: number) => goals.find((g) => g.year === year)?.target ?? 0;

export function GoalBar({ done, target, color = colors.orange, name }: { done: number; target: number; color?: string; name?: string }) {
  const left = target - done;
  const status = left > 0 ? `${left === 1 ? 'Falta' : 'Faltan'} ${formatNumber(left)}` : left === 0 ? 'Meta cumplida' : `Meta superada por ${formatNumber(-left)}`;
  return (
    <View style={styles.goal}>
      {name && <Text style={type.label}>{name}</Text>}
      <View style={styles.row}>
        <Text style={styles.value}>{formatNumber(done)} de {formatNumber(target)}</Text>
        <Text style={type.small}>{status}</Text>
      </View>
      <View style={styles.track} accessibilityRole="progressbar" accessibilityLabel={`Meta de lectura${name ? ` de ${name}` : ''}`} accessibilityValue={{ min: 0, max: target, now: Math.min(done, target) }}>
        <View style={[styles.fill, { width: `${Math.min(100, (done / target) * 100)}%`, backgroundColor: color }]} />
      </View>
    </View>
  );
}

/** Mi meta del año, en Leídos. */
export function GoalCard({ books, goals }: { books: Book[]; goals: Goal[] }) {
  const navigation = useNavigation();
  const year = new Date().getFullYear();
  const target = targetOf(goals, year);
  const next = targetOf(goals, year + 1);
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <Text style={type.cardTitle} accessibilityRole="header">Meta {year}</Text>
        {next > 0 && <Text style={type.small}>Meta {year + 1}: {formatNumber(next)}</Text>}
      </View>
      {target > 0 ? <GoalBar done={readInYear(books, year)} target={target} /> : <Text style={type.body}>Ponte una meta de libros leídos al año y sigue tu avance aquí.</Text>}
      <Button label={target > 0 || next > 0 ? 'Cambiar meta' : 'Poner meta'} kind={target > 0 || next > 0 ? 'secondary' : 'primary'} icon="flag-outline" onPress={() => navigation.navigate('Goal')} />
    </View>
  );
}

/** Las metas de los dos y la suma, en Juntos. */
export function JointGoalCard({ books, goals, partnerBooks, partnerGoals, me, other }: {
  books: Book[]; goals: Goal[]; partnerBooks: Book[]; partnerGoals: Goal[]; me: string; other: string;
}) {
  const navigation = useNavigation();
  const year = new Date().getFullYear();
  const [mine, theirs] = [targetOf(goals, year), targetOf(partnerGoals, year)];
  const [myRead, theirRead] = [readInYear(books, year), readInYear(partnerBooks, year)];
  const without = (name: string, read: number) => <Text style={type.body}>{name}: {formatNumber(read)} {read === 1 ? 'leído' : 'leídos'}, sin meta.</Text>;
  return (
    <View style={styles.card}>
      <Text style={type.title} accessibilityRole="header">Meta {year}</Text>
      {mine > 0 ? <GoalBar name={me} done={myRead} target={mine} color={colors.mine} /> : without(me, myRead)}
      {theirs > 0 ? <GoalBar name={other} done={theirRead} target={theirs} color={colors.theirs} /> : without(other, theirRead)}
      {mine > 0 && theirs > 0 && <Text style={[type.label, styles.total]}>Entre los dos: {formatNumber(myRead + theirRead)} de {formatNumber(mine + theirs)}</Text>}
      <Button label={mine > 0 ? 'Cambiar mi meta' : 'Poner mi meta'} kind="secondary" icon="flag-outline" onPress={() => navigation.navigate('Goal')} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.card, padding: 16, gap: 12 },
  goal: { gap: 4 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 12 },
  value: { fontFamily: fonts.title, fontSize: 20, lineHeight: 27, color: colors.text },
  track: { height: 10, borderRadius: 5, backgroundColor: colors.border, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 5 },
  total: { textAlign: 'center' },
});
