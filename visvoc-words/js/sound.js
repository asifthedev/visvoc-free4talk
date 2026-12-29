// Says words aloud with the browser's own voice.

export const canSpeak = 'speechSynthesis' in window;

let isMuted = false;

/** Free4Talk asks apps to be silent while they are minimized. */
export function setMuted(muted) {
  isMuted = muted;
  if (muted && canSpeak) speechSynthesis.cancel();
}

export function say(text) {
  if (!canSpeak || isMuted) return;

  const speech = new SpeechSynthesisUtterance(text);
  speech.lang = 'en-US';
  speech.rate = 0.9; // a little slower for learners
  speech.voice = pickVoice();

  speechSynthesis.cancel(); // don't queue up when someone taps twice
  speechSynthesis.speak(speech);
}

function pickVoice() {
  const voices = speechSynthesis.getVoices();
  return (
    voices.find((voice) => voice.lang === 'en-US' && voice.localService) ??
    voices.find((voice) => voice.lang.startsWith('en')) ??
    null
  );
}
