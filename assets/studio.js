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
      <input type="text" id="studio-formula" class="studio-formula" spellcheck="false" autocomplete="off" autocapitalize="off" aria-describedby="studio-result">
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

  let checkTimer;
  input.addEventListener('input', () => {
    dirty = true;
    hint = '';
    clearTimeout(checkTimer);
    checkTimer = setTimeout(() => {
      try {
        Fx.parse(input.value);
        input.removeAttribute('aria-invalid');
        renderResult('Press Enter to apply, Esc to undo.');
      } catch (e) {
        showError(e.message);
      }
    }, 350);
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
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
    hint = 'Pick a control and a property, or click the title, the digest, the projects or the Email button. Enter applies a formula, Esc undoes it.';
    renderResult();
    refresh();
    input.focus({ preventScroll: true });
    site.announce('Studio open.');
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    root.classList.remove('studio-on');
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
