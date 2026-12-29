// Everything that talks to Free4Talk goes through this file.
// Protocol: https://github.com/daoquangphuong/app-store/blob/main/Integration-Protocol.md

const FREE4TALK = 'https://www.free4talk.com';

// On localhost our own test room (dev/room.html) plays the part of Free4Talk.
const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);
const PARENT_ORIGIN = isLocal ? location.origin : FREE4TALK;

const isInRoom = window.parent !== window;

function post(message) {
  if (isInRoom) window.parent.postMessage(message, PARENT_ORIGIN);
}

/**
 * Starts listening and tells Free4Talk we are ready.
 * Free4Talk expects READY once only, so call this once.
 */
export function connect({ onMe, onPeople, onDisplayMode, onReady, onMessage }) {
  window.addEventListener('message', (event) => {
    if (event.source !== window.parent || event.origin !== PARENT_ORIGIN) return;

    const message = event.data;
    if (!message || typeof message !== 'object') return;

    switch (message.cmd) {
      case 'ME':
        return onMe(message.data);
      case 'PARTICIPANT_LIST':
        return onPeople(message.data);
      case 'DISPLAY_MODE':
        return onDisplayMode(message.data);
      case 'READY':
        return onReady();
      case 'MESSAGE':
        return onMessage(message.from, message.data);
    }
  });

  post({ cmd: 'READY' });
}

/** Sends data to other people in the room. TCP because losing a guess would be unfair. */
export function send(ids, data) {
  if (ids.length === 0) return;
  post({ cmd: 'MESSAGE', protocol: 'TCP', to: ids.join('|'), data });
}

/**
 * Apps are not allowed to know people's names. Free4Talk draws them for us
 * inside its own iframe, and all we can do is style it through the URL.
 */
export function createNameFrame(id, options = {}) {
  const { size = 14, weight = 600, color = '#201f30', width = 120, align = 'left' } = options;
  const lineHeight = Math.round(size * 1.45);

  const params = new URLSearchParams({
    type: 'name',
    id,
    fontFamily: 'system-ui, sans-serif',
    fontSize: `${size}px`,
    fontWeight: String(weight),
    lineHeight: `${lineHeight}px`,
    color,
    textAlign: align,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    width: `${width}px`,
  });

  const frame = document.createElement('iframe');
  frame.src = `${PARENT_ORIGIN}/external-app-client.html?${params}`;
  frame.setAttribute('sandbox', 'allow-scripts allow-same-origin');
  frame.className = 'name-frame';
  frame.title = 'Name';
  frame.tabIndex = -1;
  frame.style.width = `${width}px`;
  frame.style.height = `${lineHeight}px`;
  return frame;
}
