// Word boundaries are timing anchors, not phoneme timestamps. Between them
// approximate the visible jaw shape from the next syllable.
export type Mouth = 'rest' | 'open' | 'round' | 'wide' | 'soft';
export type Cue = (index: number) => void;

export function shape(letter: string): Mouth {
  if (!letter || /[\s.!?。！？,，;、:bmp]/i.test(letter)) return 'rest';
  if (/[ouwおうオウ]/i.test(letter)) return 'round';
  if (/[ieyえいエイ]/i.test(letter)) return 'wide';
  if (/[aあア\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/i.test(letter)) return 'open';
  return 'soft';
}

export function articulation(text: string, rate: number, display: (m: Mouth) => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  function tick(index: number) {
    if (stopped) return;
    clearTimeout(timer);
    const letter = text[index];
    display(shape(letter));
    if (letter) {
      const delay = /[.,!?。！？、，]/.test(letter) ? 180 : /[^\x00-\x7F]/.test(letter) ? 175 : 76;
      timer = setTimeout(() => tick(index + 1), delay / rate);
    }
  }
  return {
    cue: tick,
    stop() {
      stopped = true;
      clearTimeout(timer);
      display('rest');
    },
  };
}
