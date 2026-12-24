import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  Camera,
  CameraOff,
  Check,
  Clock,
  Hand,
  Loader2,
  LogOut,
  Mic,
  MicOff,
  Send,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  Video,
  X,
} from 'lucide-react';
import { SPRING_SNAPPY } from '@engine/themeTokens';
import {
  apiClient,
  getRoomWebSocketUrl,
  type HumanInterviewRoomDetail,
} from '../services/api';
import { formatDurationClock, stopStreamTracks } from '../services/interviewMedia';
import { StrictInterviewGuard } from './StrictInterviewGuard';

interface Props {
  room: HumanInterviewRoomDetail;
  myUserId: string;
  reducedMotion: boolean;
  onStrictChange?: (locked: boolean) => void;
  onLeaveRoom: () => void;
  onRoomUpdated: (room: HumanInterviewRoomDetail) => void;
}

export const LiveHumanRoomView: React.FC<Props> = ({
  room,
  myUserId,
  reducedMotion,
  onStrictChange,
  onLeaveRoom,
  onRoomUpdated,
}) => {
  const [liveRoom, setLiveRoom] = useState<HumanInterviewRoomDetail>(room);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [speakingLevels, setSpeakingLevels] = useState<Record<string, number>>({});
  const [camEnabled, setCamEnabled] = useState(false);
  const [micEnabled, setMicEnabled] = useState(false);
  const [handRaised, setHandRaised] = useState(false);
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);
  const [rtcNote, setRtcNote] = useState<string>('');
  const [wsConnected, setWsConnected] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [sendingChat, setSendingChat] = useState(false);
  const [roomActionError, setRoomActionError] = useState<string | null>(null);
  const [deletingRoom, setDeletingRoom] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

  // Interviewer evaluation form state
  const [evalTargetId, setEvalTargetId] = useState('');
  const [evalScore, setEvalScore] = useState(75);
  const [evalRec, setEvalRec] = useState<'strong_hire' | 'hire' | 'hold' | 'no_hire' | 'pass' | 'needs_improvement'>('pass');
  const [evalStrengths, setEvalStrengths] = useState('');
  const [evalImprovements, setEvalImprovements] = useState('');
  const [evalNotes, setEvalNotes] = useState('');
  const [submittingEval, setSubmittingEval] = useState(false);
  const [evalMsg, setEvalMsg] = useState<string | null>(null);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const pcsRef = useRef<Record<string, RTCPeerConnection>>({});
  const iceConfigRef = useRef<RTCConfiguration>({
    iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
  });

  useEffect(() => {
    setLiveRoom(room);
  }, [room]);

  useEffect(() => {
    const strictActive =
      liveRoom.strictMode &&
      liveRoom.status === 'live' &&
      !liveRoom.isModerator &&
      liveRoom.myAdmissionStatus === 'admitted';
    onStrictChange?.(strictActive);
    return () => onStrictChange?.(false);
  }, [liveRoom.strictMode, liveRoom.status, liveRoom.isModerator, liveRoom.myAdmissionStatus, onStrictChange]);

  const refreshRoom = useCallback(async () => {
    try {
      const fresh = await apiClient.getHumanRoomDetail(liveRoom.id);
      setLiveRoom(fresh);
      onRoomUpdated(fresh);
    } catch {
      // ignore background poll errors
    }
  }, [liveRoom.id, onRoomUpdated]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      void refreshRoom();
      if (liveRoom.status === 'live') setElapsedSec((s) => s + 3);
    }, 3000);
    return () => window.clearInterval(timer);
  }, [refreshRoom, liveRoom.status]);

  // Pre-load WebRTC ICE configuration
  useEffect(() => {
    apiClient
      .getRtcConfig()
      .then((cfg) => {
        iceConfigRef.current = { iceServers: cfg.iceServers };
        setRtcNote(cfg.note);
      })
      .catch(() => {});
  }, []);

  // Local media setup ONLY on explicit user button click (never silent).
  // Existing tracks are kept (disabled when off) so toggling one device does
  // not silently turn the other on or force a new permission prompt.
  const applyLocalMedia = async (wantVideo: boolean, wantAudio: boolean) => {
    setMediaNotice(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setMediaNotice('Camera/Microphone API is unavailable in this browser. Live text chat remains available.');
      return;
    }
    let acquired: MediaStream | null = null;
    try {
      const existingVideo = localStream?.getVideoTracks()[0] || null;
      const existingAudio = localStream?.getAudioTracks()[0] || null;
      const needVideo = wantVideo && !existingVideo;
      const needAudio = wantAudio && !existingAudio;
      if (needVideo || needAudio) {
        acquired = await navigator.mediaDevices.getUserMedia({ video: needVideo, audio: needAudio });
      }

      const videoTrack = needVideo ? acquired?.getVideoTracks()[0] || null : existingVideo;
      const audioTrack = needAudio ? acquired?.getAudioTracks()[0] || null : existingAudio;
      if (videoTrack) videoTrack.enabled = wantVideo;
      if (audioTrack) audioTrack.enabled = wantAudio;

      const combined = new MediaStream(
        [videoTrack, audioTrack].filter((t): t is MediaStreamTrack => Boolean(t))
      );
      acquired?.getTracks().forEach((t) => {
        if (t !== videoTrack && t !== audioTrack) t.stop();
      });
      if (localStream) {
        const retained = new Set<MediaStreamTrack>([videoTrack, audioTrack].filter((t): t is MediaStreamTrack => Boolean(t)));
        localStream.getTracks().forEach((t) => {
          if (!retained.has(t)) t.stop();
        });
      }

      // Add or replace tracks on active peer connections and renegotiate so remote
      // browsers / mobile WebViews actually receive newly enabled video or audio.
      if (needVideo || needAudio) {
        setLocalStream(combined);
        for (const [peerId, pc] of Object.entries(pcsRef.current)) {
          let needsRenegotiation = false;
          for (const tr of combined.getTracks()) {
            const sender = pc.getSenders().find((s) => s.track?.kind === tr.kind);
            if (sender) {
              if (sender.track !== tr) void sender.replaceTrack(tr);
            } else {
              pc.addTrack(tr, combined);
              needsRenegotiation = true;
            }
          }
          if (needsRenegotiation && pc.signalingState === 'stable' && wsRef.current?.readyState === WebSocket.OPEN) {
            try {
              const offer = await pc.createOffer();
              await pc.setLocalDescription(offer);
              wsRef.current.send(JSON.stringify({ type: 'webrtc_offer', toUserId: peerId, sdp: offer }));
            } catch {
              // Peer will renegotiate on next signaling cycle
            }
          }
        }
      }
      setCamEnabled(Boolean(videoTrack && wantVideo));
      setMicEnabled(Boolean(audioTrack && wantAudio));
    } catch (err) {
      acquired?.getTracks().forEach((t) => t.stop());
      setMediaNotice(err instanceof Error ? err.message : 'Camera/Mic permission denied. Continuing with text mode.');
    }
  };

  useEffect(() => {
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = localStream;
      if (localStream) {
        localVideoRef.current.play().catch(() => {
          // Safe fallback when mobile autoplay requires tap
        });
      }
    }
  }, [localStream, camEnabled]);

  // Real Web Audio microphone activity RMS monitor
  useEffect(() => {
    if (!localStream || !micEnabled || typeof AudioContext === 'undefined') {
      setSpeakingLevels((prev) => ({ ...prev, [myUserId]: 0 }));
      return;
    }
    let raf = 0;
    let lastEmit = 0;
    const ctx = new AudioContext();
    const src = ctx.createMediaStreamSource(localStream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    src.connect(analyser);
    const buf = new Uint8Array(analyser.frequencyBinCount);

    const tick = () => {
      if (document.hidden) {
        raf = 0;
        return;
      }
      analyser.getByteFrequencyData(buf);
      const avg = buf.reduce((a, b) => a + b, 0) / Math.max(1, buf.length);
      const norm = Math.min(1, avg / 60);
      setSpeakingLevels((prev) => (Math.abs((prev[myUserId] || 0) - norm) > 0.04 ? { ...prev, [myUserId]: norm } : prev));
      const now = Date.now();
      if (now - lastEmit > 350 && wsRef.current?.readyState === WebSocket.OPEN) {
        lastEmit = now;
        wsRef.current.send(JSON.stringify({ type: 'speaking_level', level: Number(norm.toFixed(2)) }));
      }
      raf = window.requestAnimationFrame(tick);
    };
    const resume = () => {
      if (!raf && !document.hidden) raf = window.requestAnimationFrame(tick);
    };
    const onVisibility = () => {
      if (document.hidden) {
        if (raf) window.cancelAnimationFrame(raf);
        raf = 0;
      } else {
        resume();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    raf = window.requestAnimationFrame(tick);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      if (raf) window.cancelAnimationFrame(raf);
      void ctx.close().catch(() => {});
    };
  }, [localStream, micEnabled, myUserId]);

  const getOrCreatePeer = useCallback(
    (peerUserId: string): RTCPeerConnection => {
      const existing = pcsRef.current[peerUserId];
      if (existing) return existing;
      const pc = new RTCPeerConnection(iceConfigRef.current);
      if (localStream) {
        localStream.getTracks().forEach((tr) => pc.addTrack(tr, localStream));
      }
      pc.onicecandidate = (ev) => {
        if (ev.candidate && wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(
            JSON.stringify({
              type: 'webrtc_ice',
              toUserId: peerUserId,
              candidate: ev.candidate.toJSON(),
            })
          );
        }
      };
      pc.ontrack = (ev) => {
        // ev.streams[0] is set on most desktop browsers; mobile WebViews/Safari often
        // deliver individual tracks or reuse the same MediaStream object ref when a second
        // track arrives later. Clone into a fresh MediaStream ref so React always updates <video>.
        const incomingStream = ev.streams && ev.streams.length > 0 ? ev.streams[0] : null;
        if (incomingStream) {
          setRemoteStreams((prev) => ({
            ...prev,
            [peerUserId]: new MediaStream(incomingStream.getTracks()),
          }));
        } else if (ev.track) {
          setRemoteStreams((prev) => {
            const prior = prev[peerUserId];
            const baseTracks = prior instanceof MediaStream ? prior.getTracks().filter((t) => t.id !== ev.track.id) : [];
            return { ...prev, [peerUserId]: new MediaStream([...baseTracks, ev.track]) };
          });
        }
      };
      pcsRef.current[peerUserId] = pc;
      return pc;
    },
    [localStream]
  );

  // Live WebSocket room signaling + chat + presence
  useEffect(() => {
    const ws = new WebSocket(getRoomWebSocketUrl(liveRoom.id));
    wsRef.current = ws;
    ws.onopen = () => setWsConnected(true);
    ws.onclose = () => setWsConnected(false);
    ws.onmessage = async (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
        const kind = String(msg.type || '');
        if (kind === 'presence') {
          const onlineIds = (msg.onlineUserIds as string[] | undefined) || [];
          for (const peerId of onlineIds) {
            if (peerId !== myUserId && myUserId < peerId && typeof RTCPeerConnection !== 'undefined') {
              const pc = getOrCreatePeer(peerId);
              if (pc.signalingState === 'stable') {
                const offer = await pc.createOffer();
                await pc.setLocalDescription(offer);
                ws.send(JSON.stringify({ type: 'webrtc_offer', toUserId: peerId, sdp: offer }));
              }
            }
          }
          void refreshRoom();
        } else if (kind === 'webrtc_offer' && typeof msg.fromUserId === 'string') {
          const pc = getOrCreatePeer(msg.fromUserId);
          await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp as RTCSessionDescriptionInit));
          const ans = await pc.createAnswer();
          await pc.setLocalDescription(ans);
          ws.send(JSON.stringify({ type: 'webrtc_answer', toUserId: msg.fromUserId, sdp: ans }));
        } else if (kind === 'webrtc_answer' && typeof msg.fromUserId === 'string') {
          const pc = pcsRef.current[msg.fromUserId];
          if (pc) {
            await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp as RTCSessionDescriptionInit));
          }
        } else if (kind === 'webrtc_ice' && typeof msg.fromUserId === 'string' && msg.candidate) {
          const pc = getOrCreatePeer(msg.fromUserId);
          await pc.addIceCandidate(new RTCIceCandidate(msg.candidate as RTCIceCandidateInit));
        } else if (kind === 'speaking_level' && typeof msg.userId === 'string') {
          setSpeakingLevels((prev) => ({ ...prev, [msg.userId as string]: Number(msg.level || 0) }));
        } else if (
          kind === 'chat_message' ||
          kind === 'admission_update' ||
          kind === 'waiting_room_update' ||
          kind === 'room_state_changed' ||
          kind === 'participant_controls' ||
          kind === 'integrity_alert'
        ) {
          void refreshRoom();
        }
      } catch {
        // ignore malformed websocket packet
      }
    };
    return () => {
      ws.close();
      Object.values(pcsRef.current).forEach((pc) => pc.close());
      pcsRef.current = {};
    };
  }, [liveRoom.id, myUserId, getOrCreatePeer, refreshRoom]);

  useEffect(() => {
    localStreamRef.current = localStream;
  }, [localStream]);

  // Stop devices only when leaving the room, not when swapping streams.
  useEffect(() => {
    return () => {
      stopStreamTracks(localStreamRef.current);
      localStreamRef.current = null;
    };
  }, []);

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    setSendingChat(true);
    setRoomActionError(null);
    try {
      await apiClient.postHumanRoomMessage(liveRoom.id, { messageType: 'chat', content: chatInput.trim() });
      setChatInput('');
      await refreshRoom();
    } catch (err) {
      setRoomActionError(err instanceof Error ? err.message : 'Could not send message.');
    } finally {
      setSendingChat(false);
    }
  };

  const handleToggleHand = async () => {
    const next = !handRaised;
    setHandRaised(next);
    setRoomActionError(null);
    try {
      await apiClient.updateHumanParticipantControls(liveRoom.id, { handRaised: next });
      await refreshRoom();
    } catch (err) {
      setHandRaised(!next);
      setRoomActionError(err instanceof Error ? err.message : 'Could not update hand status.');
    }
  };

  const handleAdmit = async (participantId: string, decision: 'admitted' | 'rejected') => {
    setRoomActionError(null);
    try {
      const updated = await apiClient.decideWaitingParticipant(liveRoom.id, participantId, decision);
      setLiveRoom(updated);
      onRoomUpdated(updated);
    } catch (err) {
      setRoomActionError(err instanceof Error ? err.message : 'Could not update admission.');
    }
  };

  const handleRoomStatus = async (status: 'live' | 'ended') => {
    setRoomActionError(null);
    try {
      if (status === 'ended') {
        // The dedicated close endpoint also disconnects every signalling socket.
        await apiClient.closeHumanRoom(liveRoom.id);
        await refreshRoom();
      } else {
        const updated = await apiClient.updateHumanRoomState(liveRoom.id, { status });
        setLiveRoom(updated);
        onRoomUpdated(updated);
      }
    } catch (err) {
      setRoomActionError(err instanceof Error ? err.message : 'Could not update room state.');
    }
  };

  const handleDeleteRoom = async () => {
    if (!window.confirm(`Permanently delete room "${liveRoom.title}" and its chat, admission, and evaluation records?`)) {
      return;
    }
    setDeletingRoom(true);
    setRoomActionError(null);
    try {
      stopStreamTracks(localStream);
      setLocalStream(null);
      await apiClient.deleteHumanRoom(liveRoom.id);
      onLeaveRoom();
    } catch (err) {
      setRoomActionError(err instanceof Error ? err.message : 'Could not delete room.');
    } finally {
      setDeletingRoom(false);
    }
  };

  const handleSubmitEval = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evalTargetId) return;
    setSubmittingEval(true);
    setEvalMsg(null);
    try {
      await apiClient.submitHumanEvaluation(liveRoom.id, {
        candidateUserId: evalTargetId,
        stageType: liveRoom.roomType,
        rubricScores: { communication: evalScore, problemSolving: evalScore, roleFit: evalScore },
        overallScore: evalScore,
        recommendation: evalRec,
        strengths: evalStrengths,
        improvements: evalImprovements,
        detailedFeedback: evalNotes,
      });
      setEvalMsg('Evaluation & hiring recommendation saved to candidate record.');
      setEvalNotes('');
      await refreshRoom();
    } catch (err) {
      setEvalMsg(err instanceof Error ? err.message : 'Could not save evaluation.');
    } finally {
      setSubmittingEval(false);
    }
  };

  const admittedPeers = liveRoom.participants.filter((p) => p.admissionStatus === 'admitted');
  const waitingPeers = liveRoom.participants.filter((p) => p.admissionStatus === 'waiting');
  const candidates = admittedPeers.filter((p) => p.userId !== myUserId);

  if (liveRoom.myAdmissionStatus === 'waiting' && !liveRoom.isModerator) {
    return (
      <motion.div
        initial={reducedMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={SPRING_SNAPPY}
        className="mx-auto max-w-xl rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 text-center space-y-4 shadow-md"
      >
        <div className="mx-auto inline-flex rounded-2xl bg-[#DC415F]/10 p-3 text-[#DC415F]">
          <Clock className="h-7 w-7 animate-pulse" />
        </div>
        <h2 className="font-display text-xl font-bold text-[var(--ink-primary)]">
          Waiting Room — {liveRoom.title}
        </h2>
        <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
          You have joined invite code <span className="font-mono font-bold">{liveRoom.roomCode}</span> ({liveRoom.role}).
          Waiting for a real human moderator or interviewer to admit you into the live room. No simulated interviewers or bots will replace human admission.
        </p>
        <button
          type="button"
          onClick={() => {
            stopStreamTracks(localStream);
            onLeaveRoom();
          }}
          className="rounded-xl border border-[var(--border-hairline)] px-4 py-2 text-xs font-bold text-[var(--ink-primary)]"
        >
          Leave Waiting Room
        </button>
      </motion.div>
    );
  }

  return (
    <div className="space-y-4">
      <StrictInterviewGuard
        active={liveRoom.strictMode && liveRoom.status === 'live' && !liveRoom.isModerator}
        label={`Live Human Room (${liveRoom.roomCode})`}
        existingWarningCount={liveRoom.integrityEvents.length}
        onIntegrityEvent={(type, detail) =>
          apiClient.reportHumanRoomIntegrity(liveRoom.id, { eventType: type, detail })
        }
      />

      {/* Room Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
            <span className="rounded-full bg-[#1D4ED8]/10 px-2.5 py-0.5 text-[#1D4ED8] dark:text-[#93C5FD]">
              REAL HUMAN INTERVIEW ROOM
            </span>
            <span className="rounded-full bg-[var(--bg-muted)] px-2.5 py-0.5 font-mono">
              Invite: {liveRoom.roomCode}
            </span>
            <span className="rounded-full bg-[#DC415F]/10 px-2.5 py-0.5 text-[#DC415F]">
              Status: {liveRoom.status.toUpperCase()}
            </span>
            <span className="text-[var(--ink-secondary)]">
              {wsConnected ? 'Live Signal Connected' : 'Connecting Signal...'}
            </span>
          </div>
          <h2 className="mt-1 font-display text-lg font-bold text-[var(--ink-primary)]">
            {liveRoom.title} — {liveRoom.role}
          </h2>
          {liveRoom.topic && <p className="text-xs text-[var(--ink-secondary)]">Topic: {liveRoom.topic}</p>}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-xl bg-[var(--bg-muted)] px-3 py-1.5 text-xs font-mono font-bold">
            <Clock className="h-3.5 w-3.5 text-[#DC415F]" />
            {formatDurationClock(elapsedSec)}
          </span>
          {liveRoom.isModerator && liveRoom.status !== 'ended' && (
            <>
              {liveRoom.status !== 'live' && (
                <button
                  type="button"
                  onClick={() => void handleRoomStatus('live')}
                  className="rounded-xl bg-[#DC415F] px-3 py-1.5 text-xs font-bold text-white"
                >
                  Start Live Room
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleRoomStatus('ended')}
                className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-3 py-1.5 text-xs font-bold text-[#991B1B]"
              >
                Close Room
              </button>
            </>
          )}
          {liveRoom.isModerator && (
            <button
              type="button"
              disabled={deletingRoom}
              onClick={() => void handleDeleteRoom()}
              className="inline-flex items-center gap-1 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-3 py-1.5 text-xs font-bold text-[#991B1B] disabled:opacity-60"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {deletingRoom ? 'Deleting...' : 'Delete Room'}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              stopStreamTracks(localStream);
              onLeaveRoom();
            }}
            className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-hairline)] px-3 py-1.5 text-xs font-bold text-[var(--ink-primary)]"
          >
            <LogOut className="h-3.5 w-3.5" />
            Exit Room
          </button>
        </div>
      </div>

      {/* Honest Presence & NAT notice */}
      <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-3.5 py-2 text-[11px] text-[var(--ink-secondary)]">
        <ShieldCheck className="mr-1.5 inline h-3.5 w-3.5 text-[#DC415F]" />
        {liveRoom.humanPresenceNotice} {rtcNote}
      </div>

      {mediaNotice && (
        <div className="flex items-center gap-2 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-3 py-2 text-xs text-[#7F1D1D]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{mediaNotice}</span>
        </div>
      )}

      {roomActionError && (
        <div className="flex items-center gap-2 rounded-xl border border-[#FCD34D] bg-[#FFFBEB] px-3 py-2 text-xs text-[#92400E]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{roomActionError}</span>
        </div>
      )}

      {/* Main Grid: Video / Waiting State + Moderation / Chat */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          {/* Waiting for peers notice when alone */}
          {admittedPeers.length < 2 && (
            <div className="rounded-2xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 text-center space-y-2">
              <Users className="mx-auto h-6 w-6 text-[#DC415F]" />
              <div className="text-sm font-bold text-[var(--ink-primary)]">
                Waiting for other human participants to join
              </div>
              <p className="text-xs text-[var(--ink-secondary)]">
                Share room code <span className="font-mono font-bold text-[var(--ink-primary)]">{liveRoom.roomCode}</span> with your candidate, co-candidates, or human interviewer. Only real authenticated users appear here.
              </p>
            </div>
          )}

          {/* Participant Video / Audio Cards */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {/* Local Camera Tile */}
            <div
              className={`relative overflow-hidden rounded-2xl border-2 bg-[#0F172A] p-3 text-white transition-all ${
                (speakingLevels[myUserId] || 0) > 0.12 ? 'border-[#DC415F] shadow-md' : 'border-[var(--border-hairline)]'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] mb-2">
                <span className="font-bold">You ({liveRoom.myParticipantRole || 'participant'})</span>
                {(speakingLevels[myUserId] || 0) > 0.12 && (
                  <span className="rounded-full bg-[#DC415F] px-2 py-0.5 text-[10px] font-bold text-[#2A151B]">
                    Speaking
                  </span>
                )}
              </div>
              <div className="aspect-video w-full overflow-hidden rounded-xl bg-black/50 flex items-center justify-center">
                {localStream && camEnabled ? (
                  <video ref={localVideoRef} autoPlay muted playsInline className="h-full w-full object-cover" />
                ) : (
                  <div className="text-center text-xs text-white/60">
                    <Video className="mx-auto mb-1 h-6 w-6 opacity-50" />
                    Camera off (enable below with permission)
                  </div>
                )}
              </div>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void applyLocalMedia(!camEnabled, micEnabled)}
                  className="inline-flex items-center gap-1 rounded-xl bg-white/10 px-2.5 py-1 text-[11px] font-semibold hover:bg-white/20"
                >
                  {camEnabled ? <Camera className="h-3.5 w-3.5 text-[#F5B0BE]" /> : <CameraOff className="h-3.5 w-3.5" />}
                  {camEnabled ? 'Cam On' : 'Enable Camera'}
                </button>
                <button
                  type="button"
                  onClick={() => void applyLocalMedia(camEnabled, !micEnabled)}
                  className="inline-flex items-center gap-1 rounded-xl bg-white/10 px-2.5 py-1 text-[11px] font-semibold hover:bg-white/20"
                >
                  {micEnabled ? <Mic className="h-3.5 w-3.5 text-[#F5B0BE]" /> : <MicOff className="h-3.5 w-3.5" />}
                  {micEnabled ? 'Mic Live' : 'Enable Mic'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleToggleHand()}
                  className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-[11px] font-bold ${
                    handRaised ? 'bg-[#F59E0B] text-black' : 'bg-white/10 text-white'
                  }`}
                >
                  <Hand className="h-3.5 w-3.5" />
                  {handRaised ? 'Hand Raised' : 'Raise Hand'}
                </button>
              </div>
            </div>

            {/* Real Remote Admitted Human Participants */}
            {admittedPeers
              .filter((p) => p.userId !== myUserId)
              .map((peer) => {
                const stream = remoteStreams[peer.userId];
                const isSpeaking = (speakingLevels[peer.userId] || 0) > 0.12;
                return (
                  <div
                    key={peer.id}
                    className={`rounded-2xl border-2 bg-[#0F172A] p-3 text-white transition-all ${
                      isSpeaking ? 'border-[#DC415F] shadow-md' : 'border-[var(--border-hairline)]'
                    }`}
                  >
                    <div className="mb-2 flex items-center justify-between text-[11px]">
                      <span className="font-bold">
                        {peer.displayName} ({peer.participantRole})
                      </span>
                      <div className="flex items-center gap-1.5">
                        {peer.handRaised && (
                          <span className="rounded-full bg-[#F59E0B] px-2 py-0.5 text-[10px] font-bold text-black">
                            Hand Raised
                          </span>
                        )}
                        {isSpeaking && (
                          <span className="rounded-full bg-[#DC415F] px-2 py-0.5 text-[10px] font-bold text-[#2A151B]">
                            Speaking
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="aspect-video w-full overflow-hidden rounded-xl bg-black/50 flex items-center justify-center">
                      {stream ? (
                        <video
                          autoPlay
                          playsInline
                          controls
                          ref={(el) => {
                            if (el) {
                              if (el.srcObject !== stream) {
                                el.srcObject = stream;
                                // Explicitly call play() for Android WebView and
                                // mobile browsers that don't auto-play on srcObject set.
                                el.play().catch(() => {
                                  // Autoplay blocked — user will see the video element
                                  // and can tap to play. This is expected browser behavior.
                                });
                              }
                            }
                          }}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="text-center text-xs text-white/70 px-3">
                          {peer.online ? 'Connected via WebSocket (camera/mic audio optional)' : 'Joined room (awaiting live stream)'}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
          </div>

          {/* Human Interviewer Evaluation Submission Form (Authorized Moderators Only) */}
          {liveRoom.isModerator && candidates.length > 0 && (
            <form
              onSubmit={handleSubmitEval}
              className="space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4"
            >
              <div className="flex items-center gap-2 text-xs font-bold text-[var(--ink-primary)]">
                <UserCheck className="h-4 w-4 text-[#DC415F]" />
                Submit Human Interviewer Evaluation &amp; Recommendation
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <select
                  required
                  value={evalTargetId}
                  onChange={(e) => setEvalTargetId(e.target.value)}
                  className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                >
                  <option value="">Select Candidate...</option>
                  {candidates.map((c) => (
                    <option key={c.userId} value={c.userId}>
                      {c.displayName} ({c.participantRole})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={evalScore}
                  onChange={(e) => setEvalScore(Number(e.target.value))}
                  className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                  placeholder="Score (0-100)"
                />
                <select
                  value={evalRec}
                  onChange={(e) => setEvalRec(e.target.value as typeof evalRec)}
                  className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                >
                  <option value="pass">Pass Stage</option>
                  <option value="strong_hire">Strong Hire</option>
                  <option value="hire">Hire</option>
                  <option value="hold">Hold / Further Review</option>
                  <option value="needs_improvement">Needs Improvement</option>
                  <option value="no_hire">Do Not Advance</option>
                </select>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  value={evalStrengths}
                  onChange={(e) => setEvalStrengths(e.target.value)}
                  placeholder="Observed strengths..."
                  className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={evalImprovements}
                  onChange={(e) => setEvalImprovements(e.target.value)}
                  placeholder="Areas for improvement..."
                  className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                />
              </div>
              <textarea
                required
                rows={2}
                value={evalNotes}
                onChange={(e) => setEvalNotes(e.target.value)}
                placeholder="Detailed objective evaluation based on candidate responses..."
                className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-xs"
              />
              {evalMsg && <div className="text-xs font-semibold text-[#DC415F]">{evalMsg}</div>}
              <button
                type="submit"
                disabled={submittingEval}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#DC415F] px-4 py-2 text-xs font-bold text-white"
              >
                {submittingEval && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Save Evaluation
              </button>
            </form>
          )}
        </div>

        {/* Right Column: Waiting Room Admission + Live Chat + Received Evaluations */}
        <div className="space-y-4 lg:col-span-4">
          {liveRoom.isModerator && waitingPeers.length > 0 && (
            <div className="rounded-2xl border border-[#F59E0B]/40 bg-[#FFFBEB] p-3.5 space-y-2 dark:bg-[#451A03]/30">
              <div className="text-xs font-bold text-[#92400E] dark:text-[#FDE68A]">
                Waiting Room ({waitingPeers.length})
              </div>
              {waitingPeers.map((wp) => (
                <div
                  key={wp.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-[var(--bg-surface)] px-3 py-2 text-xs"
                >
                  <div>
                    <div className="font-bold">{wp.displayName}</div>
                    <div className="text-[10px] text-[var(--ink-secondary)]">{wp.participantRole}</div>
                  </div>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => void handleAdmit(wp.id, 'admitted')}
                      className="rounded-lg bg-[#059669] p-1.5 text-white"
                      aria-label={`Admit ${wp.displayName}`}
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleAdmit(wp.id, 'rejected')}
                      className="rounded-lg bg-[#DC2626] p-1.5 text-white"
                      aria-label={`Reject ${wp.displayName}`}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Live Room Chat */}
          <div className="flex h-[380px] flex-col rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5">
            <div className="mb-2 text-xs font-bold text-[var(--ink-primary)]">
              Live Room Discussion &amp; Chat
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto pr-1 text-xs">
              {liveRoom.messages.length === 0 ? (
                <div className="py-8 text-center text-[11px] text-[var(--ink-secondary)]">
                  No messages yet. Start the discussion below.
                </div>
              ) : (
                liveRoom.messages.map((m) => (
                  <div key={m.id} className="rounded-xl bg-[var(--bg-muted)] p-2.5">
                    <div className="flex items-center justify-between text-[10px] text-[var(--ink-secondary)]">
                      <span className="font-bold text-[var(--ink-primary)]">
                        {m.senderName} ({m.senderRole})
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-[var(--ink-primary)]">{m.content}</div>
                  </div>
                ))
              )}
            </div>
            <form onSubmit={handleSendChat} className="mt-2 flex gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Type message or response..."
                className="flex-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs focus:outline-none"
              />
              <button
                type="submit"
                disabled={sendingChat}
                className="inline-flex items-center gap-1 rounded-xl bg-[#DC415F] px-3 py-1.5 text-xs font-bold text-white"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>

          {liveRoom.evaluations.length > 0 && (
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5 space-y-2">
              <div className="text-xs font-bold text-[var(--ink-primary)]">Human Evaluations</div>
              {liveRoom.evaluations.map((ev) => (
                <div key={ev.id} className="rounded-xl bg-[var(--bg-muted)] p-2.5 text-xs space-y-1">
                  <div className="flex justify-between font-bold">
                    <span>{ev.stageType}</span>
                    <span className="text-[#DC415F]">
                      {ev.overallScore}/100 ({ev.recommendation})
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--ink-secondary)]">{ev.detailedFeedback}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
