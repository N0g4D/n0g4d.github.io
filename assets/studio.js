/*
 * studio.js: Studio mode for alessiomalerba.it, the page as a canvas app.
 *
 * Pick a control and a property and rewrite it in Power Fx, as in the
 * formula bar of Power Apps Studio. Loaded on demand by site.js, together
 * with powerfx.js. Changes live in this tab only: Reset app or a reload
 * brings everything back. Nothing is sent anywhere.
 */
(() => {
  'use strict';

  const site = window.__site;
  const Fx = window.PowerFx;
  const root = document.documentElement;
  const $ = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => Array.from(scope.querySelectorAll(selector));
  const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

  /* ── What is on the page ──────────────────────────────────────────────── */

  const header = $('.site-header');
  const motto = $('#motto');
  const mottoHTML = motto.innerHTML;
  const mottoText = motto.textContent.replace(/\s+/g, ' ').trim();
  const proof = $('#proof');
  const digestEl = $('#motto-digest');
  const proofAlg = $('#proof-alg');
  const heroEmail = $('#hero-email');
  const heroEmailText = heroEmail.textContent;
  const projectsBox = $('#projects');
  const startOrder = site.projects.slice();

  // The Projects table, read from the page, so it never drifts from it.
  const Projects = startOrder.map((el) => {
    const areas = $('.area', el).textContent.trim();
    const repo = $('.repo', el);
    return {
      Name: $('h3', el).textContent.trim(),
      Area: areas.split(',')[0].trim(),
      Areas: areas,
      Language: el.dataset.language || '',
      Repo: repo ? `https://${repo.textContent.trim()}` : '',
    };
  });
  const elementByName = new Map(Projects.map((row, i) => [row.Name, startOrder[i]]));

  const empty = document.createElement('p');
  empty.className = 'studio-empty';
  empty.hidden = true;
  empty.textContent = 'galProjects.Items returns an empty table, so the gallery shows nothing. Reset the app to see every project.';
  projectsBox.after(empty);

  const SCREENS = {
    scrHome: 'top',
    scrServices: 'services',
    scrExperience: 'experience',
    scrOpenSource: 'work',
    scrContact: 'contact',
  };

  // The filter chips are a user interface for galProjects.Items.
  const CHIP_FORMULAS = {
    all: 'Projects',
    agents: 'Filter(Projects, "AI agents" in Areas)',
    web3: 'Filter(Projects, "Web3" in Areas)',
    'power-platform': 'Filter(Projects, "Power Platform" in Areas)',
  };

  const ALGORITHMS = ['SHA-256', 'SHA-384', 'SHA-512'];
  const startTheme = site.theme();
  const themeName = (t) => (t === 'light' ? 'Light' : 'Dark');
  const quote = Fx.quote;

  // Ancorhash will verify digests on chain from ancorhash.io. Until the
  // service is online the connector says so instead of pretending.
  const Ancorhash = new Fx.Connector('Ancorhash', {
    Status: () => 'Coming soon to ancorhash.io',
    Verify: (args, env, at) => {
      throw new Fx.FxError('The Ancorhash connector isn\'t connected yet: ancorhash.io is coming soon.', at);
    },
  });

  /* ── Controls and their properties ────────────────────────────────────── */

  function setMotto(text) {
    motto.textContent = '';
    const parts = String(text).split(/(?<=[.!?])\s+/).filter(Boolean);
    parts.forEach((part, i) => {
      const span = document.createElement('span');
      span.textContent = part;
      motto.append(span);
      if (i < parts.length - 1) motto.append(' ');
    });
  }

  function syncChips() {
    const formula = CONTROLS.galProjects.props.Items.formula;
    site.filterButtons.forEach((button) => {
      button.setAttribute('aria-pressed', String(CHIP_FORMULAS[button.dataset.filter] === formula));
    });
  }

  function showProjects(rows) {
    const shown = [];
    rows.forEach((row) => {
      const el = row && typeof row === 'object' ? elementByName.get(row.Name) : null;
      if (el && !shown.includes(el)) shown.push(el);
    });
    startOrder.forEach((el) => { el.hidden = !shown.includes(el); });
    [...shown, ...startOrder.filter((el) => !shown.includes(el))].forEach((el) => projectsBox.append(el));
    empty.hidden = shown.length > 0;
    syncChips();
  }

  function restoreProjects() {
    startOrder.forEach((el) => { el.hidden = false; projectsBox.append(el); });
    empty.hidden = true;
    syncChips();
  }

  const clampSize = (n) => Math.min(220, Math.max(12, n));

  const CONTROLS = {
    lblMotto: {
      kind: 'label',
      el: motto,
      props: {
        Text: {
          type: 'Text',
          default: quote(mottoText),
          apply: setMotto,
          restore: () => { motto.innerHTML = mottoHTML; },
          examples: [
            'Upper("Automate what you can verify.")',
            '"Ship what you can prove. Review the rest."',
            'Ancorhash.Status()',
          ],
        },
        Size: {
          type: 'Number',
          default: 'Max(40, Min(108, App.Width * 0.073))',
          apply: (v) => { motto.style.fontSize = `${clampSize(v)}px`; },
          restore: () => { motto.style.fontSize = ''; },
          examples: ['72', 'Max(32, Min(72, App.Width * 0.05))'],
        },
        Visible: {
          type: 'Boolean',
          default: 'true',
          apply: (v) => { motto.hidden = !v; },
          restore: () => { motto.hidden = false; },
          examples: ['false'],
        },
      },
    },
    hshMotto: {
      kind: 'hash',
      el: proof,
      props: {
        Input: { type: 'Text', default: 'lblMotto.Text', examples: ['lblMotto.Text & " "', 'Lower(lblMotto.Text)', '"abc"'] },
        Algorithm: { type: 'Algorithm', default: '"SHA-256"', examples: ['"SHA-512"', '"SHA-384"'] },
        Digest: { type: 'Text', output: () => digestNow(), about: 'the digest of Input, recomputed whenever Input or Algorithm changes' },
      },
    },
    galProjects: {
      kind: 'gallery',
      el: projectsBox,
      props: {
        Items: {
          type: 'Table',
          default: 'Projects',
          apply: showProjects,
          restore: restoreProjects,
          examples: [
            'Filter(Projects, "Web3" in Areas)',
            'Sort(Projects, Name, SortOrder.Descending)',
            'Search(Projects, "omega", "Name")',
            'Filter(Projects, Language = "Python")',
            'FirstN(Sort(Projects, Len(Name)), 3)',
          ],
        },
      },
    },
    btnEmail: {
      kind: 'button',
      el: heroEmail,
      props: {
        Text: {
          type: 'Text',
          default: quote(heroEmailText),
          apply: (v) => { heroEmail.textContent = v; },
          restore: () => { heroEmail.textContent = heroEmailText; },
          examples: ['"Write to me"', 'If(Hour(Now()) < 12, "Good morning, write to me", "Write to me")'],
        },
        OnSelect: {
          behavior: true,
          default: `Launch("mailto:${site.email}")`,
          examples: [
            'Notify("Opening your mail app", NotificationType.Success); Launch("mailto:info@alessiomalerba.it")',
            'Copy("info@alessiomalerba.it"); Notify("Address copied")',
            'Set(varClicks, Coalesce(varClicks, 0) + 1); Notify("Selected " & varClicks & " times")',
            'Navigate(scrContact)',
            'Notify(Ancorhash.Verify(hshMotto.Digest).Network)',
          ],
        },
        Visible: {
          type: 'Boolean',
          default: 'true',
          apply: (v) => { heroEmail.hidden = !v; },
          restore: () => { heroEmail.hidden = false; },
          examples: ['false', 'CountRows(galProjects.Items) > 3'],
        },
      },
    },
    App: {
      kind: 'app',
      el: null,
      props: {
        Theme: {
          type: 'Theme',
          default: quote(themeName(startTheme)),
          apply: (v) => site.setTheme(v.toLowerCase()),
          restore: () => site.setTheme(startTheme),
          examples: ['"Light"', 'If(Hour(Now()) >= 7 && Hour(Now()) < 19, "Light", "Dark")'],
        },
        Motion: {
          type: 'Boolean',
          default: 'true',
          apply: (v) => site.setMotion(v),
          restore: () => site.setMotion(true),
          examples: ['false'],
        },
        Width: { type: 'Number', output: () => window.innerWidth, about: 'the width of the window, in pixels' },
        Height: { type: 'Number', output: () => window.innerHeight, about: 'the height of the window, in pixels' },
      },
    },
  };

  Object.entries(CONTROLS).forEach(([name, control]) => {
    control.name = name;
    Object.entries(control.props).forEach(([key, p]) => {
      p.name = key;
      p.control = name;
      p.formula = p.default;
      p.ast = null;
      p.error = null;
      p.applied = false;
    });
  });

  const allProps = () => Object.values(CONTROLS).flatMap((c) => Object.values(c.props));
  const keyOf = (p) => `${p.control}.${p.name}`;

  /* ── Evaluation ───────────────────────────────────────────────────────── */

  const vars = new Map();
  let memo = new Map();
  const computing = new Set();

  // As in Power Apps, a variable exists, blank, as soon as some formula Sets it.
  function declaredVars() {
    const names = new Set();
    allProps().forEach((p) => {
      if (p.output) return;
      for (const m of p.formula.matchAll(/\bSet\(\s*([A-Za-z_][A-Za-z0-9_]*)\s*,/g)) names.add(m[1]);
    });
    return names;
  }

  function coerce(v, p) {
    const where = keyOf(p);
    const fail = (needs) => new Fx.FxError(`${where} needs ${needs}, but this formula returns ${Fx.display(v)}.`, 0);
    switch (p.type) {
      case 'Text':
        if (Array.isArray(v) || (v !== null && typeof v === 'object' && !(v instanceof Date) && !(v instanceof Fx.EnumValue))) throw fail('text');
        return Fx.toText(v);
      case 'Number':
        if (typeof v === 'number') return v;
        try { return Fx.toNumber(v); } catch (e) { throw fail('a number'); }
      case 'Boolean':
        if (typeof v !== 'boolean') throw fail('true or false');
        return v;
      case 'Table':
        if (!Array.isArray(v)) throw fail('a table, such as Projects or Filter(Projects, ...)');
        return v;
      case 'Theme': {
        const t = typeof v === 'string' ? v.trim().toLowerCase() : '';
        if (t !== 'dark' && t !== 'light') throw fail('"Dark" or "Light"');
        return themeName(t);
      }
      case 'Algorithm': {
        const a = typeof v === 'string' ? v.trim().toUpperCase() : '';
        if (!ALGORITHMS.includes(a)) throw fail('"SHA-256", "SHA-384" or "SHA-512"');
        return a;
      }
      default:
        return v;
    }
  }

  function read(control, prop, at) {
    const c = CONTROLS[control];
    const p = c.props[prop];
    if (!p) {
      const near = Object.keys(c.props).find((k) => k.toLowerCase() === String(prop).toLowerCase());
      throw new Fx.FxError(`${control} has no property named ${prop}. ${near ? `Did you mean ${near}?` : `It has ${Object.keys(c.props).join(', ')}.`}`, at);
    }
    if (p.output) return p.output();
    if (p.behavior) throw new Fx.FxError(`${keyOf(p)} is a behavior property: it runs, it doesn't hold a value.`, at);
    const key = keyOf(p);
    if (memo.has(key)) return memo.get(key);
    if (computing.has(key)) throw new Fx.FxError(`Circular reference: ${key} ends up depending on itself.`, at);
    computing.add(key);
    try {
      if (!p.ast) p.ast = Fx.parse(p.formula);
      const value = coerce(Fx.evaluate(p.ast, env(false)), p);
      memo.set(key, value);
      return value;
    } finally {
      computing.delete(key);
    }
  }

  function env(behavior) {
    return {
      behavior,
      resolve(name) {
        if (hasOwn(CONTROLS, name)) return new Fx.ControlRef(name);
        if (name === 'Projects') return Projects.map((row) => ({ ...row }));
        if (hasOwn(SCREENS, name)) return new Fx.ScreenRef(name);
        if (name === 'Ancorhash') return Ancorhash;
        if (vars.has(name)) return vars.get(name);
        if (declaredVars().has(name)) return null;
        return undefined;
      },
      names: () => [...Object.keys(CONTROLS), 'Projects', ...Object.keys(SCREENS), 'Ancorhash', ...vars.keys(), ...declaredVars()],
      getProp: read,
      setVar(name, value, at) {
        if (hasOwn(CONTROLS, name) || hasOwn(SCREENS, name) || name === 'Projects' || name === 'Ancorhash') {
          throw new Fx.FxError(`'${name}' already names something in the app, so it can't be a variable.`, at);
        }
        vars.set(name, value);
      },
      navigate: (screen) => site.goTo(SCREENS[screen]),
      launch(url, at) {
        if (/^mailto:/i.test(url)) { window.location.href = url; return; }
        if (!/^https:\/\//i.test(url)) throw new Fx.FxError('Launch opens https:// and mailto: addresses only.', at);
        window.open(url, '_blank', 'noopener');
      },
      notify: (message, type) => notify(message, type),
      copy(text) {
        site.copyText(text).then((ok) => { if (!ok) notify('This browser blocked the clipboard.', 'Error'); });
      },
      reset: (control) => resetControl(control),
    };
  }

  /* ── The hash control ─────────────────────────────────────────────────── */

  const published = site.sha256js(site.encoder.encode(mottoText));
  let digest = { input: mottoText, algorithm: 'SHA-256', hex: published };
  let shown = published;
  let hashJob = 0;
  let chained = 0;

  const proofStatus = document.createElement('span');
  $('.proof-note', proof).append(' ', proofStatus);

  // SHA-256 is computed on the spot; the longer ones arrive a moment later.
  function digestNow() {
    let input;
    let algorithm;
    try {
      input = read('hshMotto', 'Input');
      algorithm = read('hshMotto', 'Algorithm');
    } catch (e) {
      return digest.hex;
    }
    if (algorithm === 'SHA-256' && (digest.input !== input || digest.algorithm !== algorithm)) {
      digest = { input, algorithm, hex: site.sha256js(site.encoder.encode(input)) };
    }
    return digest.hex;
  }

  async function subtleHex(algorithm, text) {
    const buffer = await window.crypto.subtle.digest(algorithm, site.encoder.encode(text));
    return Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, '0')).join('');
  }

  const readsDigest = () => allProps().some((p) => !p.output && p.formula.includes('hshMotto.Digest'));

  async function updateHash() {
    let input;
    let algorithm;
    try {
      input = read('hshMotto', 'Input');
      algorithm = read('hshMotto', 'Algorithm');
    } catch (e) {
      return; // the error is in the formula bar
    }
    const job = ++hashJob;
    let hex;
    if (algorithm === 'SHA-256') {
      hex = site.sha256js(site.encoder.encode(input));
    } else {
      try {
        hex = await subtleHex(algorithm, input);
      } catch (e) {
        notify(`${algorithm} needs a secure (https) page in this browser.`, 'Error');
        return;
      }
    }
    if (job !== hashJob) return;
    const changed = hex !== digest.hex;
    digest = { input, algorithm, hex };
    if (hex !== shown) {
      shown = hex;
      site.settleDigest(digestEl, hex);
    }
    proofAlg.textContent = algorithm;
    proofStatus.textContent = algorithm === 'SHA-256' && hex === published
      ? 'Same as the published digest.'
      : `It no longer matches the published SHA-256, which starts ${published.slice(0, 8)}.`;
    // A formula that reads the digest gets the new one; a loop stops after three rounds.
    if (changed && algorithm !== 'SHA-256' && readsDigest() && chained < 3) {
      chained += 1;
      refresh();
    }
  }

  /* ── Applying formulas to the page ────────────────────────────────────── */

  let applying = false;

  function refresh() {
    memo = new Map();
    applying = true;
    try {
      allProps().forEach((p) => {
        if (p.output || p.behavior || !p.apply) return;
        let value;
        try {
          value = read(p.control, p.name);
          p.error = null;
        } catch (e) {
          p.error = e.message;
          return; // the page keeps the last state that worked
        }
        if (p.formula === p.default) {
          if (p.applied) { p.restore(); p.applied = false; }
        } else {
          p.apply(value);
          p.applied = true;
        }
      });
    } finally {
      applying = false;
    }
    updateHash();
    if (isOpen) {
      syncInput();
      renderResult();
      placeTag();
    }
  }

  function run(control, prop) {
    const p = CONTROLS[control].props[prop];
    try {
      if (!p.ast) p.ast = Fx.parse(p.formula);
      Fx.evaluate(p.ast, env(true));
    } catch (e) {
      notify(`${keyOf(p)}: ${e.message}`, 'Error');
    } finally {
      chained = 0;
      refresh();
    }
  }

  function resetControl(name) {
    Object.values(CONTROLS[name].props).forEach((p) => {
      if (p.output) return;
      p.formula = p.default;
      p.ast = null;
      p.error = null;
    });
  }

  function resetApp() {
    Object.keys(CONTROLS).forEach(resetControl);
    vars.clear();
    chained = 0;
    applying = true;
    try { site.setFilter('all', true); } finally { applying = false; }
    dirty = false;
    refresh();
    notify('App reset: every property is back to its original formula.', 'Success');
  }

  const customized = () => vars.size > 0 || allProps().some((p) => !p.output && p.formula !== p.default);

  // The page tells the Studio when a visitor uses the ordinary controls.
  site.hooks.filter = (area) => {
    if (applying) return;
    const p = CONTROLS.galProjects.props.Items;
    p.formula = CHIP_FORMULAS[area] || 'Projects';
    p.ast = null;
    refresh();
  };
  site.hooks.theme = (next) => {
    const p = CONTROLS.App.props.Theme;
    p.formula = quote(themeName(next));
    p.ast = null;
    refresh();
  };

  /* ── Notify ───────────────────────────────────────────────────────────── */

  const toast = document.createElement('p');
  toast.className = 'toast';
  toast.hidden = true;
  toast.setAttribute('aria-hidden', 'true'); // announced through the page's live region
  document.body.append(toast);
  let toastTimer;

  function notify(message, type = 'Information') {
    const prefix = type === 'Error' ? 'Error: ' : (type === 'Warning' ? 'Warning: ' : '');
    toast.dataset.type = type;
    toast.textContent = prefix + message;
    toast.hidden = false;
    site.announce(prefix + message);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.hidden = true; }, 4500);
  }

  /* ── The formula bar ──────────────────────────────────────────────────── */

  const bar = document.createElement('div');
  bar.className = 'studio';
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', 'Studio');
  bar.innerHTML = `
    <div class="wrap studio-bar">
      <div class="studio-pick">
        <label class="vh" for="studio-control">Control</label>
        <select id="studio-control"></select>
        <label class="vh" for="studio-prop">Property</label>
        <select id="studio-prop"></select>
      </div>
      <span class="fx-glyph" aria-hidden="true">fx</span>
      <div class="studio-input">
        <input type="text" id="studio-formula" class="studio-formula" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="studio-suggest" spellcheck="false" autocomplete="off" autocapitalize="off" aria-describedby="studio-result">
        <ul class="studio-suggest" id="studio-suggest" role="listbox" aria-label="Suggestions" hidden></ul>
      </div>
      <div class="studio-actions">
        <button type="button" class="btn btn-small btn-solid" id="studio-apply">Apply</button>
        <button type="button" class="btn btn-small btn-solid" id="studio-run">Run</button>
        <button type="button" class="btn btn-small" id="studio-reset">Reset app</button>
        <button type="button" class="btn btn-small" id="studio-close">Close Studio</button>
      </div>
    </div>
    <div class="wrap studio-foot">
      <p class="studio-result" id="studio-result" role="status"></p>
      <div class="studio-try" id="studio-try" role="group" aria-label="Example formulas"></div>
    </div>`;

  const controlSelect = $('#studio-control', bar);
  const propSelect = $('#studio-prop', bar);
  const input = $('#studio-formula', bar);
  const result = $('#studio-result', bar);
  const tryBox = $('#studio-try', bar);
  const applyButton = $('#studio-apply', bar);
  const runButton = $('#studio-run', bar);
  const suggestList = $('#studio-suggest', bar);

  const KIND_NAMES = { label: 'label', hash: 'hash', gallery: 'gallery', button: 'button', app: 'the app' };
  Object.values(CONTROLS).forEach((c) => {
    const option = document.createElement('option');
    option.value = c.name;
    option.textContent = `${c.name} (${KIND_NAMES[c.kind]})`;
    controlSelect.append(option);
  });

  const tag = document.createElement('span');
  tag.className = 'studio-tag';
  tag.hidden = true;
  tag.setAttribute('aria-hidden', 'true');
  document.body.append(tag);

  let isOpen = false;
  let current = { control: 'lblMotto', prop: 'Text' };
  let dirty = false;
  let hint = '';
  const currentProp = () => CONTROLS[current.control].props[current.prop];

  function fillProps() {
    propSelect.textContent = '';
    Object.values(CONTROLS[current.control].props).forEach((p) => {
      const option = document.createElement('option');
      option.value = p.name;
      option.textContent = p.output ? `${p.name} (read-only)` : p.name;
      propSelect.append(option);
    });
    propSelect.value = current.prop;
  }

  function syncInput() {
    if (dirty) return;
    const p = currentProp();
    input.value = p.output ? Fx.display(p.output()) : p.formula;
    input.removeAttribute('aria-invalid');
  }

  function renderResult(message, state) {
    const p = currentProp();
    const key = keyOf(p);
    let text;
    let st = state || 'ok';
    if (message) {
      text = message;
    } else if (hint) {
      text = hint;
    } else if (p.output) {
      text = `${key} is read-only here: ${p.about}. Now ${Fx.display(p.output())}.`;
    } else if (p.behavior) {
      text = `${key} runs when the button is selected. Press Run, or Alt+click the button.`;
    } else if (p.error) {
      text = `Error: ${p.error}`;
      st = 'error';
    } else {
      try {
        text = `${key} = ${Fx.display(read(p.control, p.name))}`;
      } catch (e) {
        text = `Error: ${e.message}`;
        st = 'error';
      }
    }
    result.textContent = text;
    result.dataset.state = st;
  }

  function renderExamples() {
    const p = currentProp();
    tryBox.textContent = '';
    (p.examples || []).forEach((example) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip';
      chip.textContent = example;
      chip.setAttribute('aria-label', `Try ${example}`);
      chip.addEventListener('click', () => {
        input.value = example;
        dirty = true;
        apply();
      });
      tryBox.append(chip);
    });
    tryBox.hidden = !(p.examples || []).length;
  }

  function renderBar() {
    closeSuggest();
    const p = currentProp();
    controlSelect.value = current.control;
    propSelect.value = current.prop;
    input.readOnly = Boolean(p.output);
    input.setAttribute('aria-label', `Formula for ${keyOf(p)}`);
    applyButton.hidden = Boolean(p.output);
    runButton.hidden = !p.behavior;
    dirty = false;
    syncInput();
    renderResult();
    renderExamples();
  }

  function select(controlName, propName) {
    const c = CONTROLS[controlName];
    const keepProp = controlName === current.control ? current.prop : null;
    const fallback = Object.keys(c.props)[0];
    current = { control: controlName, prop: [propName, keepProp, fallback].find((k) => k && c.props[k]) };
    hint = '';
    $$('[data-studio-selected]').forEach((el) => el.removeAttribute('data-studio-selected'));
    if (c.el && isOpen) c.el.setAttribute('data-studio-selected', '');
    fillProps();
    renderBar();
    placeTag();
  }

  function showError(message, at) {
    input.setAttribute('aria-invalid', 'true');
    renderResult(`Error: ${message}`, 'error');
    if (typeof at === 'number' && document.activeElement === input) input.setSelectionRange(at, at);
  }

  function apply() {
    const p = currentProp();
    if (p.output) return;
    const candidate = input.value.trim();
    hint = '';
    if (!candidate) { showError('The formula is empty. Write one, or pick an example.'); return; }
    let ast;
    try {
      ast = Fx.parse(candidate);
    } catch (e) {
      showError(e.message, e.at);
      return;
    }
    const before = { formula: p.formula, ast: p.ast };
    p.formula = candidate;
    p.ast = ast;
    if (!p.behavior) {
      memo = new Map();
      try {
        read(p.control, p.name);
      } catch (e) {
        p.formula = before.formula;
        p.ast = before.ast;
        memo = new Map();
        showError(e.message, e.at);
        return;
      }
    }
    chained = 0;
    dirty = false;
    refresh();
    if (p.behavior) renderResult(`Saved. ${keyOf(p)} runs when the button is selected. Press Run, or Alt+click the button.`);
  }

  function placeTag() {
    const c = CONTROLS[current.control];
    if (!isOpen || !c.el || c.el.hidden) { tag.hidden = true; return; }
    const r = c.el.getBoundingClientRect();
    const top = header.getBoundingClientRect().bottom;
    if (r.bottom < top + 8 || r.top > window.innerHeight) { tag.hidden = true; return; }
    tag.textContent = c.name;
    tag.hidden = false;
    // On the dashed outline, like the legend of a fieldset.
    tag.style.left = `${Math.max(8, r.left + 4)}px`;
    tag.style.top = `${Math.max(top + 4, r.top - 7 - tag.offsetHeight / 2)}px`;
  }

  controlSelect.addEventListener('change', () => select(controlSelect.value, null));
  propSelect.addEventListener('change', () => select(current.control, propSelect.value));
  applyButton.addEventListener('click', apply);
  runButton.addEventListener('click', () => run(current.control, current.prop));
  $('#studio-reset', bar).addEventListener('click', resetApp);
  $('#studio-close', bar).addEventListener('click', () => close());

  /* ── Suggestions while typing, like IntelliSense ──────────────────────── */

  // Signature and one line per function. The third item marks behaviour
  // functions, which are only offered where they can run (OnSelect).
  const DOCS = {
    If: ['If(condition, result, [condition2, result2, …], [else])', 'the result of the first condition that is true'],
    Switch: ['Switch(value, match, result, [match2, result2, …], [default])', 'the result for the first match of the value'],
    And: ['And(logical, logical, …)', 'true if every argument is true; also a && b'],
    Or: ['Or(logical, logical, …)', 'true if any argument is true; also a || b'],
    Not: ['Not(logical)', 'the opposite; also !a'],
    IsBlank: ['IsBlank(value)', 'true if the value is blank or empty text'],
    IsEmpty: ['IsEmpty(table)', 'true if the table has no rows'],
    Blank: ['Blank()', 'a blank value'],
    Coalesce: ['Coalesce(value, value, …)', 'the first value that isn\'t blank'],
    Upper: ['Upper(text)', 'the text in capitals'],
    Lower: ['Lower(text)', 'the text in lower case'],
    Proper: ['Proper(text)', 'each word with a capital first letter'],
    Len: ['Len(text)', 'the number of characters'],
    Left: ['Left(text, count)', 'the first characters'],
    Right: ['Right(text, count)', 'the last characters'],
    Mid: ['Mid(text, start, [count])', 'characters from a position, counting from 1'],
    Trim: ['Trim(text)', 'the text without extra spaces'],
    Substitute: ['Substitute(text, old, new)', 'the text with every old replaced by new'],
    Concatenate: ['Concatenate(text, text, …)', 'the texts joined; also a & b'],
    StartsWith: ['StartsWith(text, start)', 'true if the text starts that way, in any case'],
    EndsWith: ['EndsWith(text, end)', 'true if the text ends that way, in any case'],
    Find: ['Find(find, within, [start])', 'where the text appears, counting from 1, or blank'],
    Text: ['Text(value, [format])', 'a number or date as text, like Text(Now(), "hh:mm")'],
    Value: ['Value(text)', 'the number written in a text'],
    Abs: ['Abs(number)', 'the number without its sign'],
    Round: ['Round(number, digits)', 'the number rounded'],
    RoundUp: ['RoundUp(number, digits)', 'the number rounded up'],
    RoundDown: ['RoundDown(number, digits)', 'the number rounded down'],
    Mod: ['Mod(number, divisor)', 'the remainder of a division'],
    Sqrt: ['Sqrt(number)', 'the square root'],
    Power: ['Power(base, exponent)', 'a number raised to a power; also a ^ b'],
    Max: ['Max(number, number, …)', 'the largest number'],
    Min: ['Min(number, number, …)', 'the smallest number'],
    Rand: ['Rand()', 'a random number from 0 to 1'],
    RandBetween: ['RandBetween(low, high)', 'a random whole number in the range'],
    Now: ['Now()', 'the current date and time'],
    Today: ['Today()', 'today\'s date'],
    Year: ['Year(date)', 'the year'],
    Month: ['Month(date)', 'the month, 1 to 12'],
    Day: ['Day(date)', 'the day of the month'],
    Hour: ['Hour(date)', 'the hour, 0 to 23'],
    Minute: ['Minute(date)', 'the minute'],
    Second: ['Second(date)', 'the second'],
    Weekday: ['Weekday(date)', 'the day of the week, 1 for Sunday'],
    CountRows: ['CountRows(table)', 'the number of rows'],
    First: ['First(table)', 'the first row'],
    Last: ['Last(table)', 'the last row'],
    FirstN: ['FirstN(table, [count])', 'the first rows'],
    LastN: ['LastN(table, [count])', 'the last rows'],
    Filter: ['Filter(table, condition, …)', 'the rows where every condition is true'],
    CountIf: ['CountIf(table, condition, …)', 'how many rows meet the conditions'],
    LookUp: ['LookUp(table, condition, [result])', 'the first row that meets the condition'],
    Search: ['Search(table, text, "column", …)', 'the rows that contain the text, in any case'],
    Sort: ['Sort(table, formula, [SortOrder])', 'the table sorted by a formula'],
    SortByColumns: ['SortByColumns(table, "column", [SortOrder])', 'the table sorted by a column'],
    Concat: ['Concat(table, formula, [separator])', 'a formula joined across every row'],
    Sum: ['Sum(table, formula)', 'a formula added up across every row'],
    Average: ['Average(table, formula)', 'the average of a formula across every row'],
    Distinct: ['Distinct(table, formula)', 'the different values, in a Value column'],
    ShowColumns: ['ShowColumns(table, "column", …)', 'the table with only those columns'],
    Set: ['Set(variable, value)', 'sets a global variable', true],
    Navigate: ['Navigate(screen)', 'goes to a section of the page', true],
    Launch: ['Launch(address)', 'opens an https:// or mailto: address', true],
    Notify: ['Notify(message, [NotificationType])', 'shows a message at the bottom of the screen', true],
    Copy: ['Copy(text)', 'copies the text to the clipboard', true],
    Reset: ['Reset(control)', 'puts a control\'s properties back', true],
    'Ancorhash.Status': ['Ancorhash.Status()', 'whether the Ancorhash service is online'],
    'Ancorhash.Verify': ['Ancorhash.Verify(digest)', 'looks the digest up on chain; not connected until ancorhash.io is online'],
  };

  const COLUMNS = Object.keys(Projects[0]);
  const ENUM_VALUES = {
    SortOrder: ['Ascending', 'Descending'],
    NotificationType: ['Information', 'Success', 'Warning', 'Error'],
  };
  const TYPE_NAMES = { Text: 'text', Number: 'number', Boolean: 'true or false', Table: 'table', Theme: '"Dark" or "Light"', Algorithm: '"SHA-256", "SHA-384" or "SHA-512"' };

  function memberItems(owner, text) {
    if (!owner) return [];
    if (hasOwn(CONTROLS, owner)) {
      // Behaviour properties run; they have no value to read.
      return Object.values(CONTROLS[owner].props).filter((p) => !p.behavior).map((p, rank) => ({
        name: p.name,
        insert: p.name,
        detail: p.output ? 'read-only' : TYPE_NAMES[p.type],
        rank,
      }));
    }
    if (hasOwn(ENUM_VALUES, owner)) return ENUM_VALUES[owner].map((v, rank) => ({ name: v, insert: v, detail: owner, rank }));
    if (owner === 'Ancorhash') {
      return [
        { name: 'Status', insert: 'Status()', detail: DOCS['Ancorhash.Status'][0], rank: 0 },
        { name: 'Verify', insert: 'Verify(', detail: DOCS['Ancorhash.Verify'][0], rank: 1 },
      ];
    }
    if (owner === 'ThisRecord' || owner === ')' || /\bProjects\b/.test(text)) {
      return COLUMNS.map((c, rank) => ({ name: c, insert: c, detail: 'column of Projects', rank }));
    }
    return [];
  }

  function globalItems(text, behavior) {
    const items = [];
    const add = (name, insert, detail, rank) => items.push({ name, insert, detail, rank });
    Object.values(CONTROLS).forEach((c) => add(c.name, c.name, `${KIND_NAMES[c.kind]}${c.kind === 'app' ? '' : ' control'}`, 0));
    if (/\bProjects\b/.test(text)) COLUMNS.forEach((c) => add(c, c, 'column of Projects', 1));
    new Set([...vars.keys(), ...declaredVars()]).forEach((v) => add(v, v, 'variable', 2));
    add('Projects', 'Projects', `table, ${Projects.length} rows`, 3);
    Object.entries(DOCS).forEach(([name, [signature, , isBehavior]]) => {
      if (name.includes('.') || (isBehavior && !behavior)) return;
      add(name, `${name}(`, signature, 4);
    });
    Object.keys(SCREENS).forEach((s) => add(s, s, 'screen', 5));
    add('Ancorhash', 'Ancorhash', 'connector', 6);
    Object.keys(ENUM_VALUES).forEach((e) => add(e, e, 'enum', 7));
    add('true', 'true', 'Boolean', 3);
    add('false', 'false', 'Boolean', 3);
    return items;
  }

  // Quotes come in pairs, doubled ones included, so an odd count means "in a string".
  const inString = (before) => ((before.match(/"/g) || []).length % 2) === 1;

  const sug = { items: [], active: 0, start: 0, end: 0 };

  function closeSuggest() {
    suggestList.hidden = true;
    suggestList.textContent = '';
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    sug.items = [];
  }

  function markActive() {
    $$('[role="option"]', suggestList).forEach((option, i) => {
      option.setAttribute('aria-selected', String(i === sug.active));
      if (i !== sug.active) return;
      input.setAttribute('aria-activedescendant', option.id);
      // Keep it in view inside the list, without scrolling the page.
      const top = option.offsetTop;
      const bottom = top + option.offsetHeight;
      if (top < suggestList.scrollTop) suggestList.scrollTop = top;
      else if (bottom > suggestList.scrollTop + suggestList.clientHeight) suggestList.scrollTop = bottom - suggestList.clientHeight;
    });
  }

  function updateSuggest(force) {
    const p = currentProp();
    if (p.output) { closeSuggest(); return; }
    const text = input.value;
    const caret = input.selectionStart;
    const before = text.slice(0, caret);
    if (inString(before)) { closeSuggest(); return; }
    const prefix = /[A-Za-z_][A-Za-z0-9_]*$/.exec(before)?.[0] || '';
    const start = caret - prefix.length;
    const end = caret + (/^[A-Za-z0-9_]*/.exec(text.slice(caret))?.[0].length || 0);
    let items;
    if (text[start - 1] === '.') {
      const owner = /([A-Za-z_][A-Za-z0-9_]*)\.$/.exec(text.slice(0, start))?.[1] || (text[start - 2] === ')' ? ')' : '');
      items = memberItems(owner, text);
    } else if (prefix || force) {
      items = globalItems(text, Boolean(p.behavior));
    } else {
      closeSuggest();
      return;
    }
    // A word that is already complete needs no list, so Enter still applies.
    if (!force && prefix && items.some((item) => item.name === prefix)) { closeSuggest(); return; }
    const low = prefix.toLowerCase();
    const ranked = items
      .map((item) => {
        const name = item.name.toLowerCase();
        return { item, score: name.startsWith(low) ? 0 : (name.includes(low) ? 1 : 2) };
      })
      .filter((x) => x.score < 2)
      .sort((a, b) => a.score - b.score || a.item.rank - b.item.rank || a.item.name.localeCompare(b.item.name))
      .slice(0, 9)
      .map((x) => x.item);
    if (!ranked.length) { closeSuggest(); return; }

    Object.assign(sug, { items: ranked, active: 0, start, end });
    suggestList.textContent = '';
    ranked.forEach((item, i) => {
      const option = document.createElement('li');
      option.id = `studio-suggestion-${i}`;
      option.setAttribute('role', 'option');
      const name = document.createElement('span');
      name.className = 'suggest-name';
      name.textContent = item.name;
      const detail = document.createElement('span');
      detail.className = 'suggest-detail';
      detail.textContent = item.detail;
      option.append(name, detail);
      option.addEventListener('mousedown', (event) => {
        event.preventDefault(); // keep the focus in the formula
        accept(i);
      });
      suggestList.append(option);
    });
    suggestList.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    markActive();
  }

  function accept(index) {
    const item = sug.items[index];
    if (!item) return;
    const text = input.value;
    input.value = text.slice(0, sug.start) + item.insert + text.slice(sug.end);
    const caret = sug.start + item.insert.length;
    input.setSelectionRange(caret, caret);
    closeSuggest();
    dirty = true;
    hint = '';
    checkSoon();
  }

  // The innermost function call around the caret, and which argument it is on.
  function callAt(before) {
    const stack = [];
    let i = 0;
    while (i < before.length) {
      const c = before[i];
      if (c === '"') {
        const j = before.indexOf('"', i + 1);
        if (j < 0) break;
        i = j + 1;
      } else if (/[A-Za-z_]/.test(c)) {
        let j = i;
        while (j < before.length && /[A-Za-z0-9_]/.test(before[j])) j += 1;
        let k = j;
        while (before[k] === ' ') k += 1;
        if (before[k] === '(') {
          const word = before.slice(i, j);
          stack.push({ name: before.slice(0, i).endsWith('Ancorhash.') ? `Ancorhash.${word}` : word, arg: 0 });
          i = k + 1;
        } else {
          i = j;
        }
      } else {
        if (c === '(') stack.push({ name: null, arg: 0 });
        else if (c === ')') stack.pop();
        else if (c === ',' && stack.length) stack[stack.length - 1].arg += 1;
        i += 1;
      }
    }
    for (let s = stack.length - 1; s >= 0; s -= 1) {
      const name = stack[s].name && Object.keys(DOCS).find((k) => k.toLowerCase() === stack[s].name.toLowerCase());
      if (name) return { name, arg: stack[s].arg };
    }
    return null;
  }

  // Parameters split at the top level: "[condition2, result2, …]" stays one.
  function splitParams(list) {
    const params = [];
    let depth = 0;
    let from = 0;
    for (let i = 0; i < list.length; i += 1) {
      if (list[i] === '[') depth += 1;
      else if (list[i] === ']') depth -= 1;
      else if (list[i] === ',' && depth === 0) {
        params.push(list.slice(from, i).trim());
        from = i + 1;
      }
    }
    if (list.trim()) params.push(list.slice(from).trim());
    return params;
  }

  // "Filter(table, condition, …): the rows where …", with the current argument in bold.
  function showSignature(call) {
    const [signature, about] = DOCS[call.name];
    const open = signature.indexOf('(');
    const params = splitParams(signature.slice(open + 1, -1));
    // Arguments past a repeat ("…") stay on the parameter that repeats.
    const repeat = params.findIndex((param) => param.includes('…'));
    let index = Math.min(call.arg, params.length - 1);
    if (repeat >= 0 && call.arg >= repeat) index = params[repeat] === '…' ? repeat - 1 : repeat;
    result.textContent = '';
    result.dataset.state = 'ok';
    const sig = document.createElement('code');
    sig.append(`${signature.slice(0, open)}(`);
    params.forEach((param, i) => {
      if (i) sig.append(', ');
      if (i === index) {
        const strong = document.createElement('strong');
        strong.textContent = param;
        sig.append(strong);
      } else {
        sig.append(param);
      }
    });
    sig.append(')');
    result.append(sig, `: ${about}.`);
    input.removeAttribute('aria-invalid');
  }

  let checkTimer;
  function checkSoon() {
    clearTimeout(checkTimer);
    checkTimer = setTimeout(() => {
      const call = callAt(input.value.slice(0, input.selectionStart));
      if (call) { showSignature(call); return; }
      try {
        Fx.parse(input.value);
        input.removeAttribute('aria-invalid');
        renderResult('Press Enter to apply, Esc to undo.');
      } catch (e) {
        showError(e.message);
      }
    }, 250);
  }

  input.addEventListener('input', () => {
    dirty = true;
    hint = '';
    updateSuggest(false);
    checkSoon();
  });

  input.addEventListener('keydown', (event) => {
    const open = !suggestList.hidden && sug.items.length;
    if (open && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      sug.active = (sug.active + step + sug.items.length) % sug.items.length;
      markActive();
    } else if (open && (event.key === 'Enter' || event.key === 'Tab')) {
      event.preventDefault();
      accept(sug.active);
    } else if (open && event.key === 'Escape') {
      event.preventDefault();
      closeSuggest();
    } else if (event.key === ' ' && event.ctrlKey) {
      event.preventDefault(); // Ctrl+Space lists everything that fits here
      updateSuggest(true);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      clearTimeout(checkTimer);
      apply();
    } else if (event.key === 'Escape' && dirty) {
      event.preventDefault();
      clearTimeout(checkTimer);
      dirty = false;
      syncInput();
      renderResult();
    }
  });

  // Moving the caret by hand closes the list; the signature follows it.
  input.addEventListener('keyup', (event) => {
    if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
      closeSuggest();
      if (dirty) checkSoon();
    }
  });
  input.addEventListener('click', () => { closeSuggest(); if (dirty) checkSoon(); });
  input.addEventListener('blur', () => setTimeout(closeSuggest, 100));

  // In Studio a click selects a control, as in Power Apps. Alt+click, or the
  // keyboard, uses the control instead.
  document.addEventListener('click', (event) => {
    if (!isOpen || event.altKey || event.button !== 0 || event.detail === 0) return;
    const target = event.target.closest('[data-studio-name]');
    if (!target) return;
    event.preventDefault();
    event.stopPropagation();
    select(target.dataset.studioName, null);
  }, true);

  heroEmail.addEventListener('click', (event) => {
    const p = CONTROLS.btnEmail.props.OnSelect;
    if (!isOpen && p.formula === p.default) return; // the plain link does the job
    event.preventDefault();
    run('btnEmail', 'OnSelect');
  });

  let frame = 0;
  window.addEventListener('scroll', () => {
    if (!isOpen || frame) return;
    frame = requestAnimationFrame(() => { frame = 0; placeTag(); });
  }, { passive: true });

  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { if (isOpen || customized()) refresh(); }, 150);
  });

  /* ── Open and close ───────────────────────────────────────────────────── */

  function open() {
    if (isOpen) return;
    isOpen = true;
    root.classList.add('studio-on');
    header.append(bar);
    Object.values(CONTROLS).forEach((c) => { if (c.el) c.el.setAttribute('data-studio-name', c.name); });
    site.studioButton.setAttribute('aria-pressed', 'true');
    select(current.control, current.prop);
    hint = 'Pick a control and a property, or click the title, the digest, the projects or the Email button. Type for suggestions (Ctrl+Space lists them all); Enter applies, Esc undoes.';
    renderResult();
    refresh();
    input.focus({ preventScroll: true });
    site.announce('Studio open.');
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    root.classList.remove('studio-on');
    closeSuggest();
    bar.remove();
    tag.hidden = true;
    $$('[data-studio-name]').forEach((el) => {
      el.removeAttribute('data-studio-name');
      el.removeAttribute('data-studio-selected');
    });
    site.studioButton.setAttribute('aria-pressed', 'false');
    if (location.hash === '#studio') {
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* sandboxed: fine */ }
    }
    if (customized()) notify('Studio closed. Your changes stay until you reset the app or reload the page.');
    else site.announce('Studio closed.');
  }

  window.Studio = {
    open,
    close,
    toggle: () => (isOpen ? close() : open()),
    isOpen: () => isOpen,
  };
})();
