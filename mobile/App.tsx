import React, { useEffect, useState } from 'react';
import {
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as DocumentPicker from 'expo-document-picker';
import Svg, { Path } from 'react-native-svg';
import type { ExecutionTraceResponse, QuestionAnalysisResponse } from '../shared/types';
import { CODE_SAMPLES, CURATED_QUESTIONS } from '../shared/samples';
import { MobileVisualizer } from './src/components/MobileVisualizer';
import {
  analyzeMobileQuestion,
  loadOfflineHistory,
  type MobileHistoryEntry,
  runMobileTrace,
  saveOfflineHistory,
} from './src/services/mobileApi';
import { playMayuraSignatureMobile } from './src/services/mobileAudio';

export default function App() {
  const [tab, setTab] = useState<'home' | 'code' | 'question' | 'history'>('home');
  const [code, setCode] = useState(CODE_SAMPLES[0].code);
  const [trace, setTrace] = useState<ExecutionTraceResponse | null>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [questionText, setQuestionText] = useState(CURATED_QUESTIONS[0].prompt);
  const [analysis, setAnalysis] = useState<QuestionAnalysisResponse | null>(null);
  const [history, setHistory] = useState<MobileHistoryEntry[]>([]);
  const [status, setStatus] = useState<string>('');

  useEffect(() => {
    void loadOfflineHistory().then(setHistory);
    void playMayuraSignatureMobile(0.24);
  }, []);

  const handleRunTrace = async () => {
    setStatus('Running visual trace...');
    const res = await runMobileTrace(code, 'python');
    setTrace(res);
    setStepIdx(0);
    setStatus(`Ready (${res.totalSteps} steps)`);
    await saveOfflineHistory({
      id: `code_${Date.now()}`,
      title: code.split('\n')[0].slice(0, 32) || 'Python Trace',
      mode: 'code',
      content: code,
      timestamp: new Date().toLocaleString(),
      cachedTrace: res,
    });
    setHistory(await loadOfflineHistory());
  };

  const handleUploadFile = async () => {
    const picked = await DocumentPicker.getDocumentAsync({ type: '*/*' });
    if (!picked.canceled && picked.assets?.[0]) {
      const asset = picked.assets[0];
      try {
        const text = await (await fetch(asset.uri)).text();
        setCode(text);
        setStatus(`Loaded ${asset.name}`);
        void playMayuraSignatureMobile(0.16);
      } catch {
        setStatus(`Selected ${asset.name}`);
      }
    }
  };

  const handleAnalyzeQuestion = async () => {
    setStatus('Decoding question...');
    try {
      const res = await analyzeMobileQuestion(questionText);
      setAnalysis(res);
      setStatus('');
    } catch {
      setStatus('Offline mode: connect to backend URL to analyze custom prompts.');
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="dark" />
      <View style={styles.topBar}>
        <View style={styles.brandRow}>
          <Svg width={28} height={28} viewBox="0 0 64 64" fill="none">
            <Path
              d="M 52 15 L 45 8 H 17 L 8 17 V 47 L 17 56 H 47 L 56 47 V 28.5 H 34 L 32 30.5 V 33.5 L 34 35.5 H 48 V 44 L 44.5 47.5 H 20 L 16.5 44 V 20 L 20 16.5 H 42.5 L 46.5 20.5 Z"
              fill="#0F172A"
            />
            <Path
              d="M 42.5 19.5 L 44.5 21.5 V 25 H 27.5 L 25 27.5 V 36.5 L 27.5 39 H 44.5 V 42.5 L 42.5 44.5 H 23 L 19.5 41 V 23 L 23 19.5 Z"
              fill="#0F766E"
            />
            <Path
              d="M 33.6 29.2 H 39.2 V 34.8 H 33.6 L 32 33.2 V 30.8 Z"
              fill="#D97706"
            />
          </Svg>
          <Text style={styles.brand}>Gamer’s Coding Mobile</Text>
        </View>
        <View style={styles.tabRow}>
          {(['home', 'code', 'question', 'history'] as const).map((t) => (
            <TouchableOpacity
              key={t}
              onPress={() => {
                if (t === 'code' && tab !== 'code') {
                  void playMayuraSignatureMobile(0.15);
                }
                setTab(t);
              }}
              style={[styles.tabBtn, tab === t && styles.tabBtnActive]}
            >
              <Text style={[styles.tabLabel, tab === t && styles.tabLabelActive]}>
                {t.toUpperCase()}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        {tab === 'home' && (
          <View style={styles.section}>
            <Text style={styles.heroTitle}>Watch Code Come Alive on Mobile</Text>
            <Text style={styles.heroSub}>
              Swipe step-by-step through variables, loops, and linked lists — even offline using cached traces.
            </Text>
            <TouchableOpacity style={styles.primaryCta} onPress={() => setTab('code')}>
              <Text style={styles.primaryCtaText}>Understand My Code →</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.secondaryCta} onPress={() => setTab('question')}>
              <Text style={styles.secondaryCtaText}>Understand a Question →</Text>
            </TouchableOpacity>
          </View>
        )}

        {tab === 'code' && (
          <View style={styles.section}>
            <View style={styles.actionRow}>
              <TouchableOpacity style={styles.primaryCta} onPress={() => void handleRunTrace()}>
                <Text style={styles.primaryCtaText}>Run &amp; Animate</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.secondaryCta} onPress={() => void handleUploadFile()}>
                <Text style={styles.secondaryCtaText}>Upload File</Text>
              </TouchableOpacity>
            </View>
            {status ? <Text style={styles.statusText}>{status}</Text> : null}

            <TextInput
              multiline
              value={code}
              onChangeText={setCode}
              style={styles.codeInput}
              autoCapitalize="none"
              autoCorrect={false}
            />

            {trace && trace.events[stepIdx] && (
              <MobileVisualizer
                event={trace.events[stepIdx]}
                stepIndex={stepIdx}
                totalSteps={trace.totalSteps}
                onPrev={() => setStepIdx((i) => Math.max(0, i - 1))}
                onNext={() => setStepIdx((i) => Math.min(trace.totalSteps - 1, i + 1))}
              />
            )}
          </View>
        )}

        {tab === 'question' && (
          <View style={styles.section}>
            <TextInput
              multiline
              value={questionText}
              onChangeText={setQuestionText}
              style={styles.codeInput}
            />
            <TouchableOpacity style={styles.primaryCta} onPress={() => void handleAnalyzeQuestion()}>
              <Text style={styles.primaryCtaText}>Break Down Question</Text>
            </TouchableOpacity>
            {status ? <Text style={styles.statusText}>{status}</Text> : null}

            {analysis && (
              <View style={styles.analysisCard}>
                <Text style={styles.heroTitle}>{analysis.title}</Text>
                <Text style={styles.heroSub}>{analysis.coreGoal}</Text>
                {analysis.terminology.map((t) => (
                  <View key={t.term} style={styles.termCard}>
                    <Text style={styles.termTitle}>{t.term}</Text>
                    <Text style={styles.heroSub}>{t.beginnerDefinition}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}

        {tab === 'history' && (
          <View style={styles.section}>
            <Text style={styles.heroTitle}>Offline Learning History</Text>
            {history.map((h) => (
              <TouchableOpacity
                key={h.id}
                style={styles.historyCard}
                onPress={() => {
                  setCode(h.content);
                  if (h.cachedTrace) {
                    setTrace(h.cachedTrace);
                    setStepIdx(0);
                  }
                  setTab('code');
                }}
              >
                <Text style={styles.termTitle}>{h.title}</Text>
                <Text style={styles.statusText}>{h.timestamp}</Text>
              </TouchableOpacity>
            ))}
            {history.length === 0 && (
              <Text style={styles.heroSub}>Run a trace to cache it offline for later study.</Text>
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FAF8F5' },
  topBar: { backgroundColor: '#FFFFFF', padding: 14, borderBottomWidth: 1, borderBottomColor: '#E5DFD5' },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  brand: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
  tabRow: { flexDirection: 'row', gap: 6 },
  tabBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, backgroundColor: '#F3EFE9' },
  tabBtnActive: { backgroundColor: '#1C1917' },
  tabLabel: { fontSize: 11, fontWeight: '700', color: '#57534E' },
  tabLabelActive: { color: '#FFFFFF' },
  body: { padding: 16 },
  section: { gap: 12 },
  heroTitle: { fontSize: 20, fontWeight: '800', color: '#1C1917' },
  heroSub: { fontSize: 14, color: '#57534E', lineHeight: 20 },
  actionRow: { flexDirection: 'row', gap: 10 },
  primaryCta: { backgroundColor: '#2563EB', paddingHorizontal: 16, paddingVertical: 12, borderRadius: 12, alignItems: 'center' },
  primaryCtaText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  secondaryCta: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5DFD5', paddingHorizontal: 16, paddingVertical: 12, borderRadius: 12, alignItems: 'center' },
  secondaryCtaText: { color: '#1C1917', fontWeight: '700', fontSize: 14 },
  codeInput: {
    fontFamily: 'monospace',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5DFD5',
    borderRadius: 12,
    padding: 12,
    minHeight: 110,
    fontSize: 13,
    textAlignVertical: 'top',
  },
  statusText: { fontSize: 12, color: '#2563EB', fontWeight: '600' },
  analysisCard: { backgroundColor: '#FFFFFF', padding: 14, borderRadius: 14, borderWidth: 1, borderColor: '#E5DFD5', gap: 8 },
  termCard: { backgroundColor: '#FAF5FF', padding: 10, borderRadius: 10 },
  termTitle: { fontSize: 13, fontWeight: '700', color: '#581C87' },
  historyCard: { backgroundColor: '#FFFFFF', padding: 14, borderRadius: 12, borderWidth: 1, borderColor: '#E5DFD5' },
});
