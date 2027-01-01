// The menu and the screens. All answers come from Python through ask().
import * as THREE from 'three';
import { Stage, OfficeModel, Robot, Monster, ForestModel, MatrixModel, STOP, C } from './scene.js';

const $ = s => document.querySelector(s);
const same = (a, b) => a[0] === b[0] && a[1] === b[1];
const has = (list, c) => list.some(x => same(x, c));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clock = h => (h > 12 ? h - 12 : h) + (h < 12 ? ' am' : ' pm');
const copy = o => JSON.parse(JSON.stringify(o));
const COLORS = { A: '#ffc72c', B: '#f47230', C: '#257de0', D: '#38b99a', E: '#8a6be0' };
let info, office, stage, page = '';

async function ask(name, data = {}) {
  try {
    const r = await fetch('/api/' + name, { method: 'POST', body: JSON.stringify(data) });
    if (!r.ok) throw 0;
    return await r.json();
  } catch {
    $('#panel').insertAdjacentHTML('afterbegin', '<p class="warn">Python is not answering. Close this window and start the program again.</p>');
    throw STOP;
  }
}
const get = (name, data) => stage.guard(ask(name, data));

// ---------------------------------------------------------------- small parts
let audio, sound = true;
function beep(notes, type = 'sine', vol = .05, gap = .08) {
  if (!sound || stage.skip) return;
  audio ??= new AudioContext();
  notes.forEach((f, i) => {
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * gap;
    o.type = type; o.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + .16);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .18);
  });
}
const SOUNDS = { clean: [[660, 990]], done: [[523, 659, 784]], throw: [[220, 160], 'triangle', .08], bad: [[196, 147], 'square', .025] };

function panel(title, part, html) {
  const who = info.team.find(t => t[2].startsWith(part));
  $('#panel').innerHTML = `<div><h2>${title}</h2><p class="who">${who ? `${esc(who[0])}, ${esc(who[1])}` : 'Whole team'}</p></div>${html}`;
  $('#panel').scrollTop = 0;
}
const bars = (rows, unit = '') => {
  const top = Math.max(...rows.map(r => r[1]), 1);
  return `<div class="bars">${rows.map(([n, v, color, text]) => `<div class="b"><span>${n}</span><b>${text ?? v.toLocaleString() + unit}</b><span class="t"><i style="width:${v / top * 100}%;background:${color}"></i></span></div>`).join('')}</div>`;
};
function tags(list, one) {
  $('#tags').className = one ? 'one' : '';
  $('#tags').innerHTML = list.map(t => `<div class="tag"><b>0</b>${t}</div>`).join('');
  return list.map((_, i) => v => { $('#tags').children[i].firstChild.textContent = v; });
}
let speaker = null, quiet = 0;
/** Text in a bubble above the robot. */
function talk(model, text, sec = 0) {
  speaker = text ? model : null; $('#bubble').textContent = text ?? ''; $('#bubble').hidden = !text;
  clearTimeout(quiet); if (sec) quiet = setTimeout(() => talk(null), sec * 1000);
  follow();
}
function follow() {
  if (!speaker?.robot) return;
  const v = speaker.robot.group.position.clone(); v.y = 1.35;
  const [x, y] = stage.screen(speaker, v), b = $('#bubble'), w = b.offsetWidth;
  b.style.transform = `translate(${Math.max(8, Math.min(stage.el.clientWidth - w - 8, x - w / 2))}px, ${Math.max(8, y - b.offsetHeight - 6)}px)`;
}
function log(text, key) {
  const ul = $('#log'); if (!ul) return;
  const li = document.createElement('li'); li.textContent = text; if (key) li.className = 'key';
  ul.prepend(li); while (ul.children.length > 60) ul.lastChild.remove();
}
/** Run an action from a button. The bar with Pause and Skip is shown while it runs. */
async function play(action, bar = true) {
  stage.restart(); syncBar(); $('#bar').hidden = !bar; talk(null);
  const run = stage.run;
  try { await action(); } catch (e) { if (e !== STOP) throw e; return; }
  finally { if (stage.run === run) { stage.skip = false; $('#bar').hidden = true; } }
}
function syncBar() { $('#pause').textContent = stage.paused ? 'Go on' : 'Pause'; }
const on = (id, fn) => { $(id).onclick = fn; $(id).disabled = false; };

/** Lines: [name, values, color]. xs are the labels below the chart. */
function lineChart(xs, lines, { low = 0, high, step, text, end }) {
  const svg = $('#lines'), W = svg.clientWidth, H = 220, l = 48, r = 14, t = 22, b = 30, ticks = [];
  const x = i => l + i * (W - l - r) / (xs.length - 1), y = v => H - b - (v - low) / (high - low) * (H - t - b);
  for (let v = low; v <= high + step / 2; v += step) ticks.push(v);
  svg.innerHTML = ticks.map(v => `<line x1="${l}" x2="${W - r}" y1="${y(v)}" y2="${y(v)}" stroke="#e3eaee"/><text x="${l - 8}" y="${y(v) + 4}" text-anchor="end">${text(v)}</text>`).join('')
    + xs.map((q, i) => `<text x="${x(i)}" y="${H - 8}" text-anchor="${i === xs.length - 1 && xs.length < 5 ? 'end' : 'middle'}">${q.toLocaleString()}</text>`).join('')
    + lines.map(([name, values, c]) => `<path d="${values.map((v, i) => (i ? 'L' : 'M') + x(i) + ' ' + y(v)).join('')}" fill="none" stroke="${c}" stroke-width="3"/>` + values.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="5" fill="${c}"><title>${name}, ${xs[i].toLocaleString()}: ${text(v)}</title></circle>`).join('')).join('');
  $('#key').innerHTML = lines.map(([name, values, c]) => `<span><i style="background:${c}"></i>${name}: ${text(values.at(-1))} ${end}</span>`).join('');
}
const slider = (id, name, lo, hi, v) => `<label class="field"><span>${name}</span><b id="${id}v">${v}</b><input type="range" id="${id}" min="${lo}" max="${hi}" value="${v}"></label>`;
/** Switch between the two parts of Task 6. */
const dataTabs = now => `<div class="seg" id="data">${[['predict', '200 rows, 2 models'], ['forest', '2,000 rows, 3 models']].map(([p, t]) => `<button data-page="${p}" class="${p === now ? 'on' : ''}" aria-pressed="${p === now}">${t}</button>`).join('')}</div>`;
const switchData = () => { $('#data').onclick = e => { const b = e.target.closest('[data-page]'); if (b && b.dataset.page !== page) open(b.dataset.page); }; };

function newOffice(data, accent, robot = true) {
  const m = stage.add(new OfficeModel(stage, { rooms: info.rooms, accent })).load(data);
  if (robot) new Robot(m, data.start);
  return m;
}

// ---------------------------------------------------------------- pages
const pages = {
  // ------------------------------------------------------------ home
  async home() {
    $('#hero').innerHTML = `<h1>Smart Office</h1><p>AI agents run a small office for one day. They clean it, deliver files, plan the day, play a game and predict dirty rooms.</p>
      <div class="row"><button class="go" id="h1">Start the day</button><button class="btn" id="h2">See the tasks</button></div>
      <table>${info.team.map(t => `<tr><td>${esc(t[0])}</td><td>${esc(t[1])}</td></tr>`).join('')}</table>`;
    on('#h1', () => { open('day'); setTimeout(() => { if (page === 'day') $('#start').click(); }, 500); }); on('#h2', () => open('design'));
    const m = newOffice(info.office, C.blue);
    stage.shift = stage.el.clientWidth > 860 ? .2 : 0; stage.top = .9; stage.low = .9; stage.arrange(.62);
    const { model } = await get('clean', { office: info.office });
    const r = m.robot;
    for (;;) {                                  // the robot works while you read
      for (let i = 1; i < model.history.length; i++) {
        const now = model.history[i], old = model.history[i - 1];
        if (same(now.pos, old.pos)) await r.clean(now.pos, .7); else await r.move(now.pos, .5);
      }
      r.cheer(); await stage.wait(1.4); m.setDirt(info.office.dirt); r.place(info.office.start);
    }
  },

  // ------------------------------------------------------------ full day
  async day() {
    panel('A full day', 'x', `<p class="big">Every agent gives its result to the next one.</p>
      <div class="flow"><span>Predict</span><i></i><span>Clean</span><i></i><span>Schedule</span><i></i><span>Deliver</span></div>
      <div class="row"><button class="go" id="start" disabled>Start the day</button><button class="btn" id="share">Does sharing help?</button></div>
      <div id="shared"></div><div><h3>What the agents say</h3><ul class="log" id="log"></ul></div>`);
    let m = newOffice(office, C.blue); stage.top = .84; stage.low = .56; stage.arrange(.55); stage.setTime(8);
    const slots = (plan = {}, now, done = [], failed = []) => {
      $('#dock').innerHTML = `<div class="note" id="note">8 am. Press Start the day.</div><div class="slots">${info.slots.map(s => {
        const n = Object.keys(plan ?? {}).find(k => plan[k] === s);
        return `<div class="slot ${s === now ? 'now' : ''}">${clock(s)}${n ? `<div class="card ${done.includes(n) ? 'done' : failed.includes(n) ? 'fail' : ''}"><b>${info.deliveries[n][0]}</b>${done.includes(n) ? 'Delivered' : failed.includes(n) ? 'No route' : 'To point ' + info.deliveries[n][1]}</div>` : ''}</div>`;
      }).join('')}</div>`;
    };
    const note = t => { $('#note').textContent = t; };
    slots(); log('Press Start the day.');
    on('#share', async () => {
      $('#shared').innerHTML = '<p>Running 100 mornings...</p>';
      const r = await get('sharing').catch(() => null); if (!r || !$('#shared')) return;
      $('#shared').innerHTML = `<h3>Average cleaning steps, 100 mornings</h3>${bars([['Without predictions', r.without, C.orange, r.without.toFixed(1)], ['With predictions', r.with, C.blue, r.with.toFixed(1)]])}
        <p class="small" style="margin-top:10px">Faster on ${r.better} days, slower on ${r.worse}, equal on ${r.same}.</p>`;
    });
    on('#start', () => play(async () => {
      $('#log').innerHTML = ''; stage.pick = null; slots(); stage.setTime(8);
      const problem = await get('check', { office });
      if (problem) { log(problem + ' Change the office in task 1.', true); return; }
      const d = await get('day', { office }), here = d.office, map = copy(office);
      map.dirt = []; m.load(map); m.robot.place(office.start); m.robot.carry(false);
      // 1 predict
      note('8 am. Which rooms are dirty?');
      for (const [i, room] of info.rooms.entries()) {
        const rec = d.records[room], dirty = d.predicted.includes(room);
        m.people(i, Math.round(rec.visitors / 4));
        talk(m, `${room}: ${rec.visitors} visitors, ${rec.hours_since_cleaning} hours since cleaning. I think it is ${dirty ? 'dirty' : 'clean'}.`);
        log(`${room}: probably ${dirty ? 'dirty' : 'clean'}.`);
        for (const [k] of m.tiles) { const c = k.split(',').map(Number); if (m.room(c) === i) m.paint(c, dirty ? '#a8743f' : null, .12); }
        await stage.wait(1.5);
      }
      m.people(0, 0); talk(null);
      // 2 clean
      note('The robot cleans the brown rooms first.'); here.dirt.forEach(c => m.addDirt(c)); await stage.wait(.6);
      for (let i = 1; i < d.history.length; i++) {
        const now = d.history[i], cleaned = same(now.pos, d.history[i - 1].pos);
        stage.setTime(8 + i / d.history.length);
        if (cleaned) { log(`Cleaned a square in the ${info.rooms[m.room(now.pos)]}.`); await m.robot.clean(now.pos, .45); }
        else await m.robot.move(now.pos, .2);
        if (i === d.clean_steps) for (const [k] of m.tiles) m.paint(k.split(',').map(Number), null);
      }
      const right = info.rooms.filter(r => d.predicted.includes(r) === d.really.includes(r)).length;
      log(`The office was clean after ${d.clean_steps} steps. ${right} of 6 predictions were right.`, true);
      // 3 schedule
      note('9 am. The schedule follows all 5 rules and has the least walking.'); talk(m, 'Now I plan the deliveries.');
      m.unmark(); m.robot.place(office.start);
      const part = {};
      for (const n of Object.keys(d.plan).sort((a, b) => d.plan[a] - d.plan[b])) { part[n] = d.plan[n]; slots(part); note('9 am. The schedule follows all 5 rules and has the least walking.'); beep([520]); await stage.wait(.45); }
      log(`Schedule ready. The whole trip needs ${d.walk} steps.`, true); await stage.wait(1); talk(null);
      // 4 deliver
      const done = [], failed = []; let path = [], at = 0, blocked = false, walked = 0;
      stage.pick = c => {
        if (same(c, m.robot.cell) || Object.values(map.points).some(p => same(p, c)) || (path[at] && same(path[at], c))) return;
        if (m.cones.has(c.join())) { m.removeCone(c); map.walls = map.walls.filter(w => !same(w, c)); return; }
        if (has(map.walls, c)) return;
        map.walls.push(c); m.addCone(c); beep([300, 240]); if (has(path.slice(at), c)) blocked = true;
      };
      for (const n of Object.keys(d.plan).sort((a, b) => d.plan[a] - d.plan[b])) {
        const [file, point] = info.deliveries[n], hour = d.plan[n], goal = map.points[point];
        slots(d.plan, hour, done, failed); note('Click a free square to block it. The robot will find another way.');
        m.robot.carry(true, COLORS[n]); log(`${clock(hour)}: ${file} to point ${point}.`); talk(m, `${file} to point ${point}`, 2);
        const find = async () => { m.unmark(); const r = await get('route', { office: map, from: m.robot.cell, to: goal }); path = r.path ?? []; at = 1; if (path.length) m.route(path, C.blue); return !!r.path; };
        let ok = await find(); const total = Math.max(1, path.length);
        while (ok && at < path.length) {
          if (blocked) {
            blocked = false; ok = await find(); beep(...SOUNDS.bad);
            talk(m, ok ? 'Blocked! I found another way.' : 'There is no way left.', 2.5); log(ok ? `Blocked. New route: ${path.length - 1} steps.` : 'There is no way left.', true);
            await stage.wait(.7); continue;
          }
          stage.setTime(hour + Math.min(.95, at / total * .9)); const next = path[at];
          await m.robot.move(next, .34); at++; walked++;
        }
        blocked = false; m.robot.carry(false);
        if (ok) { done.push(n); m.drop(point, COLORS[n]); beep(...SOUNDS.done); } else failed.push(n);
        slots(d.plan, hour, done, failed); note(ok ? `${file} delivered.` : `${file} could not be delivered.`); await stage.wait(.8);
      }
      // 5 results
      stage.pick = null; m.unmark(); stage.setTime(14); m.robot.cheer(); beep([523, 659, 784, 1046]);
      note(`2 pm. ${done.length} of 5 files delivered in ${walked} steps.`); log(`${done.length} of 5 files delivered in ${walked} steps.`, true);
      talk(m, 'The day is done. Now play against me in task 5!', 6);
    }));
  },

  // ------------------------------------------------------------ task 1
  async design() {
    panel('Office design', 'Task 1', `<div><h3>Choose, then click a square</h3><div class="seg" id="tools">${['Wall', 'Dirt', 'Start', 'Point 1', 'Point 2', 'Point 3'].map((t, i) => `<button class="${i ? '' : 'on'}">${t}</button>`).join('')}</div></div>
      <div class="row"><button class="btn" id="rnd">Random office</button><button class="btn" id="ours">Our office</button></div><p class="warn" id="problem"></p><p class="small">Walls are drawn as furniture. The robot cannot pass them.</p>
      <div><h3>PEAS</h3><div class="facts">${info.peas.map(p => `<div><b>${esc(p[0])}</b><span>${esc(p[1])}</span></div>`).join('')}</div></div>
      <div><h3>How the parts share data</h3><div class="facts">${info.shared.map(p => `<div><b>${esc(p[0])}</b><span>Takes: ${esc(p[1].toLowerCase())}. Gives: ${esc(p[2].toLowerCase())}.</span></div>`).join('')}</div></div>`);
    const m = newOffice(office, C.blue, false); stage.top = stage.low = .86; stage.arrange(.4, 0, 1.35);
    let tool = 'Wall';
    $('#tools').onclick = e => { if (e.target.matches('button')) { tool = e.target.textContent; [...$('#tools').children].forEach(b => b.classList.toggle('on', b === e.target)); } };
    const draw = async () => { m.load(office); $('#problem').textContent = await ask('check', { office }); };
    const flip = (list, c) => has(list, c) ? list.filter(x => !same(x, c)) : [...list, c];
    stage.pick = c => {
      if (same(c, office.start) || Object.values(office.points).some(p => same(p, c))) return;
      const free = () => { office.walls = office.walls.filter(x => !same(x, c)); office.dirt = office.dirt.filter(x => !same(x, c)); };
      if (tool === 'Wall') { office.dirt = office.dirt.filter(x => !same(x, c)); office.walls = flip(office.walls, c); }
      else if (tool === 'Dirt') { if (has(office.walls, c)) return; office.dirt = flip(office.dirt, c); }
      else { free(); if (tool === 'Start') office.start = c; else office.points[tool.at(-1)] = c; }
      beep([440]); draw().catch(() => {});
    };
    on('#rnd', async () => { const made = await ask('new_office'); if (page === 'design') { office = made; draw(); } }); on('#ours', () => { office = copy(info.office); draw(); });
    await draw();
  },

  // ------------------------------------------------------------ task 2
  async clean() {
    panel('Cleaning agents', 'Task 2', `<p class="big">Same office, same dirt. One robot forgets everything. The other one remembers.</p>
      <div class="row"><button class="go" id="start" disabled>Start the race</button><button class="btn" id="many" disabled>Try 100 random offices</button></div>
      <div id="result"></div><div><h3>What the model-based robot thinks</h3><ul class="log" id="log"></ul></div>
      <p class="small">On the right office: white squares are checked, yellow ones are seen but not checked, grey ones are unknown.</p>`);
    const a = newOffice(office, C.orange), b = newOffice(office, C.blue); stage.top = .6; stage.low = .9; stage.arrange(.42, 1.1);
    let put = tags(['Simple reflex', 'Model-based']);
    const data = await get('clean', { office }), problem = await get('check', { office });
    if (problem) { log(problem + ' Change the office in task 1.', true); $('#start').disabled = true; return; }
    log('Press Start the race.');
    const names = ['Simple reflex', 'Model-based'];
    const result = (x, y, title) => { $('#result').innerHTML = `<h3>${title}</h3>${bars([[names[0], x, C.orange], [names[1], y, C.blue]])}`; };
    on('#start', () => play(async () => {
      $('#log').innerHTML = ''; $('#result').innerHTML = ''; put = tags(names);
      for (const m of [a, b]) { m.load(office); m.robot.place(office.start); }
      const free = c => !has(office.walls, c), around = ([r, c]) => [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].filter(q => q.every(v => v >= 0 && v < 6) && free(q));
      for (const [k, t] of b.tiles) t.material.color.set('#a9b8c1');
      const seen = new Set(), look = cell => { b.paint(cell, '#ffffff', .1); seen.add(cell.join()); for (const q of around(cell)) if (!seen.has(q.join())) b.paint(q, '#ffe08a'); };
      look(office.start);
      const H = [data.reflex.history, data.model.history], R = [a.robot, b.robot], last = [data.reflex.steps, data.model.steps];
      const step = async (k, i, sec) => {
        const h = H[k]; if (i >= h.length) return;
        const now = h[i], stay = same(now.pos, h[i - 1].pos);
        if (k && !stay) look(now.pos);
        if (stay) await R[k].clean(now.pos, sec * 1.3); else await R[k].move(now.pos, sec);
        if (i <= last[k]) put[k](i);
        if (i === last[k]) { beep(...SOUNDS.done); R[k].cheer(); }
      };
      for (let i = 1; i < Math.max(H[0].length, H[1].length); i++) {
        const both = i < H[1].length;
        if (both) { log(`Step ${i}: ${H[1][i].why}`); talk(b, same(H[1][i].pos, H[1][i - 1].pos) ? 'Dirty. I clean it.' : 'Not checked yet, so I go here.'); }
        else if (i === H[1].length) { talk(b, 'I checked every square. I am finished.', 5); log(`Finished. The last dirt was cleaned at step ${last[1]}, and at step ${H[1].length - 1} I was sure.`, true); }
        await Promise.all([step(0, i, both ? .3 : .07), step(1, i, .3)]);
      }
      result(last[0], last[1], 'Steps to clean our office');
      if (!data.reflex.clean) log('The simple reflex robot reached the step limit and gave up.', true);
    }));
    on('#many', async () => {
      const r = await get('clean_many').catch(() => null); if (!r) return;
      result(Math.round(r[names[0]]), Math.round(r[names[1]]), 'Average steps, 100 random offices');
      $('#result').insertAdjacentHTML('beforeend', `<p class="small" style="margin-top:10px">Model-based was faster in ${r.model_wins} of 100 offices.</p>`);
    });
  },

  // ------------------------------------------------------------ task 3
  async deliver() {
    panel('Delivery agent', 'Task 3', `<p class="big">Both find the shortest way. BFS looks everywhere. A* looks towards the goal first.</p>
      <div class="row"><button class="go" id="start" disabled>Start the search</button><button class="btn" id="many" disabled>Try 100 random offices</button></div>
      <div id="result"></div><div><h3>Step by step</h3><ul class="log" id="log"></ul></div>
      <p class="small">Coloured squares were explored. The number shows the order. Dots show the route.</p>`);
    const map = { ...office, dirt: [] }, a = newOffice(map, C.orange), b = newOffice(map, C.blue); stage.top = .6; stage.low = .9; stage.arrange(.42, 1.1);
    let put = tags(['BFS, squares explored', 'A*, squares explored']);
    const data = await get('deliver', { office }), problem = await get('check', { office });
    if (problem) { log(problem + ' Change the office in task 1.', true); $('#start').disabled = true; return; }
    log('Press Start the search.');
    const table = legs => {
      const sum = (k, f) => data[k].slice(0, legs).reduce((t, l) => t + f(l), 0);
      $('#result').innerHTML = `<table class="grid"><tr><th>Route</th><th>BFS path</th><th>A* path</th><th>BFS nodes</th><th>A* nodes</th></tr>${data.bfs.slice(0, legs).map((l, i) => `<tr><td>To point ${l.to}</td><td>${l.length}</td><td>${data.astar[i].length}</td><td>${l.explored.length}</td><td>${data.astar[i].explored.length}</td></tr>`).join('')}
        <tr><th>Total</th><th>${sum('bfs', l => l.length)}</th><th>${sum('astar', l => l.length)}</th><th>${sum('bfs', l => l.explored.length)}</th><th>${sum('astar', l => l.explored.length)}</th></tr></table>`;
    };
    on('#start', () => play(async () => {
      $('#log').innerHTML = ''; $('#result').innerHTML = ''; put = tags(['BFS, squares explored', 'A*, squares explored']);
      const M = [a, b], count = [0, 0];
      for (const m of M) { m.load(map); m.robot.place(office.start); }
      for (let g = 0; g < data.bfs.length; g++) {
        const legs = [data.bfs[g], data.astar[g]];
        log(`To point ${legs[0].to}: both paths are ${legs[0].length} steps. BFS explores ${legs[0].explored.length} squares, A* explores ${legs[1].explored.length}.`, true);
        await Promise.all(M.map(async (m, k) => {
          m.unmark(); m.robot.carry(true, COLORS[['A', 'B', 'C'][g]]); const leg = legs[k];
          for (const [i, c] of leg.explored.entries()) { m.paint(c, k ? C.paleBlue : C.paleOrange, .16); m.number(c, i + 1); put[k](++count[k]); await stage.wait(.13); }
          m.route(leg.path, k ? C.blue : C.orange); if (k) talk(m, 'Found it. BFS is still searching.', 1.6);
        }));
        await stage.wait(.4);
        await Promise.all(M.map(async (m, k) => { for (const c of legs[k].path.slice(1)) await m.robot.move(c, .24); m.robot.carry(false); m.drop(legs[k].to, COLORS[['A', 'B', 'C'][g]]); }));
        beep(...SOUNDS.done); table(g + 1); await stage.wait(.9);
      }
      a.robot.cheer(); b.robot.cheer();
    }));
    on('#many', async () => {
      const r = await get('deliver_many').catch(() => null); if (!r) return;
      $('#result').innerHTML = `<h3>Average nodes explored, 100 random offices</h3>${bars([['BFS', r.BFS.explored, C.orange, r.BFS.explored.toFixed(1)], ['A*', r['A*'].explored, C.blue, r['A*'].explored.toFixed(1)]])}
        <p class="small" style="margin-top:10px">Average path: ${r.BFS.length.toFixed(1)} steps for both. The path length was the same in ${r.same_length} of 100 offices.</p>`;
    });
  },

  // ------------------------------------------------------------ task 4
  async schedule() {
    const box = (r, i, on) => `<label class="check"><input type="checkbox" id="r${i}" ${on ? 'checked' : ''}>${r.text}</label>`;
    const all = [...info.rules, ...info.extra];
    panel('Scheduling agent', 'Task 4', `<p class="big">Five deliveries, five time slots, one in each slot.</p>
      <div><h3>Our rules</h3>${info.rules.map((r, i) => box(r, i, true)).join('')}<h3 style="margin-top:12px">More rules to try</h3>${info.extra.map((r, i) => box(r, i + 5, false)).join('')}</div>
      <div class="row"><button class="go" id="smart">Watch smart search</button><button class="btn" id="plain">Watch plain search</button></div><div id="result"></div>`);
    const m = newOffice({ ...office, dirt: [] }, C.blue); stage.top = .84; stage.low = .46; stage.arrange(.55);
    let data;
    const board = (plan = {}, bad, text) => {
      const tray = Object.keys(info.deliveries).filter(n => !(n in plan) && n !== bad?.name);
      $('#dock').innerHTML = `<div class="note" id="note"></div><div class="slots">${info.slots.map(s => {
        const n = bad?.slot === s ? bad.name : Object.keys(plan).find(k => plan[k] === s);
        return `<div class="slot">${clock(s)} to ${clock(s + 1)}${n ? `<div class="card ${bad?.slot === s ? 'bad' : ''}"><b>${n}: ${info.deliveries[n][0]}</b>To point ${info.deliveries[n][1]}</div>` : ''}</div>`;
      }).join('')}</div>`;
      $('#note').textContent = text ?? (tray.length ? `Still waiting: ${tray.join(', ')}` : '');
    };
    const solve = async () => {
      const rules = all.filter((_, i) => $('#r' + i).checked).map(r => r.rule);
      data = await get('schedule', { office, rules });
      const s = data.steps;
      $('#result').innerHTML = `<h3>Slots tried</h3>${bars([['Plain backtracking', data.plain.tries, C.orange], ['Smart backtracking', data.smart.tries, C.blue]])}
        <p style="margin-top:12px">${data.valid ? `${data.valid} of 120 orders follow the rules.${s < 999 ? ` The best one needs ${s} steps of walking.` : ''}` : '<span class="warn">No schedule can follow all of these rules. Switch one off.</span>'}</p>`;
      board(data.best ?? {}, null, data.best ? 'Best schedule: all rules, least walking' : 'No schedule is possible');
    };
    $('#panel').onchange = () => { stage.restart(); $('#bar').hidden = true; m.unmark(); m.robot.place(office.start); solve().catch(() => {}); };
    const watch = kind => play(async () => {
      const run = data[kind], order = [], plan = {}; m.unmark(); m.robot.place(office.start); board({}); await stage.wait(.4);
      for (const t of run.trace) {
        if (order.includes(t.name)) for (const n of order.splice(order.indexOf(t.name))) delete plan[n];
        if (t.slot === null) { board(plan, null, `${t.name}: ${t.problem}`); await stage.wait(1); continue; }
        if (t.problem) { board(Object.fromEntries(Object.entries(plan).filter(([, s]) => s !== t.slot)), t, `${t.name} at ${clock(t.slot)}: ${t.problem}`); beep(...SOUNDS.bad); await stage.wait(1); board(plan); }
        else { plan[t.name] = t.slot; order.push(t.name); board(plan, null, `${t.name} at ${clock(t.slot)}: ok`); beep([520]); await stage.wait(.75); }
      }
      if (!run.plan) { board({}, null, 'No schedule is possible'); return; }
      board(run.plan, null, `Solved after ${run.tries} tries`); await stage.wait(1.5);
      if (data.steps >= 999) return;
      board(data.best, null, `Best schedule: all rules, least walking (${data.steps} steps)`);
      for (const n of Object.keys(data.best).sort((x, y) => data.best[x] - data.best[y])) {
        const point = info.deliveries[n][1], r = await get('route', { office, from: m.robot.cell, to: office.points[point] });
        m.unmark(); m.route(r.path, C.blue); m.robot.carry(true, COLORS[n]); talk(m, `${clock(data.best[n])}: ${info.deliveries[n][0]}`, 2);
        stage.setTime(data.best[n]); for (const c of r.path.slice(1)) await m.robot.move(c, .24);
        m.robot.carry(false); m.drop(point, COLORS[n]); beep(...SOUNDS.done); await stage.wait(.4);
      }
      m.unmark(); m.robot.cheer();
    });
    on('#smart', () => watch('smart')); on('#plain', () => watch('plain'));
    await solve();
  },

  // ------------------------------------------------------------ task 5
  async game() {
    const G = info.game, NAMES = 'ABCDE';
    panel('Can you beat the robot?', 'Task 5', `<ol class="steps rules"><li>You are the purple mess maker. Click a clean square to throw dirt.</li><li>Then the robot moves one square, or cleans the square it is on.</li><li>After ${G.rounds} rounds we count. With <b>${G.limit} or more</b> dirty squares you win. With fewer, the robot wins.</li></ol>
      <div class="row"><button class="go" id="start" disabled>New game</button><button class="btn" id="auto">Let the computer throw</button></div>
      <label class="check"><input type="checkbox" id="explain"> Explain every move step by step</label>
      <div><h3>What the robot is thinking</h3><svg class="tree" id="tree"></svg><p class="legend"><span><i class="yes"></i>your reply, checked</span><span><i></i>skipped by Alpha-Beta</span></p></div>
      <div id="nodes"></div>
      <div><h3>Does thinking ahead help?</h3><button class="btn" id="many">Test 200 games</button><div id="result" style="margin-top:12px"></div></div>
      <div><h3>Positions checked, by moves ahead</h3><p id="key"></p><svg class="line" id="lines"></svg></div>`);
    const m = stage.add(new OfficeModel(stage, { n: 3, accent: C.blue })); new Robot(m, G.pos); new Monster(m);
    m.tall = 1.2; stage.top = .66; stage.low = .64; stage.arrange(.45); m.load({ dirt: G.dirt });
    $('#tags').className = 'game'; $('#tags').innerHTML = '<div id="score"></div><div id="turn"></div>';
    $('#dock').innerHTML = '<div class="say"><p id="say"></p><button class="go" id="next" hidden>Next</button></div>';
    ask('depths').then(rows => { if (page === 'game') lineChart(rows.map(q => q.depth), [['Minimax', rows.map(q => q.minimax), C.orange], ['Alpha-Beta', rows.map(q => q.alphabeta), C.blue]], { high: 8000, step: 2000, text: v => v.toLocaleString(), end: 'at 6 moves' }); }).catch(() => {});

    let pos = G.pos, dirt = copy(G.dirt), round = 1, total = [0, 0], busy = true, auto = false, goOn = null;
    const you = () => auto ? 'the mess maker' : 'you', your = () => auto ? 'the mess maker’s' : 'your';
    const turn = (who, text) => { $('#turn').className = who; $('#turn').textContent = text; };
    const score = () => {
      $('#score').innerHTML = `<b>${dirt.length}</b> of 9 squares dirty<div class="pips">${Array.from({ length: 9 }, (_, i) => `<i class="${i < dirt.length ? 'on' : ''} ${i >= G.limit - 1 ? 'goal' : ''}"></i>`).join('')}</div><small>Round ${Math.min(round, G.rounds)} of ${G.rounds}. ${auto ? 'The mess maker wins' : 'You win'} at ${G.limit}.</small>`;
    };
    /** Show one sentence. In explain mode we wait for the Next button. */
    const say = async (text, sec) => {
      $('#say').textContent = text;
      if (!$('#explain').checked) return stage.wait(sec * (round === 1 ? 1 : .65));
      $('#next').hidden = false;
      await stage.guard(new Promise(done => { goOn = done; }));
      $('#next').hidden = true;
    };
    $('#next').onclick = () => goOn?.();
    $('#explain').onchange = e => { if (!e.target.checked) goOn?.(); };

    /** The tree: the robot's choices, and below them the replies of the mess maker. */
    const drawTree = (options, best) => {
      const svg = $('#tree'), W = svg.clientWidth, count = options.reduce((a, o) => a + o.replies.length, 0), gap = (W - 12) / count;
      let at = 6; const lines = [], dots = [], heads = [];
      options.forEach((o, i) => {
        const x = at + gap * o.replies.length / 2, pick = i === best ? ' pick' : '';
        lines.push(`<path class="a${pick}" d="M${W / 2} 34 L${x} 74"/>`);
        o.replies.forEach((r, j) => {
          const a = at + gap * (j + .5), y = j % 2 ? 190 : 174, c = r.skipped ? 'skip' : 'seen', d = `style="--d:${(i * 5 + j) * 22}ms"`;
          lines.push(`<path class="b ${c}" ${d} d="M${x} 118 L${a} ${y}"/>`);
          dots.push(`<circle class="${c}" ${d} cx="${a}" cy="${y}" r="${Math.min(5, gap * .46)}"><title>${r.skipped ? 'Skipped' : r.positions + ' positions checked'}</title></circle>`);
        });
        heads.push(`<g class="head${pick}"><rect x="${x - 23}" y="74" width="46" height="44" rx="11"/><text x="${x}" y="93" class="n">${NAMES[i]}</text><text x="${x}" y="110" class="d">${o.dirty} dirty</text></g>`);
        at += gap * o.replies.length;
      });
      svg.setAttribute('class', 'tree'); svg.innerHTML = `${lines.join('')}${dots.join('')}${heads.join('')}<rect class="root" x="${W / 2 - 34}" y="6" width="68" height="28" rx="14"/><text class="root" x="${W / 2}" y="25">Robot</text>`;
    };
    const step = n => { for (let i = 1; i <= n; i++) $('#tree').classList.add('s' + i); };

    const cleaner = async () => {
      busy = true; m.unmark(); turn('robot', 'The robot is thinking');
      const r = await get('game', { pos, dirt, depth: 4, turn: 'cleaner' }), [kind, cell] = r.move, list = r.options;
      const best = list.findIndex(o => o.move[0] === kind && same(o.move[1], cell)), me = list[best], name = NAMES[best];
      drawTree(list, best); total[0] += r.minimax; total[1] += r.alphabeta;
      // 1. the choices
      let pins = []; const high = o => o.move[0] === 'clean' ? 1.75 : 1.3;
      const label = (text, color) => { pins.forEach(p => m.group.remove(p)); pins = list.map((o, i) => m.tag(o.move[1], text(o, i), color(i), high(o), .46)); };
      for (const o of list) if (o.move[0] === 'move') m.ghost(o.move[1]);
      label((_, i) => NAMES[i], () => C.ink); step(1);
      const clean = list.findIndex(o => o.move[0] === 'clean');
      await say(`The robot has ${list.length} choices. ${clean < 0 ? 'It can move to any of these squares.' : `${NAMES[clean]} is to clean here. The others are moves.`}`, 1.3);
      // 2. looking ahead
      step(2);
      await say(`For each choice it looks 4 moves ahead: its move, ${your()} throw, its next move, ${your()} next throw.`, 1.9);
      // 3. Alpha-Beta
      const skipped = list.reduce((a, o) => a + o.replies.filter(q => q.skipped).length, 0);
      step(3);
      $('#nodes').innerHTML = `<h3>Positions checked for this move</h3>${bars([['Minimax', r.minimax, C.orange], ['Alpha-Beta', r.alphabeta, C.blue]])}<p class="small" style="margin-top:10px">${r.same ? 'Both choose the same move.' : 'They choose different moves.'} Whole game so far: ${total[0].toLocaleString()} and ${total[1].toLocaleString()}.</p>`;
      if (skipped) await say(`It skips the ${skipped} grey replies. Those choices cannot beat the best one so far, so checking more is a waste.`, 1.6);
      // 4. the result of every choice
      step(4); label((o, i) => `${NAMES[i]}: ${o.dirty} dirty`, i => i === best ? '#0b6e55' : C.ink); m.paint(cell, '#8fe0c4');
      const equal = list.filter(o => o !== me && o.dirty === me.dirty), draw = equal.some(o => o.score === me.score);
      await say(!equal.length ? `${name} leaves the fewest dirty squares, so the robot chooses ${name}.`
        : draw ? `Some choices are equally good. The robot takes the first one, ${name}.` : `Some choices leave the same dirt. ${name} keeps the robot closer to dirt, so it chooses ${name}.`, 1.8);
      // 5. only in explain mode: the four moves on the board
      if ($('#explain').checked) {
        m.unmark();
        r.plan.forEach(([, c], i) => { if (c) m.tag(c, String(i + 1), i % 2 ? '#7b4bd1' : C.blue, r.plan.slice(0, i).some(q => q[1] && same(q[1], c)) ? 1.25 : .72, .46); });
        await say(`Its plan, if both play their best: the robot does 1 and 3 (blue), ${you()} throw${auto ? 's' : ''} at 2 and 4 (purple). Then ${me.dirty} squares are dirty.`, 0);
      }
      m.unmark(); turn('robot', kind === 'clean' ? 'The robot cleans' : 'The robot moves');
      if (kind === 'clean') { await m.robot.clean(cell); dirt = dirt.filter(c => !same(c, cell)); } else { await m.robot.move(cell, .45); pos = cell; }
      score(); await stage.wait(.35);
      if (!auto) {
        turn('you', 'Your turn'); $('#say').textContent = 'Click a clean square to throw dirt. Try a square that is far from the robot.';
        for (const c of free()) m.paint(c, '#ffe9a8');
      }
      busy = false;
    };
    const free = () => [...m.tiles.keys()].map(k => k.split(',').map(Number)).filter(c => !has(dirt, c));
    const drop = async cell => {
      busy = true; m.unmark(); turn('you', auto ? 'The mess maker throws' : 'You throw');
      if (cell) { await m.monster.throw(cell); dirt = [...dirt, cell]; }
      score(); await stage.wait(.4);
      if (round === G.rounds) return finish();
      round++; score(); await cleaner();
    };
    const finish = () => {
      const won = dirt.length >= G.limit, who = won ? (auto ? 'The mess maker wins' : 'You win!') : 'The robot wins';
      stage.pick = null; turn(won ? 'you' : 'robot', who); (won ? m.monster : m.robot).cheer(); stage.sound(won ? 'bad' : 'done'); $('#say').textContent = '';
      sheet(`<h2>${who}</h2><p>${dirt.length} of 9 squares are dirty. ${won ? `The robot had to keep it below ${G.limit}.` : `${auto ? 'The mess maker' : 'You'} needed ${G.limit}.`}</p><p class="small">In this game Minimax checked ${total[0].toLocaleString()} positions. Alpha-Beta checked ${total[1].toLocaleString()} and chose the same moves.</p>`, 'Play again');
    };
    const begin = async computer => {
      auto = computer; $('#sheet').hidden = true; $('#next').hidden = true; pos = G.pos; dirt = copy(G.dirt); round = 1; total = [0, 0]; $('#nodes').innerHTML = '';
      m.unmark(); m.load({ dirt }); m.robot.place(pos); score();
      stage.pick = computer ? null : c => {
        if (busy) return;
        if (has(dirt, c)) { $('#say').textContent = 'That square is already dirty. Choose a clean one.'; return; }
        drop(c).catch(e => { if (e !== STOP) throw e; });
      };
      await cleaner();
      while (auto && round <= G.rounds && !$('#turn').textContent.includes('win')) { const r = await get('game', { pos, dirt, depth: 4, turn: 'mess' }); await drop(r.move[1]); }
    };
    const start = computer => play(() => begin(computer), computer);
    const sheet = (html, go) => {
      $('#sheet').innerHTML = `${html}<div class="row"><button class="go" data-go="play">${go}</button><button class="btn" data-go="explain">Play with explanations</button></div>`;
      $('#sheet').hidden = false;
      $('#sheet').onclick = e => { const b = e.target.closest('[data-go]'); if (!b) return; $('#explain').checked = b.dataset.go === 'explain'; start(false); };
    };
    on('#start', () => start(false)); on('#auto', () => start(true));
    on('#many', async () => {
      $('#many').disabled = true; const r = await ask('many_games').catch(() => null); if (page !== 'game' || !r) return;
      $('#many').disabled = false;
      $('#result').innerHTML = `${bars([['Robot that looks 4 moves ahead', r['Smart cleaner, random mess maker'] * 100, C.blue], ['Robot that moves at random', r['Random cleaner, random mess maker'] * 100, C.orange]].map(([n, v, c]) => [n, v, c, Math.round(v) + '% won']))}<p class="small" style="margin-top:10px">The dirt was thrown at random. A perfect mess maker still beats the robot, because the robot often needs one turn to move and one to clean.</p>`;
    });
    score(); turn('', 'Ready?');
    sheet(`<h2>Can you beat the robot?</h2><ol class="steps"><li>You are the purple mess maker. You throw dirt.</li><li>The robot moves one square or cleans.</li><li>After ${G.rounds} rounds, ${G.limit} or more dirty squares and you win.</li></ol>`, 'Play');
  },

  // ------------------------------------------------------------ task 6
  async predict() {
    panel('Prediction agent', 'Task 6', `${dataTabs('predict')}<p class="big">Click a room and move the sliders. Is it dirty? <b>The data is made up.</b></p>
      <div><h3 id="room"></h3>${slider('hour', 'Hour of the day', 8, 18, 13)}${slider('vis', 'Visitors', 0, 40, 25)}${slider('since', 'Hours since cleaning', 1, 24, 10)}</div>
      <div class="two" id="answers"></div><div><h3>How the Decision Tree decides</h3><ol class="steps" id="tree"></ol></div><div><h3>How KNN decides</h3><p id="knn" style="font-size:15px"></p></div>
      <div id="acc"><p class="small">Training the models...</p></div>`);
    const m = newOffice({ walls: office.walls, dirt: [], start: null, points: {} }, C.blue, false); stage.top = .86; stage.low = .9; stage.arrange(.5);
    switchData(); let room = 3, turn = 0;
    const update = async () => {
      const record = { room_type: info.rooms[room], hour: +$('#hour').value, visitors: +$('#vis').value, hours_since_cleaning: +$('#since').value };
      $('#room').textContent = record.room_type; $('#hourv').textContent = clock(record.hour); $('#visv').textContent = record.visitors; $('#sincev').textContent = record.hours_since_cleaning;
      m.people(room, Math.round(record.visitors / 4));
      const now = ++turn, r = await get('predict', { record }); if (now !== turn) return;
      const word = { yes: 'Dirty', no: 'Clean' }, near = r.nearest;
      $('#answers').innerHTML = `<div class="ans ${r.knn}">KNN says<b>${word[r.knn]}</b></div><div class="ans ${r.tree}">Tree says<b>${word[r.tree]}</b></div>`;
      $('#tree').innerHTML = r.questions.map(q => `<li>${esc(q)}</li>`).join('');
      $('#knn').textContent = near.length === 1 ? `The most similar room in the data is a ${near[0].room_type} at ${clock(near[0].hour)} with ${near[0].visitors} visitors, ${near[0].hours_since_cleaning} hours after cleaning. It was ${near[0].dirty === 'yes' ? 'dirty' : 'clean'}.`
        : `It looks at the ${near.length} most similar rooms. ${near.filter(n => n.dirty === 'yes').length} of them were dirty.`;
      const votes = (r.knn === 'yes') + (r.tree === 'yes'), free = [];
      for (const [k] of m.tiles) { const c = k.split(',').map(Number), mine = m.room(c) === room; if (mine && !has(office.walls, c)) free.push(c); m.paint(c, mine ? ['#7fdcc4', '#ffe08a', '#d9a273'][votes] : '#eef2f4'); }
      m.setDirt(votes === 2 ? free.slice(0, 3) : []);
    };
    stage.pick = c => { room = m.room(c); beep([440]); update().catch(() => {}); };
    $('#panel').oninput = () => update().catch(() => {});
    await update();
    const r = await get('models'), pct = v => (v * 100).toFixed(0) + '%', list = o => [['KNN', o.KNN * 100, C.blue, pct(o.KNN)], ['Decision Tree', o['Decision Tree'] * 100, C.orange, pct(o['Decision Tree'])], ['Always the same answer', o['Always guess'] * 100, '#9aabb5', pct(o['Always guess'])]];
    $('#acc').innerHTML = `<h3>Accuracy on 50 test rooms</h3>${bars(list(r.accuracy))}<h3 style="margin-top:18px">Average accuracy on 5 different splits</h3>${bars(list(r.splits))}`;
  },

  // ------------------------------------------------------------ task 6, big data
  async forest() {
    const names = { room_type: 'Room', room_size: 'Room size', weather: 'Weather', day: 'Day', meeting: 'Meeting today' };
    const first = { room_type: 'Kitchen', room_size: 'Medium', weather: 'Rainy', day: 'Monday', meeting: 'no' };
    const cap = s => s[0].toUpperCase() + s.slice(1);
    panel('Random Forest', 'Task 6', `${dataTabs('forest')}<p class="big">100 trees vote. If more than half say dirty, the room is dirty. <b>The data is made up.</b></p>
      <div><div class="picks">${Object.entries(names).map(([k, t]) => `<label>${t}<select id="${k}">${info.big[k].map(v => `<option value="${v}"${v === first[k] ? ' selected' : ''}>${cap(v)}</option>`).join('')}</select></label>`).join('')}</div>
      ${slider('hour', 'Hour of the day', 8, 18, 13)}${slider('vis', 'Visitors', 0, 40, 14)}${slider('since', 'Hours since cleaning', 1, 24, 10)}</div>
      <div class="three" id="answers"></div><div id="more"><p class="small">Testing the models on the big data. The first time this takes about a minute.</p></div>`);
    switchData();
    const m = stage.add(new ForestModel(stage)); stage.top = .82; stage.low = .94; stage.arrange(.45, 1.6, .95);
    const put = tags(['of 100 trees say dirty'], true); let turn = 0;
    const update = async () => {
      const record = { hour: +$('#hour').value, visitors: +$('#vis').value, hours_since_cleaning: +$('#since').value };
      for (const k in names) record[k] = $('#' + k).value;
      $('#hourv').textContent = clock(record.hour); $('#visv').textContent = record.visitors; $('#sincev').textContent = record.hours_since_cleaning;
      const now = ++turn, r = await get('vote', { record }); if (now !== turn) return;
      put[0](r.dirty_votes); m.vote(r.trees);
      $('#answers').innerHTML = [['KNN', 'KNN'], ['Tree', 'Decision Tree'], ['Forest', 'Random Forest']].map(([t, n]) => `<div class="ans ${r.answers[n]}">${t}<b>${r.answers[n] === 'yes' ? 'Dirty' : 'Clean'}</b></div>`).join('');
    };
    $('#panel').oninput = () => update().catch(() => {});
    await update();
    const r = await get('big'), models = ['KNN', 'Decision Tree', 'Random Forest'], pct = v => Math.round(v * 100) + '%', one = v => (Math.abs(v) < .0005 ? 0 : v * 100).toFixed(1) + '%';
    const top = Math.max(...Object.values(r.why));
    $('#more').innerHTML = `<h3>Small data or big data?</h3>
      <table class="grid"><tr><th>Average of 5 splits</th><th>200 rows</th><th>2,000 rows</th></tr>${[...models, 'Always guess'].map(n => `<tr><td>${n === 'Always guess' ? 'Always the same answer' : n}</td><td>${pct(r.scores.small[n])}</td><td>${pct(r.scores.big[n])}</td></tr>`).join('')}</table>
      <p class="small">Without the day column, KNN gets ${pct(r.knn_without_day)} on the big data. The day is useless here, but KNN still compares it.</p>
      <h3>Does it help to train on more rows?</h3><p id="key"></p><svg class="line" id="lines" role="img" aria-label="Accuracy of the three models with more training rows"></svg>
      <p class="small">Training rows from left to right. The test rooms stay the same.</p>
      <h3>Which column matters most?</h3><div class="bars thin">${Object.entries(r.why).map(([k, v]) => `<div class="b"><span>${cap(k.replaceAll('_', ' '))}</span><b>${one(v)}</b><span class="t"><i style="width:${Math.max(0, v / top * 100)}%;background:${C.blue}"></i></span></div>`).join('')}</div>
      <p class="small">We mix up one column and see how much accuracy the forest loses. Around 0 means the column does not help.</p>`;
    lineChart(r.more_rows.rows, models.map((n, i) => [n, r.more_rows.accuracy[n], [C.blue, C.orange, C.mint][i]]), { low: .6, high: .9, step: .1, text: pct, end: `at ${r.more_rows.rows.at(-1).toLocaleString()}` });
  },

  // ------------------------------------------------------------ task 7
  async matrix() {
    panel('Confusion matrix', 'x', `<p class="big">Accuracy says how many answers were right. This shows which mistakes were made.</p>
      <div class="row"><button class="go" id="start" disabled>Test the 50 rooms</button></div><div id="result"></div>
      <p class="small">Brown cubes are dirty rooms, green cubes are clean rooms. Red areas are mistakes. Point at a cube to see the room.</p>`);
    let a, b; const build = () => { for (const m of stage.models) stage.scene.remove(m.group); stage.models = []; a = stage.add(new MatrixModel(stage, C.blue)); b = stage.add(new MatrixModel(stage, C.orange)); stage.top = .62; stage.low = .92; stage.arrange(.3, .9, 1.35); };
    build(); const names = ['KNN', 'Decision Tree']; let put = tags(['KNN, right answers', 'Decision Tree, right answers']);
    const data = await get('models');
    stage.onhover = (h, e) => {
      const tip = $('#tip'); tip.hidden = !h?.info; if (!h?.info) return;
      const r = h.info, box = stage.el.getBoundingClientRect();
      tip.textContent = `${r.room_type} at ${clock(r.hour)}, ${r.visitors} visitors, ${r.hours_since_cleaning} hours since cleaning. Really ${r.dirty === 'yes' ? 'dirty' : 'clean'}.`;
      tip.style.transform = `translate(${Math.min(e.clientX - box.left + 14, box.width - 285)}px, ${e.clientY - box.top + 14}px)`;
    };
    on('#start', () => play(async () => {
      build(); put = tags(['KNN, right answers', 'Decision Tree, right answers']); $('#result').innerHTML = '';
      const right = [0, 0];
      for (const [i, row] of data.rows.entries()) {
        await Promise.all([a, b].map((m, k) => {
          const said = data.models[names[k]].said[i], truth = row.dirty, kind = truth === 'yes' ? (said === 'yes' ? 'TP' : 'FN') : (said === 'yes' ? 'FP' : 'TN');
          if (kind[0] === 'T') put[k](++right[k]);
          return m.drop(kind, row, i < 6 ? .5 : .16);
        }));
        if (i % 3 === 0) beep([420 + i * 6], 'sine', .02);
      }
      const M = names.map(n => data.models[n]);
      [a, b].forEach((m, k) => { for (const q of ['TP', 'FN', 'FP', 'TN']) m.label(q, M[k].box[q], q[0] === 'T'); });
      beep(...SOUNDS.done);
      const pct = v => Math.round(v * 100) + '%', row = (t, f) => `<tr><td>${t}</td><td>${f(M[0])}</td><td>${f(M[1])}</td></tr>`;
      const best = M[0].box.FN < M[1].box.FN ? 'KNN' : 'the Decision Tree';
      $('#result').innerHTML = `<table class="grid"><tr><th></th><th>KNN</th><th>Tree</th></tr>${row('Dirty rooms found (TP)', x => x.box.TP)}${row('Dirty rooms missed (FN)', x => x.box.FN)}${row('False alarms (FP)', x => x.box.FP)}${row('Clean rooms right (TN)', x => x.box.TN)}${row('Accuracy', x => pct(x.accuracy))}${row('Precision', x => pct(x.precision))}${row('Recall', x => pct(x.recall))}</table>
        <p style="margin-top:14px">A missed dirty room is the worse mistake, because it stays dirty. Here ${best} misses fewer.</p>`;
    }));
  },
};

// ---------------------------------------------------------------- menu
const MENU = [['day', 'Full day'], ['design', '1 Design'], ['clean', '2 Cleaning'], ['deliver', '3 Delivery'], ['schedule', '4 Schedule'], ['game', '5 Game'], ['predict', '6 Prediction'], ['matrix', '7 Confusion matrix']];
function open(name) {
  page = name; stage.clear(); talk(null); stage.setTime(11);
  Object.assign(stage, { top: .8, low: .8 });
  for (const id of ['#hero', '#tags', '#dock']) $(id).innerHTML = '';
  $('#tip').hidden = $('#bar').hidden = $('#sheet').hidden = true; $('#panel').oninput = $('#panel').onchange = null;
  $('main').classList.toggle('home', name === 'home');
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.page === (name === 'forest' ? 'predict' : name)));
  if (location.hash !== '#' + name) history.replaceState(null, '', '#' + name);
  pages[name]().catch(e => { if (e !== STOP) throw e; });
}
$('#nav').innerHTML = MENU.map(([id, text]) => `<button data-page="${id}">${text}</button>`).join('');
document.querySelector('header').onclick = e => { const b = e.target.closest('[data-page]'); if (b) open(b.dataset.page); };
on('#pause', () => { stage.paused = !stage.paused; syncBar(); });
on('#skip', () => {
  stage.paused = false; syncBar(); if (page === 'day') return hurry();
  stage.skip = true; for (const t of [...stage.tweens]) { stage.tweens.delete(t); t.fn(1); t.done(); }
});
/** In the full day, Skip only jumps a few seconds, so the deliveries are not missed. */
function hurry() { const old = stage.speed; stage.speed = 30; setTimeout(() => { stage.speed = old; }, 900); }
$('#speeds').onclick = e => { if (!e.target.dataset.v) return; stage.speed = +e.target.dataset.v; [...$('#speeds').children].forEach(b => b.classList.toggle('on', b === e.target)); };
on('#sound', () => { sound = !sound; $('#sound').textContent = sound ? 'Sound on' : 'Sound off'; $('#sound').setAttribute('aria-pressed', sound); });

try {
  await document.fonts.load('600 40px Lexend');
  stage = new Stage($('#stage')); stage.onframe = follow; stage.sound = n => beep(...SOUNDS[n]);
  info = await ask('start'); office = copy(info.office);
  $('#loading').remove(); window.app = { stage, open, info };
  open(pages[location.hash.slice(1)] ? location.hash.slice(1) : 'home');
} catch (e) {
  if (e !== STOP) { $('#loading').textContent = 'This browser cannot show the 3D office. Please try Edge or Chrome.'; console.error(e); }
}
