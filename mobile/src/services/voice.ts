import type { Cue } from './articulation';
import { Listener, Stop, problem } from './voiceTypes';

type BrowserRecognition = {
  lang: string; continuous: boolean; interimResults: boolean;
  start(): void; abort(): void;
  onresult: (event: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void;
  onerror: (event: { error: string }) => void;
  onend: () => void;
};
type Recognizer = new () => BrowserRecognition;

export function listen(language: string, events: Listener): Stop {
  const w = window as Window & { SpeechRecognition?: Recognizer; webkitSpeechRecognition?: Recognizer };
  const Engine = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!Engine || !window.isSecureContext) {
    events.error('此浏览器未提供语音识别。请使用支持语音的浏览器并通过 localhost 或 HTTPS 打开，也可以打字。');
    return () => {};
  }
  const rec = new Engine();
  let active = true;
  function stop() {
    active = false;
    try { rec.abort(); } catch { /* capture already ended */ }
  }
  rec.lang = language;
  rec.interimResults = true;
  rec.continuous = false;
  rec.onresult = ({ results }) => {
    if (!active || !results.length) return;
    const text = Array.from(results, r => r[0].transcript).join(' ').trim();
    if (!results[results.length - 1].isFinal) events.partial(text);
    else {
      stop();
      if (text) events.final(text);
      else events.error(problem('no-speech'));
    }
  };
  rec.onerror = e => { if (active) { stop(); events.error(problem(e.error)); } };
  rec.onend = () => { if (active) { active = false; events.error(problem('no-speech')); } };
  try { rec.start(); } catch { stop(); events.error(problem('start')); }
  return stop;
}

export function read(text: string, language: string, pitch: number, rate: number, done: (ok: boolean) => void, cue: Cue): Stop {
  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
    done(false);
    return () => {};
  }
  const speech = window.speechSynthesis;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = language;
  utterance.rate = rate;
  utterance.pitch = pitch;
  const local = speech.getVoices().find(v => v.lang === language && v.localService);
  if (local) utterance.voice = local;
  let active = true;
  const timeout = setTimeout(() => { finish(false); speech.cancel(); }, 90000);
  function finish(ok: boolean) {
    if (!active) return;
    active = false;
    clearTimeout(timeout);
    done(ok);
  }
  utterance.onstart = () => { if (active) cue(0); };
  utterance.onboundary = e => { if (active) cue(e.charIndex); };
  utterance.onend = () => finish(true);
  utterance.onerror = () => finish(false);
  try { speech.speak(utterance); } catch { finish(false); }
  return () => { active = false; clearTimeout(timeout); speech.cancel(); };
}
