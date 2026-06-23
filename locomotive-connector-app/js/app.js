/* =========================================================
   E494 · Gestione Connettori Elettroemulatore
   Vanilla JS, zero dipendenze, persistenza localStorage.
   ========================================================= */
'use strict';

/* ---- Dataset di esempio (incorporato, così funziona anche da file://) ---- */
const DEFAULT_CONNECTORS = [
  ["Tetto - Pantografo 1","WT-PANTO1"],["Tetto - Pantografo 2","WT-PANTO2"],
  ["Tetto - Sezionatore AT","X-SEZ-AT"],["Tetto - Scaricatori","X-SCAR"],
  ["Cabina 1 - Banco di guida","X101"],["Cabina 1 - Cruscotto","X102"],
  ["Cabina 1 - Sedile macchinista","X103"],["Cabina 1 - Climatizzatore","W-HVAC1"],
  ["Cabina 2 - Banco di guida","X201"],["Cabina 2 - Cruscotto","X202"],
  ["Cabina 2 - Climatizzatore","W-HVAC2"],
  ["Vano AT - Trasformatore principale","W-TRAFO"],
  ["Vano AT - Convertitore trazione 1","INV-TRZ1"],["Vano AT - Convertitore trazione 2","INV-TRZ2"],
  ["Vano AT - Convertitore ausiliari","INV-AUX"],
  ["Vano apparecchiature - Armadio TCMS","X-TCMS"],["Vano apparecchiature - Armadio BT","X-BT"],
  ["Carrello 1 - Motore 1","M-MOT11"],["Carrello 1 - Motore 2","M-MOT12"],
  ["Carrello 1 - Sabbiere","W-SAB1"],["Carrello 1 - Sensori velocità","X-SPD1"],
  ["Carrello 2 - Motore 1","M-MOT21"],["Carrello 2 - Motore 2","M-MOT22"],
  ["Carrello 2 - Sabbiere","W-SAB2"],["Carrello 2 - Sensori velocità","X-SPD2"],
  ["Sottocassa - Compressore principale","W-CMP"],["Sottocassa - Batterie","W-BATT"],
  ["Sottocassa - Presa UIC","X-UIC"]
].map(([Location,d]) => ({ "Location":Location, "Device-From":d }));

/* ---- Costanti ---- */
const STORE_KEY = 'e494-connettori-v1';
const STATUSES = [
  { id:'todo',  label:'Da costruire', cls:'todo'  },
  { id:'wip',   label:'In costruzione', cls:'wip'  },
  { id:'built', label:'Costruito',    cls:'built' },
  { id:'done',  label:'Completato',   cls:'done'  },
];
const STATUS_MAP = Object.fromEntries(STATUSES.map(s => [s.id, s]));

// Ancore per la disposizione automatica (coordinate normalizzate 0..1 sull'immagine)
const ZONE_ANCHORS = [
  { key:'cabina 1',           x:0.085, y:0.50 },
  { key:'cabina 2',           x:0.915, y:0.50 },
  { key:'tetto',              x:0.50,  y:0.22 },
  { key:'vano at',            x:0.42,  y:0.50 },
  { key:'vano apparecchiature',x:0.58, y:0.50 },
  { key:'carrello 1',         x:0.27,  y:0.80 },
  { key:'carrello 2',         x:0.73,  y:0.80 },
  { key:'sottocassa',         x:0.50,  y:0.86 },
];
const ZONE_PALETTE = ['#ff8c3b','#39c4d6','#9b8cff','#37c871','#e8b53a','#ef5b5b','#46c2a8','#e77fb3'];

/* =========================================================
   STATO
   ========================================================= */
let state = load();

function blankConnector(location, deviceFrom, i){
  return {
    id: 'c' + Date.now().toString(36) + i,
    location, deviceFrom,
    zone: deriveZone(location),
    status: 'todo',
    pos: null,            // {x,y} normalizzato 0..1, oppure null = da posizionare
    iso: null,            // MΩ
    rig: null,            // kV
    testDate: null,
    notes: ''
  };
}
function deriveZone(loc){
  const z = String(loc || '').split(' - ')[0].trim();
  return z || 'Altro';
}
function fromRawList(list){
  return list.map((r, i) => blankConnector(
    r.Location ?? r.location ?? '—',
    r['Device-From'] ?? r.deviceFrom ?? r.device ?? '—',
    i
  ));
}
function defaultState(){
  return {
    connectors: fromRawList(DEFAULT_CONNECTORS),
    imageData: null,
    thrIso: 100,
    thrRig: 2.5,
    theme: 'dark',
    colorBy: 'status'
  };
}
function load(){
  try{
    const raw = localStorage.getItem(STORE_KEY);
    if(!raw) return defaultState();
    const s = JSON.parse(raw);
    return Object.assign(defaultState(), s);
  }catch(e){ return defaultState(); }
}
let saveTimer;
function save(){
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try{ localStorage.setItem(STORE_KEY, JSON.stringify(state)); }catch(e){}
  }, 120);
}

/* =========================================================
   HELPER
   ========================================================= */
const $  = (s, r=document) => r.querySelector(s);
const $$ = (s, r=document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

function zoneColor(zone){
  const idx = [...new Set(state.connectors.map(c=>c.zone))].indexOf(zone);
  return ZONE_PALETTE[(idx<0?0:idx) % ZONE_PALETTE.length];
}
function outcome(c){
  const iso = c.iso, rig = c.rig;
  if(iso == null && rig == null) return 'todo';
  if(iso == null || rig == null) return 'todo';
  return (iso >= state.thrIso && rig >= state.thrRig) ? 'pass' : 'fail';
}
function isTested(c){ return c.iso != null && c.rig != null; }
function isBuilt(c){ return c.status === 'built' || c.status === 'done'; }

function toast(msg, kind=''){
  const t = $('#toast');
  t.textContent = msg; t.className = 'toast ' + kind; t.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { t.hidden = true; }, 2600);
}

/* =========================================================
   RENDER — dispatcher
   ========================================================= */
let activeView = 'dashboard';
function renderAll(){
  renderDashboard();
  renderLayout();
  renderBoard();
  renderTests();
  save();
}

/* ---------- DASHBOARD ---------- */
function renderDashboard(){
  const cs = state.connectors, n = cs.length || 1;
  const built  = cs.filter(isBuilt).length;
  const placed = cs.filter(c => c.pos).length;
  const tested = cs.filter(isTested).length;

  setKpi('total', cs.length);
  setKpi('built', built, built/n);
  setKpi('placed', placed, placed/n);
  setKpi('tested', tested, tested/n);

  // avanzamento costruzione per zona
  const zones = [...new Set(cs.map(c => c.zone))];
  $('#zoneProgress').innerHTML = zones.map(z => {
    const items = cs.filter(c => c.zone === z);
    const pct = Math.round(100 * items.filter(isBuilt).length / items.length);
    return `<div class="zrow">
      <div class="zrow__name" title="${esc(z)}">${esc(z)}</div>
      <div class="zrow__track"><i style="width:${pct}%"></i></div>
      <div class="zrow__pct">${pct}%</div>
    </div>`;
  }).join('') || '<p class="muted">Nessun dato.</p>';

  // donut esiti
  const pass = cs.filter(c => outcome(c)==='pass').length;
  const fail = cs.filter(c => outcome(c)==='fail').length;
  const todo = cs.length - pass - fail;
  renderDonut([
    { v:pass, c:'var(--ok)',  label:'Superati' },
    { v:fail, c:'var(--bad)', label:'Non superati' },
    { v:todo, c:'var(--txt-3)',label:'Da collaudare' },
  ]);

  // to-do list: priorità a non costruiti, poi non collaudati
  const todoItems = cs.filter(c => !isBuilt(c))
    .concat(cs.filter(c => isBuilt(c) && !isTested(c)))
    .slice(0, 6);
  $('#todoList').innerHTML = todoItems.length ? todoItems.map(c => `
    <div class="todo-item" data-id="${c.id}">
      <span class="sig">${esc(c.deviceFrom)}</span>
      <span class="loc">${esc(c.location)}</span>
      ${statusChip(c.status)}
    </div>`).join('') : '<p class="muted">Tutto fatto. 🎉</p>';
}
function setKpi(name, val, ratio){
  const el = $(`.kpi[data-kpi="${name}"]`);
  if(!el) return;
  el.querySelector('.kpi__val').textContent = val;
  const bar = el.querySelector('.kpi__bar i');
  if(bar) bar.style.width = Math.round((ratio||0)*100) + '%';
}
function statusChip(s){
  const m = STATUS_MAP[s] || STATUS_MAP.todo;
  return `<span class="chip chip--${m.cls}"><span class="dot"></span>${m.label}</span>`;
}
function renderDonut(segs){
  const total = segs.reduce((a,s)=>a+s.v,0) || 1;
  const r = 60, C = 2*Math.PI*r, cx=80, cy=80;
  let off = 0;
  const svg = segs.filter(s=>s.v>0).map(s => {
    const len = C * s.v/total;
    const dash = `${len} ${C-len}`;
    const el = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${s.c}"
      stroke-width="18" stroke-dasharray="${dash}" stroke-dashoffset="${-off}"
      transform="rotate(-90 ${cx} ${cy})" stroke-linecap="butt"/>`;
    off += len; return el;
  }).join('');
  const built = state.connectors.length;
  $('#testDonut').innerHTML = svg +
    `<text x="80" y="76" text-anchor="middle" font-family="ui-monospace,monospace" font-size="26" font-weight="700" fill="var(--txt)">${total===1&&built===0?0:Math.round(100*segs[0].v/total)}%</text>
     <text x="80" y="96" text-anchor="middle" font-size="11" fill="var(--txt-3)">superati</text>`;
  $('#testLegend').innerHTML = segs.map(s =>
    `<li><span class="dot" style="background:${s.c}"></span>${s.label} · <b>${s.v}</b></li>`).join('');
}

/* ---------- LAYOUT / DISPOSIZIONE ---------- */
function pinColor(c){
  switch(state.colorBy){
    case 'zone': return zoneColor(c.zone);
    case 'test': return { pass:'var(--ok)', fail:'var(--bad)', todo:'var(--txt-3)' }[outcome(c)];
    default: return { todo:'var(--txt-3)', wip:'var(--warn)', built:'var(--accent-2)', done:'var(--ok)' }[c.status];
  }
}
function renderLayout(){
  const cs = state.connectors;
  const placed = cs.filter(c => c.pos);
  $('#locoImg').src = state.imageData || 'assets/loco-schematic.svg';
  $('#pins').classList.toggle('no-labels', !$('#showLabels').checked);

  // pin posizionati
  $('#pins').innerHTML = placed.map(c => `
    <div class="pin" data-id="${c.id}" style="left:${c.pos.x*100}%;top:${c.pos.y*100}%">
      <span class="pin__dot" style="background:${pinColor(c)}"></span>
      <span class="pin__tag">${esc(c.deviceFrom)}</span>
    </div>`).join('');

  // tray non posizionati
  const tray = cs.filter(c => !c.pos);
  $('#trayCount').textContent = tray.length;
  $('#placedHint').textContent = `${placed.length} / ${cs.length} posizionati`;
  $('#tray').innerHTML = tray.length ? tray.map(c => `
    <div class="tray-item" data-id="${c.id}" title="Clicca per posizionare nella zona">
      <span class="pin__dot" style="width:13px;height:13px;background:${pinColor(c)}"></span>
      <div><div class="sig">${esc(c.deviceFrom)}</div><div class="loc">${esc(c.location)}</div></div>
    </div>`).join('') : '<p class="tray-empty">Tutti i connettori sono posizionati ✓</p>';

  bindPins();
}
function autoArrange(){
  const groups = {};
  state.connectors.forEach(c => (groups[c.zone] ??= []).push(c));
  Object.entries(groups).forEach(([zone, items]) => {
    const anchor = ZONE_ANCHORS.find(a => zone.toLowerCase().startsWith(a.key))
                || { x:0.5, y:0.5 };
    const cols = Math.ceil(Math.sqrt(items.length));
    items.forEach((c, i) => {
      const col = i % cols, row = Math.floor(i / cols);
      c.pos = {
        x: clamp(anchor.x + (col - (cols-1)/2) * 0.045, 0.03, 0.97),
        y: clamp(anchor.y + (row - 0.5) * 0.07, 0.05, 0.95)
      };
    });
  });
  renderLayout(); renderDashboard(); save();
  toast('Disposizione automatica applicata');
}
const clamp = (v,a,b) => Math.min(b, Math.max(a, v));

function bindPins(){
  $$('#pins .pin').forEach(pin => {
    pin.addEventListener('pointerdown', startPinDrag);
  });
  $$('#tray .tray-item').forEach(it => {
    it.addEventListener('click', () => {
      const c = byId(it.dataset.id);
      const a = ZONE_ANCHORS.find(z => c.zone.toLowerCase().startsWith(z.key)) || {x:0.5,y:0.5};
      c.pos = { x: clamp(a.x + (Math.random()-0.5)*0.06, 0.03, 0.97),
                y: clamp(a.y + (Math.random()-0.5)*0.06, 0.05, 0.95) };
      renderLayout(); renderDashboard(); save();
    });
  });
}
let dragPin = null;
function startPinDrag(e){
  e.preventDefault();
  const pin = e.currentTarget;
  const c = byId(pin.dataset.id);
  const stage = $('#stage');
  pin.classList.add('is-active');
  pin.setPointerCapture(e.pointerId);
  let moved = false;
  const move = ev => {
    const r = stage.getBoundingClientRect();
    c.pos = { x: clamp((ev.clientX - r.left)/r.width, 0, 1),
              y: clamp((ev.clientY - r.top)/r.height, 0, 1) };
    pin.style.left = c.pos.x*100 + '%';
    pin.style.top  = c.pos.y*100 + '%';
    moved = true;
  };
  const up = ev => {
    pin.releasePointerCapture(e.pointerId);
    pin.removeEventListener('pointermove', move);
    pin.removeEventListener('pointerup', up);
    pin.classList.remove('is-active');
    if(moved){ save(); renderDashboard(); }
    else openDrawer(c.id);   // click semplice -> dettaglio
  };
  pin.addEventListener('pointermove', move);
  pin.addEventListener('pointerup', up);
}

/* ---------- BOARD / COSTRUZIONE ---------- */
function renderBoard(){
  const board = $('#board');
  board.innerHTML = STATUSES.map(s => {
    const items = state.connectors.filter(c => c.status === s.id);
    return `<div class="col" data-status="${s.id}">
      <div class="col__head"><h3>${s.label}</h3><span class="col__count">${items.length}</span></div>
      <div class="col__body">${items.map(cardHTML).join('')}</div>
    </div>`;
  }).join('');
  bindBoard();
}
function cardHTML(c){
  const o = outcome(c);
  const iso = c.iso==null ? '—' : c.iso;
  const rig = c.rig==null ? '—' : c.rig;
  const isoCls = c.iso==null ? 'na' : (c.iso>=state.thrIso?'ok':'bad');
  const rigCls = c.rig==null ? 'na' : (c.rig>=state.thrRig?'ok':'bad');
  return `<div class="card" draggable="true" data-id="${c.id}" style="border-left-color:${zoneColor(c.zone)}">
    <div class="card__sig">${esc(c.deviceFrom)}</div>
    <div class="card__loc">${esc(c.location)}</div>
    <div class="card__meta">
      <span class="tt tt--${isoCls}">ISO ${iso}</span>
      <span class="tt tt--${rigCls}">RIG ${rig}</span>
      ${c.pos?'<span class="tt tt--ok">●pos</span>':'<span class="tt tt--na">○pos</span>'}
    </div>
  </div>`;
}
function bindBoard(){
  $$('#board .card').forEach(card => {
    card.addEventListener('dragstart', e => {
      e.dataTransfer.setData('text/plain', card.dataset.id);
      card.classList.add('dragging');
    });
    card.addEventListener('dragend', () => card.classList.remove('dragging'));
    card.addEventListener('click', () => openDrawer(card.dataset.id));
  });
  $$('#board .col').forEach(col => {
    col.addEventListener('dragover', e => { e.preventDefault(); col.classList.add('drag-over'); });
    col.addEventListener('dragleave', () => col.classList.remove('drag-over'));
    col.addEventListener('drop', e => {
      e.preventDefault(); col.classList.remove('drag-over');
      const id = e.dataTransfer.getData('text/plain');
      const c = byId(id);
      if(c){ c.status = col.dataset.status; renderAll(); }
    });
  });
}

/* ---------- TESTS / COLLAUDI ---------- */
let testFilter = 'all';
function renderTests(){
  const rows = state.connectors.filter(c => {
    const o = outcome(c);
    if(testFilter==='todo') return o==='todo';
    if(testFilter==='pass') return o==='pass';
    if(testFilter==='fail') return o==='fail';
    return true;
  });
  $('#testTableBody').innerHTML = rows.map(c => {
    const o = outcome(c);
    const oLbl = { pass:'Superato', fail:'Non superato', todo:'Da collaudare' }[o];
    return `<tr data-id="${c.id}">
      <td class="sig">${esc(c.deviceFrom)}</td>
      <td>${esc(c.location)}</td>
      <td><span style="color:${zoneColor(c.zone)}">●</span> ${esc(c.zone)}</td>
      <td><input class="cell" type="number" step="1" data-f="iso" value="${c.iso??''}" placeholder="—"></td>
      <td><input class="cell" type="number" step="0.1" data-f="rig" value="${c.rig??''}" placeholder="—"></td>
      <td><span class="outcome outcome--${o}"><span class="dot"></span>${oLbl}</span></td>
      <td class="muted">${c.testDate?esc(c.testDate):'—'}</td>
      <td><input class="note" data-f="notes" value="${esc(c.notes||'')}" placeholder="note…"></td>
    </tr>`;
  }).join('') || '<tr><td colspan="8" class="muted" style="padding:24px;text-align:center">Nessun connettore con questo filtro.</td></tr>';

  $$('#testTableBody input').forEach(inp => {
    inp.addEventListener('change', () => {
      const c = byId(inp.closest('tr').dataset.id);
      const f = inp.dataset.f;
      if(f==='iso' || f==='rig'){
        c[f] = inp.value === '' ? null : parseFloat(inp.value);
        if(isTested(c) && !c.testDate) c.testDate = new Date().toISOString().slice(0,10);
        if(!isTested(c)) c.testDate = null;
      } else { c[f] = inp.value; }
      renderTests(); renderDashboard(); renderBoard(); save();
    });
  });
}

/* =========================================================
   DRAWER (dettaglio connettore)
   ========================================================= */
function openDrawer(id){
  const c = byId(id); if(!c) return;
  $('#dSig').textContent = c.deviceFrom;
  $('#dLoc').textContent = c.location;
  $('#drawerBody').innerHTML = `
    <div class="field">
      <label>Stato di costruzione</label>
      <div class="statusbtns" id="dStatus">
        ${STATUSES.map(s => `<button data-s="${s.id}" class="${c.status===s.id?'is-active':''}">${s.label}</button>`).join('')}
      </div>
    </div>
    <div class="field">
      <label>Zona</label>
      <input id="dZone" value="${esc(c.zone)}" style="background:var(--bg-2);border:1px solid var(--line);border-radius:8px;color:var(--txt);padding:8px 10px;font-size:13px">
    </div>
    <div class="testbox">
      <h4>Battitura isolamento <span class="muted">soglia ≥ ${state.thrIso} MΩ</span></h4>
      <div class="row">
        <input id="dIso" type="number" step="1" value="${c.iso??''}" placeholder="valore misurato">
        <span class="unit">MΩ</span>
      </div>
    </div>
    <div class="testbox">
      <h4>Rigidità dielettrica <span class="muted">soglia ≥ ${state.thrRig} kV</span></h4>
      <div class="row">
        <input id="dRig" type="number" step="0.1" value="${c.rig??''}" placeholder="valore misurato">
        <span class="unit">kV</span>
      </div>
    </div>
    <div class="field">
      <label>Esito complessivo</label>
      <div id="dOutcome"></div>
    </div>
    <div class="field">
      <label>Note operative</label>
      <textarea id="dNotes" placeholder="Es. percorso cavo, fissaggio, attrezzatura…">${esc(c.notes||'')}</textarea>
    </div>
    ${c.pos?'':'<button class="btn btn--ghost" id="dPlace">Posiziona sul mezzo</button>'}
  `;
  renderDrawerOutcome(c);

  $$('#dStatus button').forEach(b => b.addEventListener('click', () => {
    c.status = b.dataset.s; openDrawer(id); renderAll();
  }));
  $('#dZone').addEventListener('change', e => { c.zone = e.target.value.trim()||'Altro'; renderAll(); });
  const onTest = () => {
    c.iso = $('#dIso').value===''?null:parseFloat($('#dIso').value);
    c.rig = $('#dRig').value===''?null:parseFloat($('#dRig').value);
    if(isTested(c) && !c.testDate) c.testDate = new Date().toISOString().slice(0,10);
    if(!isTested(c)) c.testDate = null;
    renderDrawerOutcome(c); renderAll();
  };
  $('#dIso').addEventListener('change', onTest);
  $('#dRig').addEventListener('change', onTest);
  $('#dNotes').addEventListener('change', e => { c.notes = e.target.value; save(); });
  if($('#dPlace')) $('#dPlace').addEventListener('click', () => {
    const a = ZONE_ANCHORS.find(z => c.zone.toLowerCase().startsWith(z.key)) || {x:0.5,y:0.5};
    c.pos = {x:a.x,y:a.y}; closeDrawer(); switchView('layout'); renderAll();
  });

  $('#drawer').hidden = false; $('#drawerScrim').hidden = false;
  $('#drawer').setAttribute('aria-hidden','false');
}
function renderDrawerOutcome(c){
  const o = outcome(c);
  const lbl = { pass:'Superato', fail:'Non superato', todo:'In attesa di collaudo' }[o];
  $('#dOutcome').innerHTML = `<span class="outcome outcome--${o}"><span class="dot"></span>${lbl}</span>` +
    (c.testDate?` <span class="muted">· ${c.testDate}</span>`:'');
}
function closeDrawer(){
  $('#drawer').hidden = true; $('#drawerScrim').hidden = true;
  $('#drawer').setAttribute('aria-hidden','true');
}

/* =========================================================
   NAVIGAZIONE / RICERCA / TEMA
   ========================================================= */
function switchView(v){
  activeView = v;
  $$('.tab').forEach(t => t.classList.toggle('is-active', t.dataset.view===v));
  $$('.view').forEach(s => s.classList.toggle('is-active', s.dataset.view===v));
}
function applySearch(q){
  q = q.trim().toLowerCase();
  // evidenzia/filtra nelle viste: qui filtriamo tray, board, tabella via opacità
  $$('.card, .tray-item, #testTableBody tr, .todo-item').forEach(el => {
    const id = el.dataset.id; if(!id){ return; }
    const c = byId(id); if(!c) return;
    const hit = !q || (c.deviceFrom+' '+c.location+' '+c.zone).toLowerCase().includes(q);
    el.style.display = hit ? '' : 'none';
  });
}
const byId = id => state.connectors.find(c => c.id === id);

/* =========================================================
   IMPORT / EXPORT
   ========================================================= */
function pickFile(accept, cb){
  const inp = $('#fileInput');
  inp.value=''; inp.accept = accept;
  inp.onchange = () => { if(inp.files[0]) cb(inp.files[0]); };
  inp.click();
}
function importJSON(){
  pickFile('.json,application/json', file => {
    const r = new FileReader();
    r.onload = () => {
      try{
        const data = JSON.parse(r.result);
        if(!Array.isArray(data)) throw 0;
        state.connectors = fromRawList(data);
        renderAll(); toast(`Importati ${data.length} connettori`, 'ok');
      }catch(e){ toast('JSON non valido: atteso un array di {Location, Device-From}', 'bad'); }
    };
    r.readAsText(file);
  });
}
function importImage(){
  pickFile('image/*', file => {
    const r = new FileReader();
    r.onload = () => { state.imageData = r.result; renderLayout(); save(); toast('Immagine locomotiva aggiornata','ok'); };
    r.readAsDataURL(file);
  });
}
function exportProject(){
  download('progetto-e494.json', JSON.stringify(state, null, 2));
  toast('Progetto esportato','ok');
}
function importProject(){
  pickFile('.json', file => {
    const r = new FileReader();
    r.onload = () => {
      try{
        state = Object.assign(defaultState(), JSON.parse(r.result));
        syncControls(); renderAll(); toast('Progetto importato','ok');
      }catch(e){ toast('File progetto non valido','bad'); }
    };
    r.readAsText(file);
  });
}
function exportCSV(){
  const head = ['Sigla','Posizione','Zona','Stato','Isolamento_MOhm','Rigidita_kV','Esito','Data','Note'];
  const lines = [head.join(',')].concat(state.connectors.map(c => [
    c.deviceFrom, c.location, c.zone, (STATUS_MAP[c.status]||{}).label||'',
    c.iso??'', c.rig??'', {pass:'Superato',fail:'Non superato',todo:'Da collaudare'}[outcome(c)],
    c.testDate??'', (c.notes||'').replace(/[\r\n]+/g,' ')
  ].map(csvCell).join(',')));
  download('collaudi-e494.csv', '﻿' + lines.join('\r\n'));
  toast('CSV collaudi esportato','ok');
}
const csvCell = v => { v = String(v); return /[",\n]/.test(v) ? '"'+v.replace(/"/g,'""')+'"' : v; };
function download(name, text){
  const blob = new Blob([text], {type:'text/plain;charset=utf-8'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function resetData(){
  if(!confirm('Ripristinare i dati di esempio? Le modifiche locali andranno perse.')) return;
  state = defaultState(); syncControls(); renderAll(); toast('Dati di esempio ripristinati');
}

/* =========================================================
   SYNC CONTROLLI <-> STATO
   ========================================================= */
function syncControls(){
  document.body.dataset.theme = state.theme;
  $('#thrIso').value = state.thrIso;
  $('#thrRig').value = state.thrRig;
  $$('#layoutColorBy .seg__btn').forEach(b => b.classList.toggle('is-active', b.dataset.colorby===state.colorBy));
}

/* =========================================================
   EVENTI
   ========================================================= */
function bindGlobal(){
  // tabs
  $('#tabs').addEventListener('click', e => {
    const t = e.target.closest('.tab'); if(t) switchView(t.dataset.view);
  });
  // search
  $('#globalSearch').addEventListener('input', e => applySearch(e.target.value));
  // theme
  $('#themeToggle').addEventListener('click', () => {
    state.theme = state.theme==='dark' ? 'light' : 'dark';
    document.body.dataset.theme = state.theme; save();
  });
  // data menu
  $('#dataMenuBtn').addEventListener('click', e => {
    e.stopPropagation(); $('#dataMenu').hidden = !$('#dataMenu').hidden;
  });
  document.addEventListener('click', () => { $('#dataMenu').hidden = true; });
  $('#dataMenu').addEventListener('click', e => {
    const b = e.target.closest('button'); if(!b) return;
    ({ 'import-json':importJSON, 'import-image':importImage, 'export-project':exportProject,
       'import-project':importProject, 'export-csv':exportCSV, 'reset':resetData }[b.dataset.action] || (()=>{}))();
  });
  // layout controls
  $('#layoutColorBy').addEventListener('click', e => {
    const b = e.target.closest('.seg__btn'); if(!b) return;
    state.colorBy = b.dataset.colorby; syncControls(); renderLayout(); save();
  });
  $('#showLabels').addEventListener('change', renderLayout);
  $('#autoArrange').addEventListener('click', autoArrange);
  // tests controls
  $('#testFilter').addEventListener('click', e => {
    const b = e.target.closest('.seg__btn'); if(!b) return;
    $$('#testFilter .seg__btn').forEach(x => x.classList.remove('is-active'));
    b.classList.add('is-active'); testFilter = b.dataset.filter; renderTests();
  });
  $('#thrIso').addEventListener('change', e => { state.thrIso = parseFloat(e.target.value)||0; renderAll(); });
  $('#thrRig').addEventListener('change', e => { state.thrRig = parseFloat(e.target.value)||0; renderAll(); });
  // dashboard todo click
  $('#todoList').addEventListener('click', e => {
    const it = e.target.closest('.todo-item'); if(it) openDrawer(it.dataset.id);
  });
  // drawer
  $('#drawerClose').addEventListener('click', closeDrawer);
  $('#drawerScrim').addEventListener('click', closeDrawer);
  document.addEventListener('keydown', e => { if(e.key==='Escape') closeDrawer(); });
}

/* =========================================================
   INIT
   ========================================================= */
function init(){
  syncControls();
  bindGlobal();
  renderAll();
}
init();
