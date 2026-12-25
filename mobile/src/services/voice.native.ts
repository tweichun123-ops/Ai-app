import type { Cue } from './articulation';
import * as Speech from 'expo-speech';
import { Listener, Stop, problem } from './voiceTypes';

export function listen(language: string, events: Listener): Stop {
  let active = true;
  let abort = () => {};
  const subs: { remove(): void }[] = [];
  function stop() {
    if (!active) return;
    active = false;
    subs.forEach(sub => sub.remove());
    abort();
  }
  function fail(code: string) {
    if (!active) return;
    stop();
    events.error(problem(code));
  }
  async function start() {
    // Expo Go lacks this native module. Keep text chat and system reading available.
    const mod = require('expo-speech-recognition') as typeof import('expo-speech-recognition');
    const api = mod.ExpoSpeechRecognitionModule;
    const permission = await api.requestPermissionsAsync();
    if (!active) return;
    if (!permission.granted) return fail('not-allowed');
    if (!mod.isRecognitionAvailable()) return fail('unsupported');
    subs.push(mod.addSpeechRecognitionListener('result', e => {
      if (!active) return;
      const text = e.results[0]?.transcript.trim() || '';
      if (!e.isFinal) events.partial(text);
      else if (text) { stop(); events.final(text); }
      else fail('no-speech');
    }));
    subs.push(mod.addSpeechRecognitionListener('error', e => fail(e.error)));
    subs.push(mod.addSpeechRecognitionListener('end', () => fail('no-speech')));
    abort = () => { try { api.abort(); } catch { /* already stopped */ } };
    api.start({ lang: language, interimResults: true, continuous: false, maxAlternatives: 1 });
  }
  start().catch(() => fail('unsupported'));
  return stop;
}

export function read(text: string, language: string, pitch: number, rate: number, done: (ok: boolean) => void, cue: Cue): Stop {
  let active = true;
  const finish = (ok: boolean) => { if (active) { active = false; done(ok); } };
  try {
    Speech.speak(text, { language, pitch, rate,
      onStart: () => { if (active) cue(0); },
      onBoundary: ({ charIndex }: { charIndex: number }) => { if (active) cue(charIndex); },
      onDone: () => finish(true),
      onError: () => finish(false), onStopped: () => finish(false) });
  } catch { finish(false); }
  return () => { active = false; void Speech.stop().catch(() => {}); };
}
