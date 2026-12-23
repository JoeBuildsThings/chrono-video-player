import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as Clipboard from 'expo-clipboard';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { C, T } from '../ui/tokens';
import { pillStyles } from '../ui/common/ScreenHeader';

export interface ReportAction {
  label: string;
  hint: string;
  onPress: () => void;
}

interface ReportViewProps {
  title: string;
  subtitle: string;
  report: string;
  /** Shown next to Copy, as the primary action. */
  action: ReportAction;
}

/**
 * Full screen report used by the crash screen and the error boundary fallback. It renders
 * outside App, so it brings its own safe area provider and status bar.
 */
export const ReportView: React.FC<ReportViewProps> = ({ title, subtitle, report, action }) => {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const copy = async () => {
    try {
      await Clipboard.setStringAsync(report);
      setCopied(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable: the text is still selectable.
    }
  };

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <SafeAreaView style={styles.root} edges={['top', 'bottom', 'left', 'right']}>
        <View style={styles.header}>
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          <Text style={styles.subtitle}>{subtitle}</Text>
        </View>

        <ScrollView
          style={styles.card}
          contentContainerStyle={styles.cardContent}
          accessibilityLabel="Report text"
        >
          <Text style={styles.report} selectable>
            {report}
          </Text>
        </ScrollView>

        <View style={styles.actions}>
          <Pressable
            style={[pillStyles.tonal, styles.button]}
            onPress={copy}
            accessibilityRole="button"
            accessibilityLabel={copied ? 'Copied' : 'Copy report'}
            accessibilityHint="Copies the report so you can paste it in a message"
          >
            <Text style={pillStyles.tonalText}>{copied ? 'Copied' : 'Copy'}</Text>
          </Pressable>
          <Pressable
            style={[pillStyles.primary, styles.button]}
            onPress={action.onPress}
            accessibilityRole="button"
            accessibilityLabel={action.label}
            accessibilityHint={action.hint}
          >
            <Text style={pillStyles.primaryText}>{action.label}</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.ink },
  header: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 16 },
  title: { ...T.display, fontSize: 32 },
  subtitle: { ...T.label, marginTop: 8, lineHeight: 19 },
  card: { flex: 1, marginHorizontal: 16, borderRadius: 24, backgroundColor: C.s1 },
  cardContent: { padding: 16 },
  report: { color: C.fg, fontFamily: 'monospace', fontSize: 11.5, lineHeight: 16 },
  actions: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingVertical: 16 },
  button: { flex: 1 },
});
