// Pieces shared by the screens: header, page title, section switcher, the day's rounds, starting and checking off a block.

import { powerRoutine } from '../../data/routines.ts';
import { focusCombos, usesLegs } from '../../data/combos.ts';
import { ALL_BLOCKS, BURST_SEC, resolveBlock, WARMUP_SEC, type Block, type Picks, type RestKey, POWER_STEPS } from '../../data/plan.ts';
import { activeStreak, cycleAt, deloadOn, growMinutes, weekSince, fullSessions } from '../../logic/progress.ts';
import { loopIndex } from '../../logic/loop.ts';
import { currentKg, stillHeavy } from '../../logic/bodyweight.ts';
import { activePlan as planFor } from '../../logic/nextblock.ts';
import { makeEntry, type Kind, type Settings } from '../../logic/store.ts';
import { zone2, zoneHard, zoneThr } from '../../logic/runlog.ts';
import { kickPower, kickWeek, kneeNotes, kneeSore, type KneeNote } from '../../logic/knee.ts';
import { parseSteps } from '../../logic/pedometer.ts';
import { dayKey, esc, inWeek, num, pad2, RO_DAYS, weekStart, weekdayIdx } from '../../logic/util.ts';
import { addEntry, ask, closeSheet, ctx, fresh, openSheet, save, toast, type Tab } from '../ctx.ts';
import { ic } from '../icons.ts';
import { openAmrap } from '../players/amrap.ts';
import { openBreath } from '../players/breath.ts';
import { openRoutine } from '../players/routine.ts';
import { openRounds } from '../players/rounds.ts';
import { openRow } from '../players/row.ts';
import { openRun } from '../players/run.ts';
import { openShower } from '../players/shower.ts';
import { openWimHof } from '../players/wimhof.ts';
import { openWorkout } from '../players/workout.ts';

const BASE = import.meta.env.BASE_URL;

const TAB_NAME: Record<string, string> = { today: 'Azi', plan: 'Plan', fight: 'Lupte', mind: 'Minte', progress: 'Progres' };

/** The header. On the tab screens: the wolf and the streak. `true`: a way back for screens opened over a tab;
 *  a tab name: a way back to that tab, for the screens that belong to it (Lab, Discipline, Provocări). */
export function top(back: boolean | Tab = false): string {
  const streak = back ? 0 : activeStreak(ctx.S.log, dayKey());
  const left =
    typeof back === 'string'
      ? `<button class="back" data-a="tab" data-k="${back}" aria-label="Înapoi la ${esc(TAB_NAME[back] ?? back)}">${ic('back')}<span>${esc(TAB_NAME[back] ?? 'Înapoi')}</span></button>`
      : back
        ? `<button class="back" data-a="back" aria-label="Înapoi">${ic('back')}<span>Înapoi</span></button>`
        : `<div class="brand"><img class="brand-mark" src="${BASE}ui/mark.svg" alt="" width="30" height="30"><span>Zen<b>ith</b></span></div>`;
  const run = streak > 1 ? `<button class="streak${streak >= 7 ? ' hot' : ''}" data-a="tab" data-k="progress" aria-label="${streak} zile active la rând">${ic('claw')}<b class="num">${streak}</b><span>zile</span></button>` : '';
  return `<header class="top">${left}<div class="top-r">${run}<button class="icon-btn" data-a="settings" aria-label="Setări">${ic('gear')}</button></div></header>`;
}

/** The newest knee note, when it rules out kicks in today's fighting rounds (logic/knee.ts). */
export function soreKnee(): KneeNote | null {
  return kneeSore(kneeNotes(ctx.S.log, ctx.S.knee), dayKey());
}

/**
 * The living skies (2026-11-22, public/splash/sky.js): no characters any more, only the night and one scene that
 * carries the day or the tab. The user: "vreau să elimini animațiile cu personaje".
 */
export type Scene = 'summit' | 'orbit' | 'trail' | 'pulse' | 'constellation';
/** The scene of each day of the week (Mon..Sun): strength orbits, the threshold beats, the climb, the long road, the calm. */
export const DAY_SCENE: Scene[] = ['orbit', 'pulse', 'orbit', 'summit', 'summit', 'trail', 'constellation'];
/** The canvas a scene is drawn on; fx/fy is its focus, base its horizon (fractions of the canvas). */
export function skyCanvas(scene: Scene, seed: number, opts: { fx?: number; fy?: number; base?: number; still?: boolean } = {}): string {
  const a = [`data-scene="${scene}"`, `data-seed="${seed}"`];
  if (opts.fx != null) a.push(`data-fx="${opts.fx}"`);
  if (opts.fy != null) a.push(`data-fy="${opts.fy}"`);
  if (opts.base != null) a.push(`data-base="${opts.base}"`);
  if (opts.still) a.push('data-still="1"');
  return `<canvas class="hero-cv" ${a.join(' ')}></canvas>`;
}

/** A living picture under a tab's title (the boxing tab). */
export function heroBand(scene: Scene): string {
  return `<div class="hero-stage band" aria-hidden="true">${skyCanvas(scene, 3, { fy: 0.45, base: 0.86 })}</div>`;
}

/**
 * A tab's masthead (2026-11-21, ZENITH layout): the living picture runs full-bleed under the header, the title, its
 * star line and its one line of text sit over the picture's foot. Replaces pageHead + heroBand on the five tabs.
 */
export function masthead(title: string, sub: string, scene: Scene, kicker = 'Zenith'): string {
  return `<header class="mast">
    <div class="mast-stage" aria-hidden="true">${skyCanvas(scene, title.length, { fx: 0.7, fy: 0.36, base: 0.7 })}<i class="mast-hz"></i></div>
    ${pageHead(title, sub, kicker)}
  </header>`;
}

/** The big slanted title of a tab, with one line under it. The title rises out of its own box on entry. */
export function pageHead(title: string, sub = '', kicker = '', size: '' | 'sm' = ''): string {
  return `<div class="ph${size ? ` ph-${size}` : ''}">${kicker ? `<p class="ph-k">${kicker}</p>` : ''}<h1 class="ph-t"><span>${esc(title)}</span></h1><i class="ph-blade" aria-hidden="true"></i>${sub ? `<p class="ph-s">${sub}</p>` : ''}</div>`;
}

/** The section switcher under a tab's title. The red blade under the current section slides (see main.ts). */
export function segBar(label: string, segs: Array<[string, string]>, cur: string): string {
  return `<nav class="seg" aria-label="${esc(label)}"><div class="seg-in">${segs
    .map(([k, l]) => `<button class="seg-b" data-a="seg" data-k="${k}"${k === cur ? ' aria-current="true"' : ''}>${esc(l)}</button>`)
    .join('')}<i class="seg-ink" aria-hidden="true"></i></div></nav>`;
}

/** The section of a tab now shown: the saved one if it still exists, else the first. */
export function segOf(tab: string, keys: string[]): string {
  const k = ctx.seg[tab];
  return k && keys.includes(k) ? k : keys[0];
}

/** A progress ring: `f` from 0 to 1; `key` lets the ring move from its last value when the screen redraws. */
export function gauge(f: number, inner: string, key = '', cls = ''): string {
  return `<div class="gauge ${cls}"${key ? ` data-ring="${key}"` : ''} style="--f:${Math.max(0, Math.min(1, f)).toFixed(3)}"><svg viewBox="0 0 64 64" aria-hidden="true"><circle class="g-t" cx="32" cy="32" r="28"/><circle class="g-v" cx="32" cy="32" r="28"/></svg><div class="g-in">${inner}</div></div>`;
}

export function restFor(k: RestKey | undefined): number {
  if (k === 'r3') return ctx.S.set.rest3;
  if (k === 'r1') return ctx.S.set.rest1;
  return 0;
}

/** Rest between rounds of a block: its own fixed rest, or the one from the settings. */
export function blockRest(b: Block): number {
  return b.restSec ?? restFor(b.rest);
}

let picksKey = '';
let picksVal: (Settings & Picks) | null = null;

/** The user's picks plus what this week decides: the emphasis of the loop and the minutes of the blocks that grow.
 *  A screen asks for it once per block, so the answer is kept until the log, the settings or the day change. */
export function planPicks(today = dayKey()): Settings & Picks {
  const S = ctx.S;
  const lastTs = S.log.length ? S.log[S.log.length - 1].ts : 0;
  // a check can be undone without touching the log's length, so the checked entries are counted too
  let marked = 0;
  for (const e of S.log) if (e.block) marked++;
  const key = `${today}|${S.log.length}|${lastTs}|${marked}|${S.cycle.start}|${S.cycle.repeats.join(',')}|${S.deload.week}|${JSON.stringify(S.set)}|${S.cycle.plans?.length ?? 0}`;
  if (picksVal && key === picksKey) return picksVal;
  const grown: Record<string, number> = {};
  const light = deloadOn(S.deload, today);
  // from loop 2 the runs follow the loop's plan (logic/nextblock.ts): the long run keeps its ceiling and starts where
  // it got to, the easy runs are where the weekly volume grows
  const plan = planFor(S, loopIndex(S.cycle.start, today, S.cycle.repeats));
  const growOf = (b: { id: string; grow?: { base: number; step: number; cap: number } }) =>
    (plan && b.id === 'sat-long' ? plan.long : plan && (b.id === 'mon-run' || b.id === 'thu-run') ? plan.easy : b.grow)!;
  for (const b of ALL_BLOCKS) if (b.grow) { const g = growOf(b); grown[b.id] = light ? g.base : growMinutes(S.log, b.id, S.cycle.start, g); }
  picksKey = key;
  const c = cycleAt(S.cycle.start, today, S.cycle.repeats);
  // the Hybrid365 progressions move one step per full session; a lighter week holds them
  const thrStep = fullSessions(S.log, 'tue-thr'), engStep = S.log.filter((e) => e.block === 'wed-cond' && e.kind === 'row').length;
  const powStep = S.log.filter((e) => e.block === 'fri-emom' && !e.data.deload).length;
  // the machine period ends by itself: by the scale when a weight was set, otherwise by the date
  const kgNow = currentKg(S.weight, today)?.kg ?? null;
  const onMachine = S.set.aero !== 'run' && (S.set.aeroKg > 0
    ? stillHeavy(kgNow, S.set.aeroKg)
    : !S.set.aeroUntil || today <= S.set.aeroUntil);
  picksVal = { ...S.set, aero: onMachine ? S.set.aero : 'run', cycle: c?.id, cycleWeek: c?.week, grown, thrStep, engStep, powStep,
    ...(plan ? { thrOver: plan.thr, pacePct: plan.pacePct } : {}) };
  return picksVal;
}

/** A block as it runs this week. */
export function liveBlock(raw: Block): Block {
  return resolveBlock(raw, planPicks());
}

export function startBlock(raw: Block): void {
  const b = liveBlock(raw);
  switch (b.kind) {
    case 'rounds':
      return openRounds({ name: b.name, rounds: b.rounds ?? 1, work: b.work ?? 180, rest: blockRest(b), focus: b.focus, block: b.id, tip: b.tip, cues: b.cues, legSwap: b.legSwap, warmup: b.warmup, burstFrom: b.burstFrom, hiit: b.hiit, thr: b.thr, react: b.react });
    case 'cardio':
      return openRounds({ name: b.name, rounds: 1, work: (b.min ?? 20) * 60, rest: 0, block: b.id, tip: b.tip, cues: b.cues, cardio: true });
    case 'row':
      return openRow(b.id, b.rowCh, b.rowDose);
    case 'amrap':
      return openAmrap(b.id, b.min ?? 10, b.circuit ? { name: b.name, ...b.circuit } : undefined);
    case 'workout':
      return openWorkout(b.workout ?? 'upper', b.id);
    case 'routine':
      return openRoutine(b.routine ?? 'mobility', b.id, b.routine === 'emom-power' ? powerRoutine(POWER_STEPS[Math.min(POWER_STEPS.length - 1, planPicks().powStep ?? 0)]!) : undefined);
    case 'run':
      return openRun({ mode: 'run', block: b.id, target: (b.min ?? 20) * 60 });
    case 'walk':
      return openRun({ mode: 'walk', block: b.id });
    case 'shower':
      return openShower(b.id);
    case 'wimhof':
      return openWimHof(b.id);
    case 'breath':
      // 2026-11-29, the user: "la respirație profundă să adaugi Wim Hof". Both count for the block.
      return openSheet(`<h2>${esc(b.name)}</h2>
        <p class="dim">Alegi cum respiri azi. Oricare dintre ele bifează blocul.</p>
        <div class="btn-row" style="margin-top:16px;flex-direction:column;gap:10px">
          <button class="btn" data-a="br:478"><b>Respirație 4-7-8</b> · lentă, calmează</button>
          <button class="btn ghost" data-a="br:wh"><b>Wim Hof</b> · 3 runde: respirații adânci, apneea, revenire</button>
        </div>
        <p class="small" style="margin-top:12px">Wim Hof doar așezat sau întins, niciodată în apă, la volan sau în picioare.</p>`, {
        'br:478': () => { closeSheet(); openBreath(b.id); },
        'br:wh': () => { closeSheet(); openWimHof(b.id); },
      });
  }
}

const KIND_OF: Record<string, Kind> = { row: 'row', rounds: 'rounds', amrap: 'amrap', workout: 'workout', routine: 'routine', run: 'run', walk: 'walk', shower: 'shower', wimhof: 'wimhof', breath: 'breath', cardio: 'cardio' };

/** Entries of this block in the current week, newest first. */
export function blockEntries(b: Block, today = dayKey()): typeof ctx.S.log {
  const mon = weekStart(today);
  const since = weekSince(ctx.S.cycle, mon);
  return ctx.S.log.filter((e) => e.block === b.id && inWeek(e.date, mon) && e.ts >= since).reverse();
}

/** Tap on the block number: check off without the timer, or undo the check. */
export function toggleMark(raw: Block): void {
  const b = liveBlock(raw);
  const name = b.name;
  const done = blockEntries(b);
  if (done.length) {
    ask('Anulezi bifa?', `„${name}” nu mai apare ca făcut săptămâna asta. Înregistrarea rămâne în istoric.`, 'Anulează bifa', () => {
      done.forEach((e) => (e.block = undefined));
      save();
      ctx.render();
    });
    return;
  }
  ask('Bifezi fără timer?', `Marchezi „${name}” ca făcut azi, de exemplu dacă l-ai făcut la sală.`, 'Bifează', () => {
    addEntry(makeEntry({ kind: KIND_OF[b.kind], block: b.id, name, dur: (b.min ?? 0) * 60 || (b.rounds ?? 0) * (b.work ?? 0), data: { manual: true, workDone: (b.rounds ?? 0) * (b.work ?? 0) } }));
    toast('Bifat.');
    ctx.render();
  });
}

const ICON_BY_ID: Record<string, string> = {
  'mon-run': 'run', 'thu-run': 'run', 'sat-long': 'run', 'tue-wu': 'run', 'tue-cd': 'run', 'tue-thr': 'timer',
  'mon-core': 'bolt', 'fri-core': 'bolt',
  'mon-upper': 'lift', 'wed-upper': 'lift', 'thu-lower': 'lift', 'fri-upper': 'lift', 'fri-emom': 'bolt', 'wed-cond': 'pulse',
  'sun-walk': 'walk', 'sun-flow': 'stretch', 'sun-stretch': 'stretch', 'sun-foam': 'stretch', 'sun-breath': 'wind',
};

export function blockIcon(raw: Block): string {
  const b = liveBlock(raw);
  if (b.focus === 'ladder' || b.focus === 'plate') return 'ladder';
  if (b.thr) return 'timer';
  if (b.alt === 'cond') return 'pulse';
  if (b.kind === 'amrap') return 'bolt';
  if (b.kind === 'row' || b.hiit || (b.kind === 'cardio' && b.alt === 'aero')) return 'row';
  return ICON_BY_ID[b.id] ?? 'timer';
}

/** Rough minutes a block takes, for the day's total. */
export function blockMinutes(raw: Block): number {
  const b = liveBlock(raw);
  if (b.kind === 'rounds') {
    const r = b.rounds ?? 1;
    const work = Array.from({ length: r }, (_, i) => (b.burstFrom && i + 1 >= b.burstFrom ? BURST_SEC : b.work ?? 0)).reduce((s, x) => s + x, 0);
    return Math.round((work + (r - 1) * blockRest(b) + (b.warmup ? WARMUP_SEC : 0)) / 60);
  }
  if (b.kind === 'shower') return ctx.S.set.showerRounds * 2 + (ctx.S.set.showerEndCold ? 1 : 0);
  if (b.kind === 'walk') return 75;
  if (b.kind === 'wimhof' && !b.min) return 12;
  return b.min ?? 10;
}

/** Thursday's two-way slots: which activity, and for the row, which challenge. */
function altPicker(b: Block): string {
  const s = ctx.S.set;
  const opts: Array<[string, string, boolean]> =
    b.alt === 'cond'
      ? [['a', 'A · Engine Builder', !s.wedCond || s.wedCond === 'a'], ['b', 'B · Hybrid Circuit', s.wedCond === 'b'], ['c', 'Norwegian 4x4', s.wedCond === 'c'], ['d', 'Hill Repeats', s.wedCond === 'd'], ['e', '30/30s', s.wedCond === 'e']]
      : [['run', 'Alergare', s.aero !== 'row'], ['row', 'Vâslitor', s.aero === 'row']];
  const chips = (act: string, list: Array<[string, string, boolean]>, label: string) =>
    `<div class="chips rd-alt" role="group" aria-label="${esc(label)}">${list.map(([v, l, on]) => `<button class="chip" aria-pressed="${on}" data-a="${act}" data-b="${b.id}" data-v="${v}">${esc(l)}</button>`).join('')}</div>`;
  let html = chips('alt', opts, 'Alege activitatea');
  return html;
}

/** One round of the day's card: the number on the rail (tap to check off), what it is, and its start button. */
export function blockCard(raw: Block, n: number, today: string, next = false): string {
  const b = liveBlock(raw);
  const entries = blockEntries(b, today);
  const done = entries.length > 0;
  const name = b.name;
  let extra = b.alt ? altPicker(b) : '';
  if (b.kind === 'walk') {
    const st = ctx.S.steps[today] ?? 0;
    extra = `<div class="steps-in"><label class="sr" for="steps-in">Pași azi</label><input id="steps-in" type="number" inputmode="numeric" min="0" max="100000" data-a="steps" value="${st || ''}" placeholder="Pași azi"><span>din 10.000</span></div>${healthRow()}`;
  }
  if (b.kind === 'run' || b.kind === 'cardio') {
    const [lo, hi] = zone2(ctx.S.set.hrMax);
    extra += `<p class="rd-hr">${ic('pulse')}<span>Zona 2: <b>${lo}–${hi}</b> bpm</span></p>`;
  }
  if (b.hiit) {
    const [lo, hi] = b.thr ? zoneThr(ctx.S.set.hrMax) : zoneHard(ctx.S.set.hrMax);
    extra += `<p class="rd-hr">${ic('pulse')}<span>${b.thr ? 'Prag' : 'Intervale'}: <b>${lo}–${hi}</b> bpm</span></p>`;
  }
  if (b.kind === 'run') extra += `<button class="link" data-a="polar" data-b="${b.id}">Adaugă din Polar Flow</button>`;
  if (b.kind === 'rounds' && b.focus && b.burstFrom !== 1 && b.focus !== 'legs' && b.focus !== 'rope' && b.focus !== 'ladder' && b.focus !== 'plate') {
    const sore = soreKnee();
    const cs = focusCombos(b.focus, ctx.S.nut.h, !sore);
    extra += `<p class="rd-calls"><b>${sore ? 'Doar box, cât genunchiul cere pauză de la kick-uri:' : 'Combinații strigate:'}</b> ${esc(cs.slice(0, 4).map((c) => c.name).join(', '))}${cs.length > 4 ? ` și încă ${cs.length - 4}` : ''}</p>`;
    const kw = !sore && cs.some(usesLegs) ? kickWeek(ctx.S.log, dayKey()) : 0;
    if (kw && kickPower(kw) < 100) extra += `<p class="rd-calls"><b>Kick-uri la ${kickPower(kw)}% din putere:</b> săptămâna ${kw} din 4 de kickboxing.</p>`;
  }
  const when = done ? doneWhen(entries[0].date, today) : '';
  const just = done && fresh.block === b.id && Date.now() < fresh.until;
  if (just) fresh.block = '';
  const state = done ? 'done' : next ? 'next' : '';
  return `<li class="rd ${state}${just ? ' just' : ''}" style="--n:${n}">
    <button class="rd-node" data-a="mark" data-b="${b.id}" aria-label="${done ? `Anulează bifa: ${esc(name)}` : `Bifează fără timer: ${esc(name)}`}">${done ? ic('check') : `<b>${pad2(n)}</b>`}</button>
    <div class="rd-main">
      <p class="rd-meta">${ic(blockIcon(b))}<span>${esc(b.dose)}</span>${when ? `<em>${esc(when)}</em>` : ''}</p>
      <h3 class="rd-name">${esc(name)}</h3>
      <p class="rd-tip">${esc(b.tip)}</p>
      ${extra}
    </div>
    <button class="rd-go" data-a="start" data-b="${b.id}" aria-label="${done ? 'Din nou' : 'Start'}: ${esc(name)}">${ic('play')}</button>
    ${just ? '<i class="rd-slash" aria-hidden="true"><i></i><i></i><i></i></i>' : ''}
  </li>`;
}

function doneWhen(date: string, today: string): string {
  if (date === today) return 'Făcut azi';
  return `Făcut ${RO_DAYS[weekdayIdx(date)].toLowerCase()}`;
}

/** The day's steps from Apple Health: the phone's own count, the most precise there is. */
export function healthRow(): string {
  return `<p class="health-row"><button class="btn ghost sm" data-a="health">${ic('walk')}<span>Din Sănătate</span></button><button class="link" data-a="health-how">Cum se leagă?</button></p>`;
}

/** Reads the step count a Shortcut copied from Apple Health. Web apps can't read Health themselves. */
export function importHealthSteps(): void {
  const clip = navigator.clipboard;
  if (!clip?.readText) {
    toast('Telefonul nu dă voie la clipboard. Scrie numărul în câmp.');
    return;
  }
  clip.readText().then(
    (txt) => {
      const n = parseSteps(txt);
      if (n === null) {
        toast('În clipboard nu e un număr de pași. Rulează întâi scurtătura „Pași azi”.');
        return;
      }
      saveSteps(n);
      toast(`${num(n)} de pași din Sănătate.`);
      ctx.render();
    },
    () => toast('Ai refuzat lipirea. Apasă din nou și alege „Lipește”.'),
  );
}

/** How to set up the Shortcut once. */
export function healthHow(): void {
  openSheet(`<h2>Pașii din Sănătate</h2>
    <p class="small">iPhone-ul numără pașii toată ziua, cu cipul de mișcare, și îi pune în aplicația Sănătate. E cel mai precis număr pe care îl poți avea, mai precis decât orice aplicație web. O aplicație web nu poate citi Sănătate direct, așa că o scurtătură îl copiază, iar Zenith îl lipește.</p>
    <h3>O singură dată: scurtătura</h3>
    <ol class="how-list">
      <li>Deschide aplicația <b>Scurtături</b> și apasă <b>+</b>. Numește-o „Pași azi”.</li>
      <li>Adaugă acțiunea <b>Găsește eșantioane de sănătate</b> (Find Health Samples): tipul <b>Pași</b>, data de început <b>Azi</b>, grupare <b>Zi</b>. Gruparea pe zi dă exact totalul din Sănătate, fără pași numărați de două ori de telefon și ceas.</li>
      <li>Adaugă <b>Obține detaliile eșantionului de sănătate</b> → <b>Valoare</b>.</li>
      <li>Adaugă <b>Rotunjește numărul</b>, apoi <b>Copiază în clipboard</b>.</li>
      <li>La prima rulare, permite accesul la Pași.</li>
    </ol>
    <h3>Zilnic</h3>
    <ol class="how-list">
      <li>Rulezi „Pași azi”: din widget, din Siri sau cu <b>Atingere pe spate</b> (Configurări → Accesibilitate → Atingere → Atingere pe spate → dublu → „Pași azi”).</li>
      <li>Deschizi Zenith și apeși <b>Din Sănătate</b>, apoi <b>Lipește</b>.</li>
    </ol>
    <p class="small dim">Numărul înlocuiește pașii de azi; peste 10.000 bifează plimbarea de miercuri.</p>
    <button class="btn" data-a="m:close">Am înțeles</button>`, { 'm:close': () => closeSheet() });
}

/** Saves today's steps; 10.000 checks off the walk. */
export function saveSteps(v: number): void {
  const today = dayKey();
  const steps = Math.max(0, Math.min(100000, Math.round(v)));
  ctx.S.steps[today] = steps;
  const existing = ctx.S.log.find((e) => e.kind === 'walk' && e.date === today && e.data.fromSteps);
  if (steps >= 10000) {
    if (existing) {
      existing.data.steps = steps;
      existing.block = 'wed-walk';
    } else {
      addEntry(makeEntry({ kind: 'walk', block: 'wed-walk', name: 'Walk (10K Steps)', dur: 0, data: { steps, fromSteps: true } }));
      toast(`${num(steps)} de pași. Bifat.`);
    }
  } else if (existing) {
    existing.data.steps = steps;
    existing.block = undefined;
  }
  save();
}
