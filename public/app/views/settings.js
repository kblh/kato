import { h, icon } from '../ui/dom.js';
import { store } from '../store.js';
import { pageHead } from '../ui/header.js';
import { getSettings, saveSettings } from '../settings.js';
import { runSync, sync, onSync, relTime } from '../sync.js';
import { createGist, findGist, GistError } from '../gist.js';
import { snapshot, replaceProgress } from '../progress.js';
import { mergeProgress, parseProgress } from '../merge.js';
import { replayLog, makeScheduler } from '../srs.js';
import { rankedItalianVoices, onVoicesChanged, say, supported } from '../tts.js';

export default async function settings() {
  const s = getSettings();
  const msg = h('p', { class: 'muted', role: 'status', style: { fontSize: '12px' } });
  const flash = (t) => { msg.textContent = t; };

  const statusLine = h('div', { class: 'status' });
  const drawStatus = () => {
    const last = sync.at || s.lastSync;
    statusLine.textContent = `${sync.message}${last ? ` · naposledy ${relTime(last)}` : ''}`;
  };
  drawStatus();
  const off = onSync(() => { if (!statusLine.isConnected) { off(); return; } drawStatus(); });

  const token = h('input', { type: 'password', id: 'token', autocomplete: 'off', spellcheck: 'false', value: s.token, placeholder: 'github_pat_…' });
  const gist = h('input', { type: 'text', id: 'gist', autocomplete: 'off', spellcheck: 'false', value: s.gistId, placeholder: 'ID gistu (nebo nech prázdné)' });
  const device = h('input', { type: 'text', id: 'device', value: s.device });

  const saveConn = () => { saveSettings({ token: token.value.trim(), gistId: gist.value.trim(), device: device.value.trim() || 'zařízení' }); };
  const guard = async (fn) => {
    saveConn();
    if (!getSettings().token) { flash('Nejdřív vlož token.'); return; }
    try { await fn(getSettings()); } catch (e) { flash(e instanceof GistError ? e.message : `Chyba: ${e.message}`); }
  };

  const voiceSel = h('select', { id: 'voice', onChange: (e) => saveSettings({ voiceURI: e.target.value }) });
  const fillVoices = () => {
    const vs = rankedItalianVoices();
    voiceSel.replaceChildren(h('option', { value: '' }, vs.length ? `automaticky: ${vs[0].name}` : 'italský hlas nenalezen'), ...vs.map((v) => h('option', { value: v.voiceURI, selected: v.voiceURI === getSettings().voiceURI }, `${v.name} (${v.lang})`)));
  };
  fillVoices();
  const offV = onVoicesChanged(fillVoices);

  const bmsg = h('p', { class: 'muted', role: 'status', style: { fontSize: '12px' } });
  const bflash = (t) => { bmsg.textContent = t; };
  const fileIn = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, onChange: async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try {
      const inc = parseProgress(await f.text());
      const local = snapshot();
      const merged = mergeProgress(local, inc);
      await replaceProgress(merged);
      bflash(`Importováno: ${inc.log.length} hodnocení, ${Object.keys(inc.cards).length} karet (nyní celkem ${merged.log.length} hodnocení). Sloučeno s lokálním průběhem.`);
    } catch (err) { bflash(`Import selhal: ${err.message}`); }
  } });
  const exportBackup = () => {
    const p = snapshot();
    const day = new Date().toISOString().slice(0, 10);
    const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(p, null, 2)], { type: 'application/json' })), download: `kato-progress-${day}.json` });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    bflash(`Exportováno: ${p.log.length} hodnocení, ${Object.keys(p.cards).length} karet.`);
  };

  const rateOut = h('output', null, `${s.rate.toFixed(1)}×`);
  const num = (id, key, min, max) => h('input', { type: 'number', id, min, max, value: s[key], onChange: (e) => saveSettings({ [key]: Math.max(min, Math.min(max, Number(e.target.value) || min)) }) });

  const el = h('div', { class: 'page' },
    pageHead({ title: 'Nastavení', sub: 'uloženo jen v tomto zařízení' }),
    h('section', { class: 'section' },
      h('div', { class: 'section-head' }, h('h2', null, 'Synchronizace')),
      h('div', { class: 'form' },
        h('div', { class: 'field' },
          h('label', { for: 'token' }, 'GitHub token'),
          token,
          h('small', null, 'Fine-grained token jen s oprávněním Gists: read & write. Ukládá se do localStorage zařízení, nikdy do repa.')),
        h('div', { class: 'field' },
          h('label', { for: 'gist' }, 'ID gistu'),
          gist,
          h('small', null, 'První zařízení gist založí, na dalších ho vlož (nebo se najde podle popisu kato-progress).')),
        h('div', { class: 'field' }, h('label', { for: 'device' }, 'Název zařízení'), device),
        h('div', { class: 'row-btns' },
          h('button', { class: 'btn small', onClick: async () => { saveConn(); flash(''); await runSync(); drawStatus(); } }, icon('sync', 16), 'Synchronizovat'),
          h('button', { class: 'btn small ghost', onClick: () => guard(async (cfg) => {
            const id = await findGist(cfg.token);
            if (!id) { flash('Gist kato-progress nenalezen.'); return; }
            gist.value = id; saveSettings({ gistId: id }); flash('Gist nalezen.');
          }) }, 'Najít gist'),
          h('button', { class: 'btn small ghost', onClick: () => guard(async (cfg) => {
            if (cfg.gistId && !window.confirm('Už máš nastavený gist. Založit nový a přepsat ID?')) return;
            const id = await createGist(cfg.token, snapshot());
            gist.value = id; saveSettings({ gistId: id }); flash(`Založen gist ${id}.`);
          }) }, 'Založit gist')),
        statusLine, msg)),
    h('section', { class: 'section' },
      h('div', { class: 'section-head' }, h('h2', null, 'Záloha průběhu')),
      h('div', { class: 'form' },
        h('small', null, 'Stejná data, jaká se synchronizují přes Gist (stav karet a log hodnocení). Hodí se jako záloha, když token vyprší. Import se sloučí s lokálním průběhem, nic se nemaže.'),
        h('div', { class: 'row-btns' },
          h('button', { class: 'btn small', onClick: exportBackup }, 'Exportovat'),
          h('button', { class: 'btn small ghost', onClick: () => fileIn.click() }, 'Importovat'),
          fileIn),
        bmsg)),
    h('section', { class: 'section' },
      h('div', { class: 'section-head' }, h('h2', null, 'Zkoušení')),
      h('div', { class: 'form' },
        h('div', { class: 'field' }, h('label', { for: 'newpd' }, 'Nových karet denně'), num('newpd', 'newPerDay', 0, 500)),
        h('div', { class: 'field' }, h('label', { for: 'revpd' }, 'Opakování denně'), num('revpd', 'reviewsPerDay', 0, 5000)),
        h('div', { class: 'field' }, h('div', { class: 'inline' },
          h('input', { type: 'checkbox', id: 'auto', checked: s.autoSpeak, onChange: (e) => saveSettings({ autoSpeak: e.target.checked }) }),
          h('label', { for: 'auto' }, 'Číst italský text nahlas automaticky'))))),
    h('section', { class: 'section' },
      h('div', { class: 'section-head' }, h('h2', null, 'Hlas')),
      h('div', { class: 'form' },
        !supported && h('p', { class: 'warn' }, 'Tento prohlížeč nepodporuje syntézu řeči.'),
        h('div', { class: 'field' }, h('label', { for: 'voice' }, 'Italský hlas'), voiceSel),
        h('div', { class: 'field' }, h('label', { for: 'rate' }, 'Rychlost řeči ', rateOut),
          h('input', { type: 'range', id: 'rate', min: 0.5, max: 1.5, step: 0.1, value: s.rate, onInput: (e) => { const r = Number(e.target.value); rateOut.textContent = `${r.toFixed(1)}×`; saveSettings({ rate: r }); } })),
        h('button', { class: 'btn small ghost', onClick: () => say('Ciao! Come stai?') }, icon('speaker', 16), 'Vyzkoušet hlas'))),
    h('section', { class: 'section' },
      h('div', { class: 'section-head' }, h('h2', null, 'Údržba')),
      h('div', { class: 'form' },
        h('div', { class: 'field' },
          h('small', null, 'Log hodnocení zůstává kompletní, takže z něj jde stav všech karet znovu spočítat (např. po změně parametrů FSRS).'),
          h('button', { class: 'btn small ghost', onClick: async () => {
            const p = snapshot();
            const cards = replayLog(p.log, makeScheduler(getSettings().retention));
            await replaceProgress({ ...p, cards: { ...p.cards, ...cards } });
            flash(`Přepočítáno ${Object.keys(cards).length} karet z ${p.log.length} hodnocení. Pro odeslání synchronizuj.`);
          } }, 'Přepočítat stav z logu')))));
  const built = store.builtAt ? new Date(store.builtAt).toLocaleString('cs-CZ', { dateStyle: 'long', timeStyle: 'short' }) : '–';
  el.append(h('p', { class: 'muted', style: { fontSize: '12px', textAlign: 'center', padding: '16px 0' } }, `Verze ${store.version || '–'} · sestaveno ${built}`));
  return { el, destroy() { off(); offV(); saveConn(); } };
}
