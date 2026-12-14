import { StyleSheet, Text, type TextProps } from 'react-native';

import { START_ALIGN, useLanguage } from '../i18n';

/**
 * Text aligned to the start of the active language: right in Arabic (RTL), left in English (LTR).
 * The layout direction is applied in JS on the app root, and 'start' follows it on Android and iOS.
 * writingDirection keeps iOS paragraph direction in step. A caller's style can still override
 * textAlign (for example centered numbers).
 */
export function DirText({ style, ...props }: TextProps) {
  const { direction } = useLanguage();
  return <Text {...props} style={[{ textAlign: START_ALIGN, writingDirection: direction }, StyleSheet.flatten(style)]} />;
}
