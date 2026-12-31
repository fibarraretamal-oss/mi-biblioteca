import { StyleSheet, Text, View } from 'react-native';
import { formatPercent, pageText, progressPercent } from '../domain/books';
import { colors, fonts, type } from '../theme';

export function ProgressBar({ page, total }: { page: number; total: number }) {
  const percent = progressPercent(page, total);
  return (
    <View>
      <View style={styles.row}>
        <Text style={styles.percent}>{formatPercent(page, total)}</Text>
        <Text style={type.small}>{pageText(page, total)}</Text>
      </View>
      <View
        style={styles.track}
        accessibilityRole="progressbar"
        accessibilityLabel="Avance de lectura"
        accessibilityValue={{ min: 0, max: 100, now: Math.round(percent) }}
      >
        <View style={[styles.fill, { width: `${percent}%` }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', marginBottom: 6 },
  percent: { fontFamily: fonts.title, fontSize: 22, lineHeight: 29, color: colors.blue },
  track: { height: 10, borderRadius: 5, backgroundColor: colors.orangeSoft, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 5, backgroundColor: colors.orange },
});
