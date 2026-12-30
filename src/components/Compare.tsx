import { StyleSheet, Text, View } from 'react-native';
import { formatNumber } from '../domain/books';
import type { MonthPair } from '../domain/compare';
import { colors, type } from '../theme';

/** Quién es cada color. Va junto a todos los gráficos. */
export function Legend({ mine, theirs }: { mine: string; theirs: string }) {
  return (
    <View style={styles.legend}>
      {[[mine, colors.mine], [theirs, colors.theirs]].map(([name, color], i) => (
        <View key={i} style={styles.legendItem}>
          <View style={[styles.swatch, { backgroundColor: color }]} />
          <Text style={type.small} numberOfLines={1}>{name}</Text>
        </View>
      ))}
    </View>
  );
}

function Bar({ value, max, color, text }: { value: number; max: number; color: string; text: string }) {
  const share = max > 0 ? value / max : 0;
  return (
    <View style={styles.barRow}>
      <View style={styles.barSpace}>
        <View style={{ flex: share, minWidth: value > 0 ? 3 : 0, height: 12, backgroundColor: color, borderTopRightRadius: 4, borderBottomRightRadius: 4 }} />
        <Text style={styles.value}>{text}</Text>
        <View style={{ flex: 1 - share }} />
      </View>
    </View>
  );
}

/** Dos barras con la misma escala, una por persona. */
export function BarPair({ label, mine, theirs, format = formatNumber, max }: {
  label: string; mine: number; theirs: number; format?: (n: number) => string; max?: number;
}) {
  const top = max ?? Math.max(mine, theirs);
  return (
    <View style={styles.pair} accessible accessibilityLabel={`${label}: yo ${format(mine)}, la otra persona ${format(theirs)}`}>
      <Text style={type.body}>{label}</Text>
      <Bar value={mine} max={top} color={colors.mine} text={format(mine)} />
      <Bar value={theirs} max={top} color={colors.theirs} text={format(theirs)} />
    </View>
  );
}

const PLOT = 120;
const compact = (n: number) => (n >= 1000 ? `${String(Math.round(n / 100) / 10).replace('.', ',')}k` : String(n));

/** Columnas por mes. Cada valor va escrito sobre su columna, por eso no lleva eje vertical. */
export function MonthChart({ months }: { months: MonthPair[] }) {
  const max = Math.max(1, ...months.flatMap((m) => [m.mine, m.theirs]));
  const column = (value: number, color: string) => (
    <View style={styles.column}>
      {value > 0 && <Text style={styles.cap} maxFontSizeMultiplier={1.1} numberOfLines={1}>{compact(value)}</Text>}
      <View style={{ width: 14, height: value > 0 ? Math.max(3, (value / max) * PLOT) : 0, backgroundColor: color, borderTopLeftRadius: 4, borderTopRightRadius: 4 }} />
    </View>
  );
  return (
    <View>
      <View style={styles.plot}>
        {months.map((m) => (
          <View key={`${m.year}-${m.label}`} style={styles.month} accessible accessibilityLabel={`${m.label} ${m.year}: yo ${m.mine}, la otra persona ${m.theirs}`}>
            {column(m.mine, colors.mine)}
            {column(m.theirs, colors.theirs)}
          </View>
        ))}
      </View>
      <View style={styles.axis}>
        {months.map((m) => <Text key={`${m.year}-${m.label}`} style={[type.small, styles.tick]}>{m.label}</Text>)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 4 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  swatch: { width: 12, height: 12, borderRadius: 3 },
  pair: { gap: 2 },
  barRow: { flexDirection: 'row' },
  barSpace: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  // Ancho fijo: así el largo de las barras es proporcional aunque los números tengan distinto largo.
  value: { width: 62, paddingLeft: 6, fontSize: 14, lineHeight: 19, fontWeight: '700', color: colors.text },
  plot: { flexDirection: 'row', alignItems: 'flex-end', height: PLOT + 22, borderBottomWidth: 1, borderBottomColor: colors.border },
  month: { flex: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end', gap: 2 },
  // La etiqueta puede ser más ancha que la columna sin moverla.
  column: { width: 22, alignItems: 'center' },
  cap: { fontSize: 11, lineHeight: 15, color: colors.text, textAlign: 'center' },
  axis: { flexDirection: 'row', marginTop: 4 },
  tick: { flex: 1, textAlign: 'center' },
});
