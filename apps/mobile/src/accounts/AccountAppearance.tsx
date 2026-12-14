import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { useTranslation } from '../i18n';
import { ACCOUNT_COLOR_NAMES, type AccountColor, accountColors, colors, isAccountColor } from '../theme';

export const ACCOUNT_ICON_NAMES = ['store', 'branch', 'online', 'personal'] as const;
export type AccountIconName = (typeof ACCOUNT_ICON_NAMES)[number];

export function isAccountIcon(value: string | null): value is AccountIconName {
  return value !== null && (ACCOUNT_ICON_NAMES as readonly string[]).includes(value);
}

/** Small built-in glyphs drawn with the existing SVG library (no icon font or extra dependency). */
function Glyph({ name, color }: { name: AccountIconName; color: string }) {
  const stroke = { stroke: color, strokeWidth: 1.8, fill: 'none', strokeLinejoin: 'round' as const };
  switch (name) {
    case 'store':
      return <Path d="M4 9l1.5-5h13L20 9M5 9v11h14V9M4 9h16M10 20v-6h4v6" {...stroke} />;
    case 'branch':
      return <Path d="M4 20V8l8-4 8 4v12M4 20h16M8 20v-7M12 20v-7M16 20v-7" {...stroke} />;
    case 'online':
      return (
        <>
          <Rect x={4} y={5} width={16} height={11} rx={1.5} {...stroke} />
          <Path d="M2 19h20" {...stroke} />
        </>
      );
    case 'personal':
      return (
        <>
          <Circle cx={12} cy={8} r={3.5} {...stroke} />
          <Path d="M5 20c0-3.9 3.1-6.5 7-6.5s7 2.6 7 6.5" {...stroke} />
        </>
      );
  }
}

/** The account's icon in its color. Display only: never used for matching or totals. */
export function AccountBadge({ color, icon, size = 40 }: { color: string | null; icon: string | null; size?: number }) {
  const background = accountColors[isAccountColor(color) ? color : 'green'];
  return (
    <View style={[styles.badge, { width: size, height: size, borderRadius: size / 2, backgroundColor: background }]}>
      <Svg width={size * 0.6} height={size * 0.6} viewBox="0 0 24 24">
        <Glyph name={isAccountIcon(icon) ? icon : 'store'} color={colors.onPrimary} />
      </Svg>
    </View>
  );
}

interface PickerProps {
  color: AccountColor;
  icon: AccountIconName;
  onChange: (color: AccountColor, icon: AccountIconName) => void;
}

export function AppearancePicker({ color, icon, onChange }: PickerProps) {
  const { t } = useTranslation('accounts');
  return (
    <View style={styles.picker}>
      <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={t('color')}>
        {ACCOUNT_COLOR_NAMES.map((name) => (
          <Pressable
            key={name}
            testID={`color-${name}`}
            accessibilityRole="radio"
            accessibilityState={{ selected: name === color }}
            accessibilityLabel={t(`color_${name}`)}
            onPress={() => onChange(name, icon)}
            style={[styles.swatch, { backgroundColor: accountColors[name] }, name === color && styles.selected]}
          />
        ))}
      </View>
      <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={t('icon')}>
        {ACCOUNT_ICON_NAMES.map((name) => (
          <Pressable
            key={name}
            testID={`icon-${name}`}
            accessibilityRole="radio"
            accessibilityState={{ selected: name === icon }}
            accessibilityLabel={t(`icon_${name}`)}
            onPress={() => onChange(color, name)}
            style={[styles.iconOption, name === icon && styles.selected]}
          >
            <AccountBadge color={color} icon={name} size={36} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { alignItems: 'center', justifyContent: 'center' },
  picker: { gap: 10 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  swatch: { width: 40, height: 40, borderRadius: 20, minWidth: 48, minHeight: 48 },
  iconOption: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 24 },
  selected: { borderWidth: 3, borderColor: colors.text },
});
