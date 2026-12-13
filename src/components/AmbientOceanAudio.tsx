"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";

const STORAGE_KEY = "mbo_ocean_audio_muted";

// Sweet, soothing Fmaj9 -> Cmaj9 -> Am9 -> G6 progression (Hz)
const SWEET_BARS: Array<{ bass: number; chord: number[]; melody: number[] }> = [
  {
    bass: 174.61,
    chord: [220.0, 261.63, 329.63],
    melody: [523.25, 659.25, 783.99, 880.0, 1046.5, 880.0],
  }, // Fmaj9
  {
    bass: 130.81,
    chord: [196.0, 246.94, 293.66],
    melody: [523.25, 587.33, 659.25, 783.99, 987.77, 783.99],
  }, // Cmaj9
  {
    bass: 110.0,
    chord: [196.0, 261.63, 329.63],
    melody: [440.0, 523.25, 659.25, 783.99, 880.0, 659.25],
  }, // Am9
  {
    bass: 196.0,
    chord: [246.94, 293.66, 392.0],
    melody: [587.33, 659.25, 783.99, 880.0, 783.99, 659.25],
  }, // G6
];

interface AudioEngineNodes {
  ctx: AudioContext;
  masterGain: GainNode;
  musicBus: AudioNode;
  padOscs: Array<{ osc: OscillatorNode; gain: GainNode }>;
  cleanup: () => void;
}

function createSoftWaterBuffer(ctx: AudioContext, seconds = 7): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  // Silky smooth brownian/pink brook texture for soft flowing water
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99765 * b0 + white * 0.099046;
    b1 = 0.963 * b1 + white * 0.2965164;
    b2 = 0.57 * b2 + white * 1.0526913;
    data[i] = (b0 + b1 + b2 + white * 0.14) * 0.11;
  }

  // Click-free loop seam crossfade
  const fadeSamples = Math.min(2560, Math.floor(length / 8));
  for (let i = 0; i < fadeSamples; i++) {
    const t = i / fadeSamples;
    data[i] *= t;
    data[length - 1 - i] *= t;
  }
  return buffer;
}

function connectPanned(ctx: AudioContext, node: AudioNode, dest: AudioNode, pan: number) {
  if (typeof ctx.createStereoPanner === "function") {
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-0.85, Math.min(0.85, pan));
    node.connect(panner);
    panner.connect(dest);
  } else {
    node.connect(dest);
  }
}

function buildWaterFlowSweetMusic(): AudioEngineNodes {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();

  const masterGain = ctx.createGain();
  masterGain.gain.value = 0;
  masterGain.connect(ctx.destination);

  // Sweet warm stereo reverb/delay bus for music notes & droplets
  const musicBus = ctx.createGain();
  musicBus.gain.value = 0.44;

  const delayL = ctx.createDelay(1.5);
  delayL.delayTime.value = 0.46;
  const delayR = ctx.createDelay(1.5);
  delayR.delayTime.value = 0.69;

  const fbL = ctx.createGain();
  fbL.gain.value = 0.35;
  const fbR = ctx.createGain();
  fbR.gain.value = 0.32;

  const delayTone = ctx.createBiquadFilter();
  delayTone.type = "lowpass";
  delayTone.frequency.value = 1100;

  musicBus.connect(masterGain);
  musicBus.connect(delayL);
  musicBus.connect(delayR);
  delayL.connect(delayTone);
  delayR.connect(delayTone);
  delayTone.connect(fbL);
  delayTone.connect(fbR);
  fbL.connect(delayR);
  fbR.connect(delayL);
  connectPanned(ctx, delayL, masterGain, -0.4);
  connectPanned(ctx, delayR, masterGain, 0.4);

  const waterBuffer = createSoftWaterBuffer(ctx, 7);
  const stopCallbacks: Array<() => void> = [];

  // 1. Soft Flowing Water Stream (gentle stereo brook currents, no harsh roar)
  const streamLayers = [
    { offset: 0.3, freq: 390, lfoFreq: 0.14, depth: 110, gain: 0.2, pan: -0.35 },
    { offset: 3.4, freq: 620, lfoFreq: 0.2, depth: 140, gain: 0.15, pan: 0.35 },
  ];

  for (const layer of streamLayers) {
    const src = ctx.createBufferSource();
    src.buffer = waterBuffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = layer.freq;
    filter.Q.value = 1.05;

    const lfo = ctx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = layer.lfoFreq;

    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = layer.depth;
    lfo.connect(lfoDepth);
    lfoDepth.connect(filter.frequency);

    const g = ctx.createGain();
    g.gain.value = layer.gain;

    src.connect(filter);
    filter.connect(g);
    connectPanned(ctx, g, masterGain, layer.pan);

    src.start(0, layer.offset);
    lfo.start();
    stopCallbacks.push(() => {
      src.stop();
      lfo.stop();
    });
  }

  // 2. Sweet Warm Background Chord Pad
  const padFilter = ctx.createBiquadFilter();
  padFilter.type = "lowpass";
  padFilter.frequency.value = 500;
  padFilter.Q.value = 0.7;
  padFilter.connect(masterGain);

  const initBar = SWEET_BARS[0];
  const padFreqs = [initBar.bass, ...initBar.chord];
  const padOscs: Array<{ osc: OscillatorNode; gain: GainNode }> = [];

  padFreqs.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    osc.type = idx === 0 ? "sine" : idx === 1 ? "triangle" : "sine";
    osc.frequency.value = freq;

    const g = ctx.createGain();
    g.gain.value = idx === 0 ? 0.12 : 0.06;

    const drift = ctx.createOscillator();
    const driftGain = ctx.createGain();
    drift.type = "sine";
    drift.frequency.value = 0.045 + idx * 0.015;
    driftGain.gain.value = 1.5;
    drift.connect(driftGain);
    driftGain.connect(osc.detune);

    connectPanned(ctx, osc, g, idx === 0 ? 0 : idx % 2 === 0 ? -0.25 : 0.25);
    g.connect(padFilter);

    osc.start();
    drift.start();
    padOscs.push({ osc, gain: g });
    stopCallbacks.push(() => {
      osc.stop();
      drift.stop();
    });
  });

  const cleanup = () => {
    for (const fn of stopCallbacks) {
      try {
        fn();
      } catch {
        // Ignore already stopped nodes
      }
    }
    ctx.close().catch(() => undefined);
  };

  return { ctx, masterGain, musicBus, padOscs, cleanup };
}

export default function AmbientOceanAudio() {
  const [mounted, setMounted] = useState(false);
  const [muted, setMuted] = useState(false);
  const [playing, setPlaying] = useState(false);

  const engineRef = useRef<AudioEngineNodes | null>(null);
  const mutedRef = useRef(false);
  const timersRef = useRef<{ melody: number | null; waterDrop: number | null }>({
    melody: null,
    waterDrop: null,
  });
  const stepRef = useRef(0);

  const fadeMaster = useCallback((target: number, durationSec = 1.8) => {
    const engine = engineRef.current;
    if (!engine) return;
    const now = engine.ctx.currentTime;
    engine.masterGain.gain.cancelScheduledValues(now);
    engine.masterGain.gain.setValueAtTime(engine.masterGain.gain.value, now);
    engine.masterGain.gain.linearRampToValueAtTime(target, now + durationSec);
  }, []);

  const playSweetNote = useCallback(() => {
    const engine = engineRef.current;
    if (!engine || mutedRef.current || engine.ctx.state !== "running" || document.hidden) return;

    const { ctx, musicBus, padOscs } = engine;
    const step = stepRef.current;
    const barIdx = Math.floor(step / 8) % SWEET_BARS.length;
    const beatInBar = step % 8;
    const bar = SWEET_BARS[barIdx];
    const now = ctx.currentTime;

    if (beatInBar === 0) {
      const targetFreqs = [bar.bass, ...bar.chord];
      padOscs.forEach(({ osc }, idx) => {
        const nextF = targetFreqs[idx];
        if (nextF) {
          osc.frequency.setTargetAtTime(nextF, now, 0.9);
        }
      });
    }

    // Sweet flowing arpeggio rhythm across each bar
    const pattern: Record<number, number> = { 0: 0, 1: 1, 2: 2, 4: 4, 5: 3, 6: 5 };
    const melIdx = pattern[beatInBar];
    if (melIdx !== undefined) {
      const freq = bar.melody[melIdx];
      const fundamental = ctx.createOscillator();
      fundamental.type = "sine";
      fundamental.frequency.setValueAtTime(freq, now);

      // Gentle soft octave shimmer for sweet harp / celesta warmth
      const harmonic = ctx.createOscillator();
      harmonic.type = "sine";
      harmonic.frequency.setValueAtTime(freq * 2, now);

      const env = ctx.createGain();
      const peak = beatInBar === 0 || beatInBar === 4 ? 0.068 : 0.048;
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(peak, now + 0.045);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 2.25);

      const harmGain = ctx.createGain();
      harmGain.gain.value = 0.18;

      fundamental.connect(env);
      harmonic.connect(harmGain);
      harmGain.connect(env);
      connectPanned(ctx, env, musicBus, (beatInBar % 2 === 0 ? -1 : 1) * 0.28);

      fundamental.start(now);
      harmonic.start(now);
      fundamental.stop(now + 2.35);
      harmonic.stop(now + 2.35);
    }

    stepRef.current = (step + 1) % (SWEET_BARS.length * 8);
  }, []);

  const playSoftWaterDrop = useCallback(() => {
    const engine = engineRef.current;
    if (!engine || mutedRef.current || engine.ctx.state !== "running" || document.hidden) return;

    const { ctx, musicBus } = engine;
    const now = ctx.currentTime;
    const startF = 580 + Math.random() * 220;

    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(startF, now);
    osc.frequency.exponentialRampToValueAtTime(startF * 1.55, now + 0.07);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.032, now + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);

    osc.connect(env);
    connectPanned(ctx, env, musicBus, Math.random() * 0.9 - 0.45);
    osc.start(now);
    osc.stop(now + 0.28);
  }, []);

  const clearTimers = useCallback(() => {
    if (timersRef.current.melody) window.clearInterval(timersRef.current.melody);
    if (timersRef.current.waterDrop) window.clearTimeout(timersRef.current.waterDrop);
    timersRef.current = { melody: null, waterDrop: null };
  }, []);

  const startSchedulers = useCallback(() => {
    if (timersRef.current.melody) return;

    // Gentle 54 BPM flowing tempo (~555ms per rhythmic step)
    playSweetNote();
    timersRef.current.melody = window.setInterval(() => {
      playSweetNote();
    }, 555);

    const scheduleDrop = () => {
      timersRef.current.waterDrop = window.setTimeout(() => {
        playSoftWaterDrop();
        scheduleDrop();
      }, 2800 + Math.random() * 2600);
    };
    scheduleDrop();
  }, [playSoftWaterDrop, playSweetNote]);

  const startOrResumeAudio = useCallback(async () => {
    if (mutedRef.current || typeof window === "undefined") return;
    if (!engineRef.current) {
      try {
        engineRef.current = buildWaterFlowSweetMusic();
      } catch {
        return;
      }
    }
    const engine = engineRef.current;
    try {
      if (engine.ctx.state === "suspended") {
        await engine.ctx.resume();
      }
      if (engine.ctx.state === "running") {
        fadeMaster(0.24, 2.2);
        setPlaying(true);
        startSchedulers();
      }
    } catch {
      // Browser waiting for first user gesture
    }
  }, [fadeMaster, startSchedulers]);

  useEffect(() => {
    setMounted(true);
    let initialMuted = false;
    try {
      initialMuted = localStorage.getItem(STORAGE_KEY) === "1";
    } catch {
      initialMuted = false;
    }
    mutedRef.current = initialMuted;
    setMuted(initialMuted);

    const handleGesture = () => {
      if (!mutedRef.current) {
        void startOrResumeAudio();
      }
    };

    const handleVisibility = () => {
      const engine = engineRef.current;
      if (!engine) return;
      if (document.hidden) {
        fadeMaster(0, 0.4);
      } else if (!mutedRef.current && engine.ctx.state === "running") {
        fadeMaster(0.24, 1.4);
      }
    };

    if (!initialMuted) {
      void startOrResumeAudio();
    }

    window.addEventListener("pointerdown", handleGesture, { passive: true });
    window.addEventListener("keydown", handleGesture, { passive: true });
    window.addEventListener("touchstart", handleGesture, { passive: true });
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      window.removeEventListener("pointerdown", handleGesture);
      window.removeEventListener("keydown", handleGesture);
      window.removeEventListener("touchstart", handleGesture);
      document.removeEventListener("visibilitychange", handleVisibility);
      clearTimers();
      if (engineRef.current) {
        engineRef.current.cleanup();
        engineRef.current = null;
      }
    };
  }, [clearTimers, fadeMaster, startOrResumeAudio]);

  const toggleMute = async () => {
    const nextMuted = !muted;
    mutedRef.current = nextMuted;
    setMuted(nextMuted);
    try {
      localStorage.setItem(STORAGE_KEY, nextMuted ? "1" : "0");
    } catch {
      // Ignore storage restrictions
    }

    if (nextMuted) {
      fadeMaster(0, 0.25);
      setPlaying(false);
    } else {
      await startOrResumeAudio();
    }
  };

  if (!mounted) {
    return (
      <span
        aria-hidden="true"
        className="flex h-9 w-9 items-center justify-center rounded-full text-slate-400"
      >
        <Volume2 className="h-4 w-4" />
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleMute}
      aria-label={muted ? "Unmute soft water flow and music" : "Mute soft water flow and music"}
      title={
        muted
          ? "Sound muted — Click to play soft water flow & sweet music"
          : playing
          ? "Soft water flow & sweet music playing — Click to mute"
          : "Soft water flow & sweet music ready — Click to mute/play"
      }
      className={`relative flex h-9 w-9 items-center justify-center rounded-full border transition ${
        muted
          ? "border-slate-200 bg-white text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          : "border-cyan-200 bg-cyan-50/80 text-[#0E7490] hover:bg-cyan-100"
      }`}
    >
      {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
      {!muted && playing && (
        <span
          aria-hidden="true"
          className="absolute right-1.5 top-1.5 h-1.5 w-1.5 animate-pulse rounded-full bg-cyan-500"
        />
      )}
    </button>
  );
}
