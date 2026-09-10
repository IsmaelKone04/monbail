import { type ReactNode, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { cardShadow, colors, font, fonts, lineHeight, radius, spacing, TONE_PALETTE } from '@/theme';
import type { Tone } from '@/lib/labels';

// ── Mise en page ────────────────────────────────────────────────────────────

export function Screen({
  children,
  scroll = true,
  refreshing,
  onRefresh,
  edges = ['top'],
}: {
  children: ReactNode;
  scroll?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  edges?: ('top' | 'bottom')[];
}) {
  if (!scroll) {
    return (
      <SafeAreaView style={styles.screen} edges={edges}>
        <View style={styles.screenInner}>{children}</View>
      </SafeAreaView>
    );
  }
  return (
    <SafeAreaView style={styles.screen} edges={edges}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={Boolean(refreshing)}
              onRefresh={onRefresh}
              tintColor={colors.faint}
              colors={[colors.brand]}
            />
          ) : undefined
        }
      >
        <View style={styles.screenInner}>{children}</View>
      </ScrollView>
    </SafeAreaView>
  );
}

export function Card({
  children,
  style,
  onPress,
}: {
  children: ReactNode;
  style?: ViewStyle;
  onPress?: () => void;
}) {
  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => [styles.card, pressed && styles.cardPressed, style]}
      >
        {children}
      </Pressable>
    );
  }
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Divider({ inset = false }: { inset?: boolean }) {
  return <View style={[styles.divider, inset && styles.dividerInset]} />;
}

/**
 * En-tête de page — reprend l'API `PageHeader` du web : filet supérieur
 * (« eyebrow ») en petites capitales espacées, titre serré, description douce.
 */
export function PageHeader({
  eyebrow,
  title,
  description,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
}) {
  return (
    <View style={styles.pageHeader}>
      {eyebrow ? <Text style={styles.eyebrow}>{eyebrow.toUpperCase()}</Text> : null}
      <Text style={styles.pageTitle}>{title}</Text>
      {description ? <Text style={styles.pageDescription}>{description}</Text> : null}
    </View>
  );
}

// ── Typographie ─────────────────────────────────────────────────────────────

export function Title({ children }: { children: ReactNode }) {
  return <Text style={styles.title}>{children}</Text>;
}

export function Subtitle({ children }: { children: ReactNode }) {
  return <Text style={styles.subtitle}>{children}</Text>;
}

export function Body({ children, muted }: { children: ReactNode; muted?: boolean }) {
  return <Text style={[styles.body, muted && styles.bodyMuted]}>{children}</Text>;
}

export function Label({ children }: { children: ReactNode }) {
  return <Text style={styles.label}>{children}</Text>;
}

/**
 * Ligne clé/valeur d'un récapitulatif financier — valeur tabulaire alignée à
 * droite, séparateur discret optionnel pour les totaux.
 */
export function DataRow({
  label,
  value,
  strong = false,
  divider = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
  divider?: boolean;
}) {
  return (
    <View style={[styles.dataRow, divider && styles.dataRowDivider]}>
      <Text style={[styles.dataLabel, strong && styles.dataStrongLabel]}>{label}</Text>
      <Text style={[styles.dataValue, strong && styles.dataStrongValue]}>{value}</Text>
    </View>
  );
}

// ── Interactions ────────────────────────────────────────────────────────────

type ButtonVariant = 'primary' | 'brand' | 'dark' | 'secondary' | 'ghost' | 'danger';

export function Button({
  title,
  onPress,
  variant = 'primary',
  disabled,
  loading,
}: {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
}) {
  const isDisabled = disabled || loading;
  const light = variant === 'primary' || variant === 'brand' || variant === 'dark' || variant === 'danger';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(isDisabled), busy: Boolean(loading) }}
      onPress={onPress}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.btn,
        variant === 'primary' && styles.btnPrimary,
        variant === 'brand' && styles.btnPrimary,
        variant === 'dark' && styles.btnDark,
        variant === 'secondary' && styles.btnSecondary,
        variant === 'ghost' && styles.btnGhost,
        variant === 'danger' && styles.btnDanger,
        pressed && !isDisabled && styles.btnPressed,
        isDisabled && styles.btnDisabled,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={light ? colors.onDark : colors.ink} />
      ) : (
        <Text
          style={[
            styles.btnText,
            light && styles.btnTextLight,
            variant === 'secondary' && styles.btnTextInk,
            variant === 'ghost' && styles.btnTextMuted,
          ]}
        >
          {title}
        </Text>
      )}
    </Pressable>
  );
}

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.field}>
      <Label>{label}</Label>
      {children}
      {error ? (
        <Text style={styles.fieldError}>{error}</Text>
      ) : hint ? (
        <Text style={styles.fieldHint}>{hint}</Text>
      ) : null}
    </View>
  );
}

export function Input(props: TextInputProps) {
  const [focused, setFocused] = useState(false);
  return (
    <TextInput
      placeholderTextColor={colors.faint}
      selectionColor={colors.brand}
      {...props}
      onFocus={(e) => {
        setFocused(true);
        props.onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        props.onBlur?.(e);
      }}
      style={[
        styles.input,
        props.multiline && styles.inputMultiline,
        focused && styles.inputFocused,
        props.style,
      ]}
    />
  );
}

/**
 * Sélecteur segmenté — conteneur « sunken », option active sur surface claire
 * avec ombre légère. Remplace les rangées de `Pressable` bricolées.
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <View style={styles.segmented}>
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(opt.value)}
            style={[styles.segment, active && styles.segmentActive]}
          >
            <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{opt.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Pastille sélectionnable (filtres communes, opérateurs Mobile Money…). */
export function Pill({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[styles.pill, active && styles.pillActive]}
    >
      <Text style={[styles.pillText, active && styles.pillTextActive]}>{label}</Text>
    </Pressable>
  );
}

// ── Retours d'état ──────────────────────────────────────────────────────────

export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  const palette = TONE_PALETTE[tone];
  return (
    <View style={[styles.badge, { backgroundColor: palette.bg }]}>
      <Text style={[styles.badgeText, { color: palette.fg }]}>{children}</Text>
    </View>
  );
}

export function Alert({
  tone = 'brand',
  title,
  children,
}: {
  tone?: Tone;
  title?: string;
  children: ReactNode;
}) {
  const palette = TONE_PALETTE[tone];
  return (
    <View style={[styles.alert, { backgroundColor: palette.bg }]}>
      {title ? <Text style={[styles.alertTitle, { color: palette.fg }]}>{title}</Text> : null}
      <Text style={[styles.alertBody, { color: palette.fg }]}>{children}</Text>
    </View>
  );
}

export function Loader({ label }: { label?: string }) {
  return (
    <View style={styles.loader} accessibilityRole="progressbar" accessibilityLabel="Chargement">
      <ActivityIndicator color={colors.faint} />
      {label ? <Text style={styles.loaderLabel}>{label}</Text> : null}
    </View>
  );
}

export function EmptyState({
  title,
  hint,
  action,
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <View style={styles.empty}>
      <Text style={styles.emptyTitle}>{title}</Text>
      {hint ? <Text style={styles.emptyHint}>{hint}</Text> : null}
      {action ? <View style={styles.emptyAction}>{action}</View> : null}
    </View>
  );
}

export function ErrorNote({ message }: { message: string }) {
  return <Alert tone="danger">{message}</Alert>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  screenInner: { flex: 1, padding: 20, gap: spacing.lg },
  scrollContent: { flexGrow: 1 },

  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    padding: 18,
    gap: spacing.md,
    ...cardShadow,
  },
  cardPressed: { opacity: 0.96, transform: [{ scale: 0.995 }] },

  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.line },
  dividerInset: { marginHorizontal: -18 },

  pageHeader: { gap: 6 },
  eyebrow: {
    fontFamily: fonts.medium,
    fontSize: 11,
    letterSpacing: 1.4,
    color: colors.faint,
  },
  pageTitle: {
    fontFamily: fonts.semibold,
    fontSize: font.h1,
    lineHeight: lineHeight.h1,
    letterSpacing: -0.5,
    color: colors.ink,
  },
  pageDescription: {
    fontFamily: fonts.regular,
    fontSize: font.body,
    lineHeight: lineHeight.body,
    color: colors.muted,
    marginTop: 2,
  },

  title: {
    fontFamily: fonts.semibold,
    fontSize: font.h1,
    lineHeight: lineHeight.h1,
    letterSpacing: -0.5,
    color: colors.ink,
  },
  subtitle: {
    fontFamily: fonts.semibold,
    fontSize: font.h3,
    letterSpacing: -0.2,
    color: colors.ink,
  },
  body: {
    fontFamily: fonts.regular,
    fontSize: font.body,
    color: colors.ink,
    lineHeight: lineHeight.body,
  },
  bodyMuted: { color: colors.muted },
  label: {
    fontFamily: fonts.medium,
    fontSize: font.small,
    color: colors.muted,
  },

  dataRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: spacing.md,
  },
  dataRowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
    paddingTop: spacing.sm,
    marginTop: 2,
  },
  dataLabel: { fontFamily: fonts.regular, fontSize: font.small, color: colors.muted, flexShrink: 1 },
  dataValue: {
    fontFamily: fonts.medium,
    fontSize: font.small,
    color: colors.ink,
    textAlign: 'right',
    flexShrink: 1,
    fontVariant: ['tabular-nums'],
  },
  dataStrongLabel: { fontFamily: fonts.semibold, color: colors.ink, fontSize: font.body },
  dataStrongValue: { fontFamily: fonts.semibold, color: colors.ink, fontSize: font.body },

  btn: {
    minHeight: 50,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  btnPrimary: { backgroundColor: colors.brand },
  btnDark: { backgroundColor: colors.ink },
  btnSecondary: {
    backgroundColor: colors.sunken,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  btnGhost: { backgroundColor: 'transparent', minHeight: 44 },
  btnDanger: { backgroundColor: colors.danger },
  btnPressed: { opacity: 0.9 },
  btnDisabled: { opacity: 0.4 },
  btnText: { fontFamily: fonts.semibold, fontSize: font.body, letterSpacing: -0.1 },
  btnTextLight: { color: colors.onDark },
  btnTextInk: { color: colors.ink },
  btnTextMuted: { color: colors.muted },

  field: { gap: spacing.xs },
  fieldError: { fontFamily: fonts.regular, fontSize: font.small, color: colors.danger },
  fieldHint: { fontFamily: fonts.regular, fontSize: font.small, color: colors.faint },

  input: {
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'transparent',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontFamily: fonts.regular,
    fontSize: font.body,
    color: colors.ink,
    backgroundColor: colors.sunken,
  },
  inputFocused: {
    backgroundColor: colors.surface,
    borderColor: colors.brand,
  },
  inputMultiline: { minHeight: 96, paddingTop: spacing.sm, textAlignVertical: 'top' },

  segmented: {
    flexDirection: 'row',
    backgroundColor: colors.sunken,
    borderRadius: radius.md,
    padding: 4,
    gap: 4,
  },
  segment: {
    flex: 1,
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
    alignItems: 'center',
  },
  segmentActive: {
    backgroundColor: colors.surface,
    shadowColor: '#14161B',
    shadowOpacity: 0.06,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  segmentText: { fontFamily: fonts.medium, fontSize: font.small, color: colors.muted },
  segmentTextActive: { color: colors.ink, fontFamily: fonts.semibold },

  pill: {
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
  },
  pillActive: { backgroundColor: colors.ink, borderColor: colors.ink },
  pillText: { fontFamily: fonts.medium, fontSize: font.small, color: colors.muted },
  pillTextActive: { color: colors.onDark },

  badge: {
    alignSelf: 'flex-start',
    borderRadius: radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  badgeText: {
    fontFamily: fonts.semibold,
    fontSize: font.tiny,
    letterSpacing: 0.3,
  },
  alert: { borderRadius: radius.md, padding: spacing.md, gap: spacing.xs },
  alertTitle: { fontFamily: fonts.semibold, fontSize: font.small },
  alertBody: { fontFamily: fonts.regular, fontSize: font.small, lineHeight: lineHeight.small },

  loader: { paddingVertical: 96, alignItems: 'center', gap: spacing.sm },
  loaderLabel: { fontFamily: fonts.regular, fontSize: font.small, color: colors.muted },

  empty: {
    paddingVertical: 56,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    gap: spacing.xs,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.lineStrong,
    borderStyle: 'dashed',
  },
  emptyTitle: {
    fontFamily: fonts.semibold,
    fontSize: font.body,
    color: colors.ink,
    textAlign: 'center',
  },
  emptyHint: {
    fontFamily: fonts.regular,
    fontSize: font.small,
    color: colors.muted,
    textAlign: 'center',
  },
  emptyAction: { marginTop: spacing.md, alignSelf: 'stretch' },
});
