'use strict';
const $ = s => document.querySelector(s),
  all = s => Array.from(document.querySelectorAll(s));
const root = $('#main'),
  modal = $('#modal');
const escapeHTML = s => String(s ?? '').replace(/[&<>"']/g, x => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
} [x]));
const esc = escapeHTML;
const el = (tag, cls, txt) => Object.assign(document.createElement(tag), {
  className: cls,
  textContent: txt
});
const val = id => $('#' + id).value.trim();
const stamp = s => s == null ? '' : Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
const count = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');
const options = (values, sel) => values.map(x => '<option ' + (x === sel ? 'selected' : '') + '>' + esc(x) + '</option>').join('');
const sample = `[00:00] Neural networks learn a mapping from inputs to outputs using examples. In a handwritten digit classifier, pixel intensities are the inputs and the ten possible digits are the classes.
[00:24] Each neuron computes a weighted sum of inputs and adds a bias. An activation function such as ReLU keeps positive values and converts negative values to zero.
[00:56] Hidden layers transform the input into features. A network with only linear transformations and biases still computes an affine function, no matter how many layers it has.
[01:30] In the forward pass, activations move from the input through the hidden layers to produce a prediction. A loss function measures the error between the prediction and the target.
[02:10] Backpropagation applies the chain rule to compute gradients of the loss with respect to the parameters. A gradient indicates how a small parameter change affects the loss.
[02:45] Gradient descent subtracts the gradient multiplied by the learning rate from each parameter. If this step is too large, training can become unstable.
[03:30] A model can memorize examples and still perform poorly on unseen data. This behavior is called overfitting.
[04:05] A validation set helps us choose settings such as learning rate and when to stop training. A separate test set estimates performance after those choices are fixed.`;
let cfg, project, timer, toastTime, selected, known, current, pack, dirty = false,
  epoch = 0;

function toast(t) {
  $('#toast').textContent = t;
  $('#toast').hidden = false;
  clearTimeout(toastTime);
  toastTime = setTimeout(() => $('#toast').hidden = true, 5500)
}

function fail(e) {
  toast(e.message || 'Something went wrong. Please retry.')
}
async function api(path, body, method) {
  const form = body instanceof FormData;
  const res = await fetch('/api/' + path, {
    method: method || (body ? 'POST' : 'GET'),
    headers: {
      'X-StudyDeck': 'studio',
      ...(form ? {} : {
        'Content-Type': 'application/json'
      })
    },
    body: form ? body : JSON.stringify(body)
  });
  const value = await res.json().catch(() => ({
    error: 'Server unavailable. Check the application window.'
  }));
  if (!res.ok) {
    if (res.status === 401) {
      cfg.user = null;
      accountLabel()
    }
    throw Error(value.error || 'Could not complete request.')
  }
  return value;
}

function show(html) {
  modal.innerHTML = '<button class="close" aria-label="Close" type="button">×</button>' + html;
  modal.querySelector('.close').onclick = () => modal.close();
  if (!modal.open) modal.showModal()
}
modal.addEventListener('close', () => {
  if (!modal.open) modal.replaceChildren()
})

function accountLabel() {
  $('#usage').hidden=!cfg.admin;
  $('#usage').onclick=usagePanel;
  $('#account').textContent = cfg.user || 'Sign in'
}

function auth(next, register = false) {
  show(`<small>YOUR WORKSPACE</small><h2>${register?'Create a local account':'Sign in'}</h2><p>Keep your projects on this StudyDeck server. No email required.</p>
 <form id="auth"><label>Username<input id="username" autocomplete="username" minlength="3" required maxlength="36" placeholder="Your username"></label>
 <label>Password<input type="password" autocomplete="${register?'new':'current'}-password" id="password" required minlength="8" maxlength="128" placeholder="At least 8 characters"></label>
 <p role="alert" id="problem"></p><button class="primary full">${register?'Create account':'Sign in'}</button></form>
 ${cfg.signup?'<button id="switch" class="link">'+(register?'Already registered? Sign in':'Create a local account')+'</button>':''}`);
  if ($('#switch')) $('#switch').onclick = () => auth(next, !register);
  $('#auth').onsubmit = async e => {
    e.preventDefault();
    const btn = e.submitter;
    btn.disabled = true;
    try {
      await api(register ? 'register' : 'login', {
        name: val('username'),
        password: $('#password').value
      });
      cfg = await api('config');
      accountLabel();
      modal.close();
      if (next) next();
    } catch (e) {
      $('#problem').textContent = e.message
    } finally {
      btn.disabled = false
    }
  };
}

function signed(f) {
  if (cfg.user) return f();
  auth(f, cfg.signup)
}

function leave() {
  if (dirty && !confirm('Discard unsaved slide edits?')) return false;
  dirty = false;
  clearInterval(timer);
  epoch++;
  current = null;
  project = null;
  pack = null;
  window.scrollTo(0, 0);
  return true
}
window.onbeforeunload = e => {
  if (dirty) {
    e.preventDefault();
    e.returnValue = ''
  }
};
$('#account').onclick = () => {
  if (!cfg.user) return auth();
  show('<small>ACCOUNT</small><h2>' + esc(cfg.user) + '</h2><p>Your saved lectures and decks stay on this server.</p><button id="out" class="outline">Sign out</button>');
  $('#out').onclick = async () => {
    if (!leave()) return;
    conversations.clear();await api('logout');
    location.reload()
  };
};
$('#new').onclick = $('#home').onclick = () => studio();
$('#library').onclick = () => signed(library);

function mark(nav) {
  all('nav button').forEach(x => x.classList.toggle('active', x.id === nav))
}

function art(name) {
  let path = '';
  for (let i = 0; i < 6; i++) {
    if (name === 'Fieldwork') path += '<ellipse cx="' + (34 + i * 21) + '" cy="92" rx="19" ry="80" transform="rotate(18 ' + (34 + i * 21) + ' 92)" fill="none" stroke="currentColor" stroke-width="4"/>';
    if (name === 'Bauhaus') {
      let x = 11 + i % 2 * 71,
        y = 3 + Math.floor(i / 2) * 62;
      path += i % 3 ? '<circle cx="' + (x + 31) + '" cy="' + (y + 31) + '" r="30"/>' : '<path d="M' + x + ' ' + y + 'v60h60Z"/>'
    }
    if (name === 'Blueprint') path += '<rect x="' + (6 + i * 13) + '" y="' + (18 + i * 13) + '" width="89" height="89" fill="none" stroke="currentColor" stroke-width="3"/>';
    if (name === 'Nocturne') path += '<circle cx="' + (80 + i * 2) + '" cy="' + (90 + i * 2) + '" r="' + (76 - i * 10) + '" fill="' + (i % 2 ? 'var(--bg)' : 'currentColor') + '"/>';
  }
  return '<svg viewBox="0 0 175 190" fill="currentColor" aria-hidden="true">' + path + '</svg>';
}

function cover(theme, title) {
  const [bg, fg, , , , font] = cfg.themes[theme];
  return `<div class="cover" style="--bg:#${bg};--fg:#${fg};--face:${font}"><div><small>STUDYDECK &nbsp; / &nbsp; ${theme.toUpperCase()}</small><strong>${esc(title||'Your lecture title')}</strong><small>01 &nbsp; / &nbsp; STUDY NOTES</small></div>${art(theme)}</div>`;
}

function themes(theme) {
  return '<div class="themes">' + Object.keys(cfg.themes).map(t => `<button type="button" data-theme="${t}" aria-pressed="${theme===t}"><i style="background:#${cfg.themes[t][0]};color:#${cfg.themes[t][1]}">${art(t)}</i>${t}</button>`).join('') + '</div>'
}

function bindThemes(f) {
  all('[data-theme]').forEach(b => b.onclick = () => {
    all('[data-theme]').forEach(a => a.setAttribute('aria-pressed', a === b));
    f(b.dataset.theme)
  })
}

function settings(o = {}) {
  return `<label>Study engine<select id="engine">${cfg.engines.map(x=>'<option value="'+x+'" '+(x===o.engine?'selected':'')+'>'+({Local:'Local extracts',Ollama:'Ollama · local AI',Groq:'Groq · cloud AI'}[x])+'</option>').join('')}</select></label>
 <p class="hint" id="engineNote"></p>
 <div class="pair"><label>Study style<select id="style">${options(cfg.styles,o.style)}</select></label><label>Caption track<select id="prefer">${['auto','en','te','hi','ta','kn','ml','mr','bn','gu','es','fr','de','pt','ar','ja','zh'].map((c,i)=>'<option value="'+c+'" '+(o.prefer===c?'selected':'')+'>'+(i?cfg.languages[i]:'Automatic')+'</option>').join('')}</select></label></div>
 <div class="pair" id="aiopts"><label>Learning level<select id="level">${options(cfg.levels,o.level||'College')}</select></label><label>Output language<select id="language">${options(cfg.languages,o.language)}</select></label></div>
 <label class="tick"><input type="checkbox" id="questions" ${o.questions===false?'':'checked'}> Include practice questions</label>`
}

function setupSettings() {
  $('#engine').onchange = () => {
    const v = val('engine');
    $('#aiopts').hidden = v === 'Local';
    $('#engineNote').textContent = v === 'Local' ? 'Selects original passages and makes gap-fill questions. No API key needed.' : v === 'Groq' ? 'Sends transcript text to Groq. Your account’s usage limits apply.' : 'Requires Ollama running on this server with the configured model installed.';
  };
  $('#engine').onchange();
}

function opts() {
  const local = val('engine') === 'Local';
  return {
    engine: val('engine'),
    style: val('style'),
    prefer: val('prefer'),
    level: local ? 'College' : val('level'),
    language: local ? 'Original' : val('language'),
    questions: $('#questions').checked
  }
}

function studio(existing = null) {
  if (!leave()) return;
  mark('new');
  let theme = existing?.theme || 'Fieldwork',
    tab = 'Transcript',
    list = [];
  root.innerHTML = `<section class="heading"><div><small>${existing?'ADD TO PROJECT':'LECTURE STUDIO'}</small><h1>${existing?esc(existing.title):'New study deck'}</h1></div><button class="link" id="sample">Try a sample lecture ↗</button></section>
 <div class="studio"><section class="paper">
 <label>Deck title<input id="title" maxlength="120" placeholder="e.g. Foundations of machine learning" value="${esc(existing?.title)}" ${existing?'readonly':''}></label>
 <h3>Source material</h3><div class="tabs">${['Transcript','Videos','Playlist','Files','Recording'].map(t=>'<button data-tab="'+t+'">'+t+'</button>').join('')}</div>
 <section id="Transcript"><textarea id="text" maxlength="350000" placeholder="Paste your transcript here. Keep the timestamps to jump back to the lecture."></textarea><div class="line"><span id="words"></span><button class="link" id="clear">Clear</button></div><label>YouTube reference <span>Optional</span><input id="ref" type="url" placeholder="https://youtu.be/…"></label></section>
 <section id="Videos"><p>Paste one public YouTube URL per line. Each video gets a separate guide. When captions fail, the public link goes to Google Gemini for AI video notes.</p><textarea id="links" placeholder="https://www.youtube.com/watch?v=…"></textarea></section>
 <section id="Playlist"><p>If captions fail, public video links go to Google Gemini. Choose lectures from the first 200 entries of a public YouTube playlist.</p><input id="playlist" placeholder="https://www.youtube.com/playlist?list=…"><button id="read" class="outline">Load playlist</button><div id="tracks"></div></section>
 <section id="Files"><p>Select multiple UTF-8 transcript or caption files. Each file becomes one lecture.</p><label class="drop">Choose TXT, SRT or VTT files<input type="file" id="files" accept=".txt,.srt,.vtt" multiple></label><div id="fileList"></div></section>
 <section id="Recording"><p>${cfg.engines.includes('Groq')?'Send a recording you can share to Groq Whisper for transcription. Review the text before generating your deck. Maximum 22 MB.':'For recording transcription, set GROQ_API_KEY in .env and restart StudyDeck. You can also import a transcript under Files.'}</p>${cfg.engines.includes('Groq')?'<input id="audio" type="file" accept=".mp3,.mp4,.m4a,.wav,.ogg,.flac,.webm"><button id="convert" class="outline">Transcribe with Groq</button>':''}</section>
 <div class="rule"></div><h3>Study preferences</h3>${settings(existing?.opts)}
 </section>
 <aside><div class="paper"><div class="line"><h3>Slide design</h3><small>16:9</small></div><div id="preview"></div>
 ${existing?'':themes(theme)}
 <p class="hint">Editable PowerPoint with a summary, concept slides and links to timed sources when available.</p>
 <button id="make" class="primary full">${existing?'Add sources':'Create study deck'} <b>→</b></button>
 ${existing?'<button id="back" class="link">Back to project</button>':''}
 <p id="status" role="alert"></p></div>
 <details class="help"><summary>How do I get captions?</summary><p>Try the Videos tab first. If a lecture needs input, use Show transcript on YouTube when available. Paste the text in the source panel or supply your own SRT or VTT file.</p></details>
 </aside></div>`;
  const preview = () => $('#preview').innerHTML = cover(theme, val('title').slice(0, 65));
  preview();
  bindThemes(t => {
    theme = t;
    preview()
  });
  $('#title').oninput = preview;
  setupSettings();

  function select(t) {
    tab = t;
    all('[data-tab]').forEach(b => {
      b.classList.toggle('on', b.dataset.tab === t);
      $('#' + b.dataset.tab).hidden = b.dataset.tab !== t
    })
  }
  all('[data-tab]').forEach(b => b.onclick = () => select(b.dataset.tab));
  select(tab);
  $('#text').oninput = () => $('#words').textContent = count(val('text') ? val('text').split(/\s+/).length : 0, 'word');
  $('#text').oninput();
  $('#clear').onclick = () => {
    $('#text').value = '';
    $('#text').oninput()
  };
  $('#sample').onclick = () => {
    if (val('text') && !confirm('Replace the current transcript with the sample?')) return;
    select('Transcript');
    $('#text').value = sample;
    $('#ref').value = '';
    if (!existing) $('#title').value = 'How neural networks learn';
    preview();
    $('#text').oninput()
  };
  $('#files').onchange = () => $('#fileList').textContent = Array.from($('#files').files, f => f.name).join(' · ');
  if (existing) $('#back').onclick = () => openProject(existing.id);
  $('#playlist').oninput = () => {
    list = [];
    $('#tracks').replaceChildren()
  };
  $('#read').onclick = () => signed(() => busy($('#read'), 'Reading playlist…', async () => {
    let url = val('playlist');
    const r = await api('playlist', {
      url
    });
    if (!$('#tracks') || val('playlist') !== url) return;
    list = r.items;
    $('#tracks').innerHTML = '<p>' + count(list.length, 'video') + (r.limited ? ' · First 200 entries' : '') + (r.skipped ? ' · ' + r.skipped + ' skipped' : '') + '</p><button id="toggle" class="link">Toggle all</button><div class="scroll">' + list.map((x, i) => '<label class="tick"><input type="checkbox" class="track" checked value="' + i + '">' + esc(x.title) + '</label>').join('') + '</div>';
    $('#toggle').onclick = () => {
      let on = !$('.track:checked');
      all('.track').forEach(b => b.checked = on)
    };
  }));
  if ($('#convert')) $('#convert').onclick = () => signed(() => busy($('#convert'), 'Transcribing…', async () => {
    const f = $('#audio').files[0];
    if (!f || f.size > 22 * 1024 * 1024) throw Error('Choose a recording up to 22 MB.');
    if (val('text') && !confirm('Replace the pasted text with this recording?')) return;
    const form = new FormData();
    form.append('audio', f);
    let r = await api('transcribe', form);
    select('Transcript');
    $('#text').value = r.text;
    $('#ref').value = '';
    $('#text').oninput();
    if (!existing && !val('title')) $('#title').value = f.name.slice(0, 120);
    preview()
  }));
  $('#make').onclick = () => busy($('#make'), 'Preparing…', async () => {
    let title = val('title') || 'Study notes',
      items = [];
    if (tab === 'Transcript') {
      if (val('text').length < 60) throw Error('Paste at least 60 characters or choose another source.');
      items = [{
        title: existing ? 'Added lecture' : title,
        text: val('text'),
        url: val('ref')
      }]
    }
    if (tab === 'Videos') items = Array.from(new Set(val('links').split(/\s+/).filter(Boolean)), url => ({
      url
    }));
    if (tab === 'Playlist') items = all('.track:checked').map(b => list[Number(b.value)]);
    if (tab === 'Recording') throw Error('Transcribe the recording first.');
    if (tab === 'Files')
      for (const file of $('#files').files) {
        if (!/\.(txt|vtt|srt)$/i.test(file.name) || file.size > 1400000) throw Error('Choose TXT, VTT or SRT files under 1.4 MB each.');
        items.push({
          title: file.name.replace(/\.[^.]+$/, '').slice(0, 120),
          text: await file.text()
        })
      }
    if (!items.length || items.length > 200) throw Error('Select 1 to 200 sources.');
    const payload = {
      title,
      theme,
      items,
      opts: opts()
    };
    const send = async () => {
      const p = await api(existing ? 'projects/' + existing.id + '/sources' : 'projects', payload);
      openProject(p.id)
    };
    if (cfg.user) await send();
    else signed(() => busy($('#make'), 'Adding to queue…', send))
  });
}
async function busy(btn, label, fn) {
  if (!btn) return;
  const old = btn.innerHTML;
  btn.disabled = true;
  btn.textContent = label;
  if ($('#status')) $('#status').textContent = '';
  try {
    await fn()
  } catch (e) {
    if ($('#status')) $('#status').textContent = e.message;
    fail(e)
  } finally {
    btn.disabled = false;
    btn.innerHTML = old
  }
}
async function library() {
  if (!leave()) return;
  mark('library');
  const id = epoch;
  root.innerHTML = '<section class="heading"><div><small>YOUR WORKSPACE</small><h1>Library</h1></div><button class="primary" id="start">+ New deck</button></section><input type="search" id="find" placeholder="Find a project"><section id="shelf"></section>';
  $('#start').onclick = () => studio();
  try {
    const rows = await api('projects');
    if (id !== epoch) return;
    const tally=rows.reduce((sum,p)=>sum+p.ready,0);
    $('#find').insertAdjacentHTML('beforebegin','<div class="summaryStrip"><div><small>Saved projects</small><strong>'+rows.length+'</strong></div><div><small>Lectures ready</small><strong>'+tally+'</strong></div><div><small>Pending or stopped</small><strong>'+(rows.reduce((sum,p)=>sum+p.total,0)-tally)+'</strong></div></div>');
    const draw = () => {
      $('#shelf').innerHTML = rows.filter(p => p.title.toLowerCase().includes(val('find').toLowerCase())).map(p => '<button class="book" data-id="' + p.id + '">' + cover(p.theme, p.title.slice(0, 60)) + '<h3>' + esc(p.title) + '</h3><p>' + p.ready + ' / ' + p.total + ' ready &nbsp; · &nbsp; ' + new Date(p.updated * 1000).toLocaleDateString() + '</p></button>').join('') || '<p>No matching projects. Create a deck to get started.</p>';
      all('.book').forEach(b => b.onclick = () => openProject(b.dataset.id))
    };
    draw();
    $('#find').oninput = draw
  } catch (e) {
    fail(e)
  }
}
const base = () => 'projects/' + project.id;
const jobPath = jid => base() + '/jobs/' + jid;
const ready = () => project.jobs.filter(j => j.state === 'Ready');
const active = j => ['Queued', 'Working'].includes(j.state);
const job = () => project.jobs.find(x => x.id === current);
const sourceLink = (j, sec) => j.vid ? '<a target="_blank" rel="noreferrer" href="https://www.youtube.com/watch?v=' + esc(j.vid) + (sec == null ? '' : '&t=' + sec + 's') + '">' + (stamp(sec) || 'YouTube') + ' ↗</a>' : stamp(sec);
async function openProject(pid) {
  if (!leave()) return;
  mark('library');
  const token = epoch;
  selected = new Set();
  known = new Set();
  root.innerHTML = '<p>Loading project…</p>';
  try {
    const p = await api('projects/' + pid);
    if (epoch !== token) return;
    project = p;
    root.innerHTML = `<section class="heading"><div><small>STUDY PROJECT</small><h1 id="projectTitle"></h1></div>
 <div class="actions"><button class="outline" id="design">Design & settings</button><button class="outline" id="review">Revise & PDF</button><button class="primary" id="export"></button></div></section>
 <div class="desk"><aside class="paper rail"><div class="line"><h3>Sources</h3><button class="link" id="add">+ Add</button></div>
 <div id="progress"></div><div class="line"><label class="tick"><input id="all" type="checkbox"> All ready</label><button class="link" id="filter">Needs input</button></div>
 <div id="queue"></div></aside><section id="reader" class="paper"><p>Select a source to study it.</p></section></div>`;
    $('#projectTitle').textContent = p.title; $('#review').onclick=reviewDesk;
    $('#add').onclick = () => studio(project);
    $('#design').onclick = design;
    $('#export').onclick = exportDeck;
    $('#filter').onclick = () => {
      $('#queue').classList.toggle('filtered');
      $('#filter').textContent = $('#queue').classList.contains('filtered') ? 'Show all' : 'Needs input'
    };
    $('#all').onchange = e => {
      selected = new Set(e.target.checked ? ready().map(j => j.id) : []);
      sidebar()
    };
    sidebar();
    if (p.jobs.length) readJob((ready()[0] || p.jobs[0]).id);
    let fetching = false;
    timer = setInterval(async () => {
      if (fetching || token !== epoch || !project.jobs.some(active)) return;
      fetching = true;
      try {
        const latest = await api('projects/' + pid);
        if (token !== epoch) return;
        const before = job();
        project = latest;
        sidebar();
        if (before && active(before) && job()) {
          if (active(job())) pending(job());
          else readJob(current, true)
        }
      } catch (e) {
        if (token === epoch) fail(e)
      } finally {
        fetching = false
      }
    }, 2200)
  } catch (e) {
    fail(e)
  }
}

function sidebar() {
  const list = ready();
  for (const j of list) {
    if (!known.has(j.id)) {
      selected.add(j.id);
      known.add(j.id)
    }
  }
  for (const id of selected)
    if (!list.some(r => r.id === id)) selected.delete(id);
  $('#progress').innerHTML = '<p>' + list.length + ' of ' + project.jobs.length + ' ready · ' + project.jobs.filter(j => j.state === 'Needs input').length + ' need input</p><progress max="' + (project.jobs.length || 1) + '" value="' + list.length + '"></progress>';
  const top = $('#queue').scrollTop;
  $('#queue').innerHTML = project.jobs.map((j, i) => `<div class="source ${current===j.id?'current':''} ${j.state==='Needs input'?'missing':''}">
 <input type="checkbox" aria-label="Include source ${i+1}" data-select="${j.id}" ${j.state==='Ready'?'':'disabled'} ${selected.has(j.id)?'checked':''}>
 <button data-jid="${j.id}"><strong>${i+1}. ${esc(j.title||j.vid)}</strong><span>${esc(j.state)}${active(j)?' · '+j.pct+'%':''} · ${esc(j.opts.engine)}</span></button></div>`).join('') || '<p>Add a lecture to begin.</p>';
  $('#queue').scrollTop = top;
  all('[data-select]').forEach(b => b.onchange = () => {
    const n = +b.dataset.select;
    if (b.checked) selected.add(n);
    else selected.delete(n);
    selection()
  });
  all('[data-jid]').forEach(b => b.onclick = () => readJob(+b.dataset.jid));
  selection()
}

function selection() {
  $('#all').checked = !!selected.size && selected.size === ready().length;
  $('#all').indeterminate = !!selected.size && !$('#all').checked;
  $('#export').disabled = !selected.size;
  $('#export').textContent = 'Export PowerPoint (' + selected.size + ') ↓'
}

function pending(j) {
  $('#reader').innerHTML = '<small>' + esc(j.state.toUpperCase()) + '</small><h2>' + esc(j.title || j.vid) + '</h2><p>' + esc(j.msg) + '</p><progress max="100" value="' + j.pct + '"></progress><p>Work continues while this server is running. You can return from Library.</p><button id="cancel" class="outline">Stop source</button>';
  $('#cancel').onclick = () => act(j, {
    action: 'cancel'
  })
}
async function act(j, payload, del = false) {
  try {
    const token = epoch;
    const path = base();
    await api(jobPath(j.id), del ? undefined : {
      ...payload,
      version: j.version
    }, del ? 'DELETE' : 'POST');
    if (token !== epoch) return;
    dirty = false;
    modal.close();
    let p = await api(path);
    if (token !== epoch) return;
    project = p;
    sidebar();
    if (del) {
      current = null;
      $('#reader').innerHTML = '<p>Source removed.</p>';
      if (p.jobs.length) readJob(p.jobs[0].id, true)
    } else if (current === j.id) readJob(j.id, true);
    if (payload.action === 'save') toast('Changes saved.')
  } catch (e) {
    fail(e)
  }
}
async function readJob(id, force = false) {
  if (!force && dirty && !confirm('Discard unsaved changes?')) return;
  dirty = false;
  current = id;
  sidebar();
  const j = job(),
    token = epoch;
  if (!j) return;
  if (active(j)) return pending(j);
  $('#reader').innerHTML = '<p>Opening lecture…</p>';
  try {
    const d = await api(jobPath(id));
    if (token !== epoch || current !== id) return;
    pack = d.result;
    $('#reader').innerHTML = `<div class="line"><small>${esc(j.opts.engine)} &nbsp; / &nbsp; ${esc(j.opts.style)}</small>${sourceLink(j)}</div><h2>${esc(j.title||j.vid)}</h2>${j.opts.video_notes?'<p>Gemini video notes are AI summaries, not verbatim captions. Verify times and facts.</p>':''}
 ${pack?'<div class="tabs"><button id="notes">Guide</button><button id="edit">Edit slides</button><button id="practice">Practice</button><button id="tutor">Ask & exam</button><button id="original">${j.opts.video_notes?'Video notes':'Transcript'}</button></div>':'<p class="warn">'+esc(j.msg)+'</p>'}
 <div id="view"></div><div class="rule"></div><div class="line"><button id="retry" class="link">${pack?'Regenerate':'Retry'} with settings</button><button class="link danger" id="delete">Remove source</button></div>`;
    $('#delete').onclick = () => {
      if (confirm('Delete this source and its notes?')) act(j, {}, true)
    };
    $('#retry').onclick = () => retry(j, d.body);
    if (!pack) return retry(j, d.body, true);

    function switchTab(key, draw) {
      if (dirty && !confirm('Discard unsaved changes?')) return;
      dirty = false;
      all('#reader .tabs button').forEach(b => b.classList.toggle('on', b.id === key));
      draw()
    }
    $('#notes').onclick = () => switchTab('notes', () => guide(j));
    $('#edit').onclick = () => switchTab('edit', () => editor(j));
    $('#practice').onclick = () => switchTab('practice', () => practice(j));
    $('#tutor').onclick=()=>switchTab('tutor',()=>askLecture(j));
    $('#original').onclick = () => switchTab('original', () => {
      $('#view').replaceChildren(el('pre', 'transcript', d.body))
    });
    guide(j);
    $('#notes').classList.add('on')
  } catch (e) {
    fail(e)
  }
}

function retry(j, body, inline = false) {
  const html = `<h3>Source transcript</h3><textarea id="replacement" maxlength="350000" placeholder="Paste missing captions here, or leave blank to fetch YouTube captions.">${esc(body)}</textarea>
 <input id="repairfile" type="file" accept=".txt,.srt,.vtt">${settings(j.opts)}
 <button id="run" class="primary full">${inline?'Queue source':'Replace existing guide'}</button>`;
  if (inline) $('#view').innerHTML = html;
  else show(html);
  setupSettings();
  $('#repairfile').onchange = async e => {
    const f = e.target.files[0];
    if (f) $('#replacement').value = await f.text()
  };
  $('#run').onclick = () => {
    if ((dirty || j.state === 'Ready') && !confirm('Replace this guide and its edits with a new generation?')) return;
    act(j, {
      action: 'retry',
      text: val('replacement'),
      opts: opts()
    })
  }
  if (inline) $('#retry').onclick = () => $('#replacement').focus()
}

function guide(j) {
  $('#view').innerHTML = `<p class="summary">${esc(pack.summary)}</p><div class="line"><h3>Revision checklist</h3><button class="link" id="copy">Save notes ↓</button></div>` +
    pack.items.map((r, i) => `<article><div class="line"><label class="tick"><input type="checkbox" data-done="${i}"><strong>${esc(r.title)}</strong></label>${sourceLink(j,r.sec)}</div>
 <ul>${r.bullets.map(b=>'<li>'+esc(b)+'</li>').join('')}</ul>
 ${r.evidence?'<details><summary>Review supporting text</summary><p>'+esc(r.evidence)+'</p></details>':''}</article>`).join('');
  all('[data-done]').forEach(box => {
    const key = ['review', cfg.user, project.id, j.id, j.version, box.dataset.done].join('.');
    box.checked = localStorage.getItem(key) === 'yes';
    box.onchange = () => localStorage.setItem(key, box.checked ? 'yes' : 'no')
  });
  $('#copy').onclick = () => {
    const content = [j.title, pack.summary, ...pack.items.map(r => [r.title, stamp(r.sec), ...r.bullets, r.q, r.a].filter(Boolean).join('\n'))].join('\n\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([content], {
      type: 'text/plain;charset=utf-8'
    }));
    a.download = 'study-notes.txt';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
}

function editor(j) {
  const draft = structuredClone(pack);
  draft.title = j.title;
  const view = $('#view');
  view.innerHTML = '<label>Lecture title<input maxlength="120" id="lecture" value="' + esc(j.title) + '"></label><label>Overview<textarea maxlength="1400" id="overview">' + esc(pack.summary) + '</textarea></label><div id="slides"></div><div class="line sticky"><button class="outline" id="plus">+ Add slide</button><button id="save" class="primary">Save changes</button></div>';
  $('#lecture').oninput = e => {
    draft.title = e.target.value;
    dirty = true
  };
  $('#overview').oninput = e => {
    draft.summary = e.target.value;
    dirty = true
  };

  function draw() {
    $('#slides').innerHTML = draft.items.map((r, i) => `<article><div class="line"><small>SLIDE ${i+1}</small><div class="actions"><button data-move="-1" aria-label="Move up" ${i?'':'disabled'}>↑</button><button data-move="1" aria-label="Move down" ${i===draft.items.length-1?'disabled':''}>↓</button><button data-move="0" aria-label="Remove slide">×</button></div></div>
 <label>Heading<input data-field="title" maxlength="100" value="${esc(r.title)}"></label>
 <label>Points · one per line, up to five<textarea data-field="bullets">${esc(r.bullets.join('\n'))}</textarea></label>
 <label>Question<input data-field="q" maxlength="300" value="${esc(r.q)}"></label>
 <label>Answer<input data-field="a" maxlength="450" value="${esc(r.a)}"></label></article>`).join('');
    all('#slides article').forEach((card, i) => {
      card.querySelectorAll('[data-field]').forEach(field => field.oninput = () => {
        dirty = true;
        const k = field.dataset.field;
        draft.items[i][k] = k === 'bullets' ? field.value.split('\n') : field.value
      });
      card.querySelectorAll('[data-move]').forEach(b => b.onclick = () => {
        const n = +b.dataset.move;
        if (!n && draft.items.length === 1) return toast('Keep at least one slide.');
        const r = draft.items.splice(i, 1)[0];
        if (n) draft.items.splice(i + n, 0, r);
        dirty = true;
        draw()
      })
    })
  }
  draw();
  $('#plus').onclick = () => {
    draft.items.push({
      title: '',
      bullets: [''],
      q: '',
      a: '',
      evidence: '',
      sec: null
    });
    dirty = true;
    draw();
    $('#slides article:last-child input').focus()
  };
  $('#save').onclick = () => act(j, {
    ...draft,
    action: 'save'
  })
}

function practice(j) {
  const questions = pack.items.filter(r => r.q && r.a);
  let index = 0,
    correct = 0;
  const view = $('#view');

  function draw() {
    if (!questions.length) {
      view.innerHTML = '<p>Add a question and answer using Edit slides or regenerate with questions enabled.</p>';
      return
    }
    if (index === questions.length) {
      view.innerHTML = '<h2>' + correct + ' / ' + index + ' recalled</h2><button class="outline" id="again">Practice again</button>';
      $('#again').onclick = () => practice(j);
      return
    }
    const r = questions[index];
    view.innerHTML = '<small>QUESTION ' + (index + 1) + ' / ' + questions.length + '</small><h2>' + esc(r.q) + '</h2><textarea placeholder="Write your answer or recall it aloud"></textarea><button class="primary" id="reveal">Show answer</button><section hidden id="answer"><p class="summary">' + esc(r.a) + '</p><div class="line"><button class="outline" id="miss">Review again</button><button class="primary" id="got">Got it</button></div></section>';
    $('#reveal').onclick = () => {
      $('#answer').hidden = false;
      $('#reveal').hidden = true
    };
    $('#miss').onclick = () => {
      index++;
      draw()
    };
    $('#got').onclick = () => {
      index++;
      correct++;
      draw()
    }
  }
  draw()
}

function design() {
  let theme = project.theme;
  show('<small>PROJECT SETTINGS</small><h2>Deck design</h2><label>Deck title<input id="rename" maxlength="120" value="' + esc(project.title) + '"></label><div id="designPreview"></div>' + themes(theme) + '<div class="line"><button class="link danger" id="destroy">Delete project</button><button id="apply" class="primary">Save design</button></div>');
  const draw = () => $('#designPreview').innerHTML = cover(theme, val('rename').slice(0, 65));
  draw();
  $('#rename').oninput = draw;
  bindThemes(t => {
    theme = t;
    draw()
  });
  $('#apply').onclick = async () => {
    try {
      const title = val('rename') || project.title;
      await api(base(), {
        title,
        theme
      }, 'PATCH');
      project.title = title;
      project.theme = theme;
      $('#projectTitle').textContent = title;
      modal.close()
    } catch (e) {
      fail(e)
    }
  };
  $('#destroy').onclick = async () => {
    if (!confirm('Permanently remove this project, transcripts and notes?')) return;
    try {
      await api(base(), undefined, 'DELETE');
      dirty = false;
      modal.close();
      library()
    } catch (e) {
      fail(e)
    }
  }
}

function exportDeck() {
  if (dirty) return toast('Save your slide edits before exporting.');
  const ids = ready().filter(j => selected.has(j.id)).map(j => j.id);
  show('<small>POWERPOINT EXPORT</small><h2>' + count(ids.length, 'lecture') + ' selected</h2>' + cover(project.theme, project.title.slice(0, 65)) + '<label>Content<select id="length"><option value="0">Full guide with concept slides</option><option value="1">Compact · lecture overviews</option></select></label><label class="tick"><input type="checkbox" id="dedup" checked> Remove identical concept slides</label><label class="tick"><input type="checkbox" id="withQuiz" checked> Include available questions and answers</label><p class="hint">Lectures appear in source order. Compact decks include up to one question per lecture.</p><button class="primary full" id="download">Download .pptx ↓</button><p role="alert" id="status"></p>');
  $('#download').onclick = () => busy($('#download'), 'Preparing slides…', async () => {
    const response = await fetch('/api/' + base() + '/deck?ids=' + ids.join(',') + '&compact=' + val('length') + '&unique=' + Number($('#dedup').checked) + '&quiz=' + Number($('#withQuiz').checked));
    if (!response.ok) throw Error((await response.json()).error || 'Export failed.');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(await response.blob());
    a.download = project.title.replace(/[^\p{L}\p{N}_ -]/gu, '').slice(0, 85) + '.pptx';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    modal.close()
  })
}
api('config').then(c => {
  cfg = c;
  accountLabel();
  studio()
}).catch(fail);
