const q = new URLSearchParams(location.search);
const names = { p1: 'Asha', p2: 'Mateus Oliveira', p3: 'Linh', p4: 'Yusuf' };
const d = document.createElement('div');
d.textContent = names[q.get('id')] ?? 'Someone';
for (const [k, v] of q) if (k !== 'id' && k !== 'type') d.style[k] = v;
document.body.append(d);
