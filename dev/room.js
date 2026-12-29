// Plays Free4Talk's part: roles, who has the app open, and passing messages on.
const total = Number(new URLSearchParams(location.search).get('people') ?? 2);
const seats = new Map();
const list = () =>
  [...seats.values()].filter((s) => s.ready).map((s) => ({ id: s.id, role: s.role }));
const post = (s, m) => s.frame.contentWindow?.postMessage(m, location.origin);
const tellAll = () =>
  seats.forEach((s) => s.ready && post(s, { cmd: 'PARTICIPANT_LIST', data: list() }));
window.log = [];

function add(id, role) {
  const box = document.createElement('div');
  box.className = 'seat';
  box.innerHTML = `<p><b>${id} ${role}</b><button data-do="mini">Minimize</button><button data-do="leave">Leave</button></p>`;
  const frame = document.createElement('iframe');
  frame.name = id;
  frame.src = '/visvoc-words/';
  box.append(frame);
  document.getElementById('seats').append(box);
  const seat = { id, role, frame, box, ready: false, mode: 'NORMAL' };
  seats.set(id, seat);
  box.querySelector('[data-do=mini]').onclick = () => {
    seat.mode = seat.mode === 'NORMAL' ? 'MINIMIZED' : 'NORMAL';
    box.classList.toggle('small', seat.mode === 'MINIMIZED');
    post(seat, { cmd: 'DISPLAY_MODE', data: seat.mode });
  };
  box.querySelector('[data-do=leave]').onclick = () => leave(id);
}
function leave(id) {
  seats.get(id)?.box.remove();
  seats.delete(id);
  tellAll();
}

addEventListener('message', (e) => {
  const s = [...seats.values()].find((x) => x.frame.contentWindow === e.source);
  if (!s) return;
  if (e.data.cmd === 'READY') {
    s.ready = true;
    post(s, { cmd: 'ME', data: { id: s.id, role: s.role } });
    post(s, { cmd: 'PARTICIPANT_LIST', data: list() });
    post(s, { cmd: 'DISPLAY_MODE', data: s.mode });
    post(s, { cmd: 'READY' });
    tellAll();
  } else if (e.data.cmd === 'MESSAGE') {
    log.push({ from: s.id, to: e.data.to, data: e.data.data });
    for (const to of e.data.to.split('|'))
      if (seats.get(to)?.ready && to !== s.id)
        setTimeout(
          () =>
            seats.has(to) && post(seats.get(to), { cmd: 'MESSAGE', from: s.id, data: e.data.data }),
          30,
        );
  }
});
for (let i = 1; i <= total; i++) add(`p${i}`, i === 1 ? 'OWNER' : 'GUEST');
window.room = { add, leave };
