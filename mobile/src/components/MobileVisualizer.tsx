import React, { useRef } from 'react';
import {
  Animated,
  PanResponder,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Speech from 'expo-speech';
import { Volume2 } from 'lucide-react-native';
import type { ExecutionEvent } from '../../../shared/types';

interface Props {
  event: ExecutionEvent;
  stepIndex: number;
  totalSteps: number;
  onPrev: () => void;
  onNext: () => void;
}

export const MobileVisualizer: React.FC<Props> = ({
  event,
  stepIndex,
  totalSteps,
  onPrev,
  onNext,
}) => {
  const slideAnim = useRef(new Animated.Value(0)).current;

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_evt, gestureState) => Math.abs(gestureState.dx) > 20,
      onPanResponderRelease: (_evt, gestureState) => {
        if (gestureState.dx < -40) {
          Animated.sequence([
            Animated.timing(slideAnim, { toValue: -12, duration: 90, useNativeDriver: true }),
            Animated.spring(slideAnim, { toValue: 0, useNativeDriver: true }),
          ]).start();
          onNext();
        } else if (gestureState.dx > 40) {
          Animated.sequence([
            Animated.timing(slideAnim, { toValue: 12, duration: 90, useNativeDriver: true }),
            Animated.spring(slideAnim, { toValue: 0, useNativeDriver: true }),
          ]).start();
          onPrev();
        }
      },
    })
  ).current;

  const locals = event.stack.flatMap((f) => f.locals);

  return (
    <Animated.View
      {...panResponder.panHandlers}
      style={[styles.card, { transform: [{ translateX: slideAnim }] }]}
    >
      <View style={styles.headerRow}>
        <Text style={styles.badge}>{event.conceptTag.toUpperCase()}</Text>
        <Text style={styles.stepText}>
          Step {stepIndex + 1} / {totalSteps} (Line {event.line})
        </Text>
      </View>

      <Text style={styles.codeBox}>{event.codeLine || event.eventType}</Text>

      <Text style={styles.explanation}>{event.explanation.beginner}</Text>

      <TouchableOpacity
        style={styles.speakBtn}
        onPress={() => Speech.speak(event.explanation.beginner, { rate: 0.96 })}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Volume2 size={15} color="#FFFFFF" />
          <Text style={styles.speakBtnText}>Read Step Aloud</Text>
        </View>
      </TouchableOpacity>

      {/* Variable Boxes */}
      <Text style={styles.sectionTitle}>Variables in Memory</Text>
      <View style={styles.varGrid}>
        {locals.map((v, idx) => (
          <View
            key={`${v.name}-${idx}`}
            style={[
              styles.varBox,
              event.changedVariables.includes(v.name) && styles.varBoxChanged,
            ]}
          >
            <Text style={styles.varName}>{v.name}</Text>
            <Text style={styles.varValue}>{v.displayValue}</Text>
          </View>
        ))}
        {locals.length === 0 && <Text style={styles.muted}>No active variables yet.</Text>}
      </View>

      {/* Linked List Nodes */}
      {event.linkedLists.length > 0 && (
        <View style={styles.llSection}>
          <Text style={styles.sectionTitle}>Linked List Nodes</Text>
          <View style={styles.llRow}>
            {event.linkedLists[0].nodes.map((node, idx) => (
              <View key={node.id} style={styles.llNodeWrap}>
                {node.pointers.length > 0 && (
                  <Text style={styles.ptrBadge}>{node.pointers.join(', ')} ↓</Text>
                )}
                <View style={styles.llNode}>
                  <Text style={styles.llVal}>{node.value}</Text>
                  <Text style={styles.llNext}>{node.nextId ? '→' : 'None'}</Text>
                </View>
                {idx < event.linkedLists[0].nodes.length - 1 && (
                  <Text style={styles.arrowText}>→</Text>
                )}
              </View>
            ))}
          </View>
        </View>
      )}

      {/* Swipe Hint & Touch Navigation */}
      <Text style={styles.swipeHint}>Swipe left or right anywhere on this card to step</Text>
      <View style={styles.navRow}>
        <TouchableOpacity style={styles.navBtn} onPress={onPrev} disabled={stepIndex === 0}>
          <Text style={styles.navBtnText}>← Prev Step</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.navBtn, styles.navBtnPrimary]}
          onPress={onNext}
          disabled={stepIndex >= totalSteps - 1}
        >
          <Text style={styles.navBtnPrimaryText}>Next Step →</Text>
        </TouchableOpacity>
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E5DFD5',
  },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  badge: {
    backgroundColor: '#DBEAFE',
    color: '#1E3A8A',
    fontSize: 11,
    fontWeight: '700',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
  },
  stepText: { fontSize: 12, color: '#57534E', fontWeight: '600' },
  codeBox: {
    fontFamily: 'monospace',
    backgroundColor: '#FAF8F5',
    borderWidth: 1,
    borderColor: '#E5DFD5',
    borderRadius: 10,
    padding: 10,
    fontSize: 13,
    color: '#1C1917',
    marginBottom: 10,
  },
  explanation: { fontSize: 14, lineHeight: 20, color: '#1C1917', marginBottom: 10 },
  speakBtn: {
    alignSelf: 'flex-start',
    backgroundColor: '#F3EFE9',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    marginBottom: 14,
  },
  speakBtnText: { fontSize: 12, fontWeight: '600', color: '#1C1917' },
  sectionTitle: { fontSize: 12, fontWeight: '700', color: '#57534E', marginBottom: 8, textTransform: 'uppercase' },
  varGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  varBox: {
    minWidth: 88,
    backgroundColor: '#FAF8F5',
    borderWidth: 1,
    borderColor: '#E5DFD5',
    borderRadius: 12,
    padding: 10,
  },
  varBoxChanged: { borderColor: '#2563EB', backgroundColor: '#EFF6FF' },
  varName: { fontSize: 11, fontWeight: '700', color: '#2563EB' },
  varValue: { fontSize: 16, fontWeight: '800', color: '#1C1917', marginTop: 2 },
  muted: { fontSize: 12, color: '#78716C' },
  llSection: { marginBottom: 14 },
  llRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  llNodeWrap: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  ptrBadge: { fontSize: 10, fontWeight: '700', color: '#9333EA' },
  llNode: {
    flexDirection: 'row',
    borderWidth: 2,
    borderColor: '#9333EA',
    borderRadius: 10,
    overflow: 'hidden',
  },
  llVal: { paddingHorizontal: 10, paddingVertical: 6, fontWeight: '700', color: '#1C1917' },
  llNext: { paddingHorizontal: 8, paddingVertical: 6, backgroundColor: '#FAF5FF', color: '#7E22CE', fontSize: 11 },
  arrowText: { color: '#9333EA', fontWeight: '800' },
  swipeHint: { textAlign: 'center', fontSize: 11, color: '#78716C', marginBottom: 10 },
  navRow: { flexDirection: 'row', gap: 10 },
  navBtn: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5DFD5',
    paddingVertical: 11,
    alignItems: 'center',
  },
  navBtnText: { fontSize: 13, fontWeight: '600', color: '#1C1917' },
  navBtnPrimary: { backgroundColor: '#1C1917', borderColor: '#1C1917' },
  navBtnPrimaryText: { fontSize: 13, fontWeight: '600', color: '#FFFFFF' },
});
