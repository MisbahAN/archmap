// ────────────────────────────────────────────────────────────────
// archmap — client-side template runtime
// ────────────────────────────────────────────────────────────────

(() => {
  // ── theme ───────────────────────────────────────────────────────
  const THEME_KEY = 'archmap:theme';
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const savedTheme = localStorage.getItem(THEME_KEY);
  let theme = savedTheme || (prefersDark ? 'dark' : 'light');
  const applyTheme = (t) => {
    document.documentElement.dataset.theme = t;
    const sun = document.querySelector('[data-icon="sun"]');
    const moon = document.querySelector('[data-icon="moon"]');
    if (sun && moon) {
      sun.style.display = t === 'dark' ? 'block' : 'none';
      moon.style.display = t === 'dark' ? 'none' : 'block';
    }
  };
  applyTheme(theme);

  const getMermaidTheme = () => {
    const t = document.documentElement.dataset.theme;
    const dark = t === 'dark';
    return {
      startOnLoad: false,
      theme: 'base',
      fontFamily: '"JetBrains Mono", ui-monospace, monospace',
      securityLevel: 'strict',
      flowchart: { curve: 'basis', padding: 18, nodeSpacing: 44, rankSpacing: 60, useMaxWidth: true },
      sequence:  { actorMargin: 56, messageMargin: 42, mirrorActors: false, useMaxWidth: true, wrap: true },
      er:        { useMaxWidth: true, diagramPadding: 14, layoutDirection: 'LR' },
      themeVariables: dark ? {
        background: '#0e0e10',
        primaryColor: '#17171b',
        primaryTextColor: '#e8e8ea',
        primaryBorderColor: '#2a2a30',
        secondaryColor: '#131317',
        tertiaryColor: '#0e0e10',
        lineColor: '#3a3a42',
        textColor: '#e8e8ea',
        mainBkg: '#17171b',
        nodeBorder: '#2a2a30',
        clusterBkg: 'rgba(255,255,255,0.02)',
        clusterBorder: '#2a2a30',
        titleColor: '#e8e8ea',
        edgeLabelBackground: '#131317',
        actorBkg: '#17171b', actorBorder: '#2a2a30',
        actorTextColor: '#e8e8ea', actorLineColor: '#3a3a42',
        signalColor: '#c0c0c6', signalTextColor: '#a0a0a8',
        labelBoxBkgColor: '#131317', labelBoxBorderColor: '#2a2a30',
        labelTextColor: '#e8e8ea', loopTextColor: '#a0a0a8',
        noteBkgColor: '#1a1a20', noteBorderColor: '#2a2a30', noteTextColor: '#e8e8ea',
        sequenceNumberColor: '#0e0e10',
        attributeBackgroundColorOdd: '#17171b',
        attributeBackgroundColorEven: '#131317',
        rowOdd: '#17171b',
        rowEven: '#131317',
      } : {
        background: '#faf9f6',
        primaryColor: '#ffffff',
        primaryTextColor: '#1a1a1c',
        primaryBorderColor: '#e5e3dd',
        secondaryColor: '#f5f4ef',
        tertiaryColor: '#faf9f6',
        lineColor: '#b8b5ac',
        textColor: '#1a1a1c',
        mainBkg: '#ffffff',
        nodeBorder: '#d8d5cc',
        clusterBkg: 'rgba(0,0,0,0.015)',
        clusterBorder: '#d8d5cc',
        titleColor: '#1a1a1c',
        edgeLabelBackground: '#faf9f6',
        actorBkg: '#ffffff', actorBorder: '#d8d5cc',
        actorTextColor: '#1a1a1c', actorLineColor: '#b8b5ac',
        signalColor: '#3a3a40', signalTextColor: '#58585f',
        labelBoxBkgColor: '#f5f4ef', labelBoxBorderColor: '#d8d5cc',
        labelTextColor: '#1a1a1c', loopTextColor: '#58585f',
        noteBkgColor: '#f5f4ef', noteBorderColor: '#d8d5cc', noteTextColor: '#1a1a1c',
        sequenceNumberColor: '#ffffff',
        attributeBackgroundColorOdd: '#ffffff',
        attributeBackgroundColorEven: '#f5f4ef',
        rowOdd: '#ffffff',
        rowEven: '#f5f4ef',
      }
    };
  };

  const initMermaid = () => mermaid.initialize(getMermaidTheme());
  initMermaid();

  // ── toast ───────────────────────────────────────────────────────
  const toastEl = document.getElementById('toast');
  let toastT;
  const toast = (msg) => {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastT);
    toastT = setTimeout(() => toastEl.classList.remove('show'), 1600);
  };

  // ── data (from JSON placeholders) ──────────────────────────────
  const readJSON = (id, fallback) => {
    const el = document.getElementById(id);
    if (!el) return fallback;
    try { return JSON.parse(el.textContent.trim()); } catch(e) { return fallback; }
  };
  const DATA = {
    dataFlows: readJSON('__data_flows', []),
    apiRoutes: readJSON('__api_routes', []),
    diagrams: readJSON('__diagrams', {}),
    files: readJSON('__files', []),
    entities: readJSON('__entities', []),
    deps: readJSON('__deps', []),
  };

  // ── diagram rendering + pan/zoom ───────────────────────────────
  const renderedDiagrams = new Map(); // id -> { svg, panZoomInstance }

  const attachPanZoom = (containerId, svgEl) => {
    if (!window.svgPanZoom || !svgEl) return null;
    // remove mermaid's own width/height limits so pan-zoom can control it
    svgEl.removeAttribute('width');
    svgEl.removeAttribute('height');
    svgEl.style.width = '100%';
    svgEl.style.height = '100%';
    svgEl.style.maxWidth = 'none';
    svgEl.style.maxHeight = 'none';
    const inst = svgPanZoom(svgEl, {
      zoomEnabled: true,
      controlIconsEnabled: false,
      fit: true, center: true,
      minZoom: 0.3, maxZoom: 8,
      contain: false,
      mouseWheelZoomEnabled: true,
      dblClickZoomEnabled: true,
    });
    return inst;
  };

  const renderDiagram = async (opts) => {
    const { hostId, code, refId } = opts;
    const host = document.getElementById(hostId);
    if (!host) return;
    host.innerHTML = '';
    const pre = document.createElement('pre');
    pre.className = 'mermaid';
    pre.id = refId;
    pre.textContent = code;
    host.appendChild(pre);
    try {
      await mermaid.run({ nodes: [pre] });
      const svg = host.querySelector('svg');
      const pz = attachPanZoom(hostId, svg);
      renderedDiagrams.set(hostId, { svg, pz, code });
      if (hostId === 'diagram-arch') postProcessArch(svg);
    } catch (e) {
      host.innerHTML = `<div class="empty-state">diagram failed to render</div>`;
      console.warn(e);
    }
  };

  const postProcessArch = (svg) => {
    if (!svg) return;
    const t = document.documentElement.dataset.theme;
    const dark = t === 'dark';
    // very subtle cluster rect tints — barely there
    svg.querySelectorAll('g.cluster rect').forEach((rect) => {
      rect.setAttribute('stroke-dasharray', '3 3');
      rect.setAttribute('stroke-opacity', dark ? '0.4' : '0.55');
      rect.setAttribute('rx', '6'); rect.setAttribute('ry', '6');
    });
  };

  // diagram controls (zoom/fit/reset + copy)
  const bindDiagramControls = (scope) => {
    scope.querySelectorAll('[data-diagram-action]').forEach(btn => {
      btn.addEventListener('click', () => {
        const host = btn.closest('.diagram').querySelector('.diagram-body').id;
        const entry = renderedDiagrams.get(host);
        if (!entry || !entry.pz) return;
        const action = btn.dataset.diagramAction;
        if (action === 'zoom-in') entry.pz.zoomIn();
        if (action === 'zoom-out') entry.pz.zoomOut();
        if (action === 'fit') { entry.pz.resize(); entry.pz.fit(); entry.pz.center(); }
        if (action === 'reset') entry.pz.reset();
      });
    });
    scope.querySelectorAll('[data-copy-mermaid]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const host = btn.closest('.diagram').querySelector('.diagram-body').id;
        const entry = renderedDiagrams.get(host);
        if (!entry) return;
        try { await navigator.clipboard.writeText(entry.code); toast('copied mermaid source'); }
        catch(e) { toast('clipboard unavailable'); }
      });
    });
  };

  // An empty layer shows one sentence, not a blank canvas with a legend.
  document.querySelectorAll('.diagram-body > .empty-state').forEach(note => {
    note.closest('.diagram').replaceWith(note);
  });

  // ── tabs ────────────────────────────────────────────────────────
  const tabs = document.querySelectorAll('.tab');
  const panels = document.querySelectorAll('.panel');
  const activateTab = (key) => {
    tabs.forEach(x => x.classList.toggle('active', x.dataset.tab === key));
    panels.forEach(p => p.classList.toggle('active', p.dataset.panel === key));
    localStorage.setItem('archmap:tab', key);
    // lazy render + refit diagrams on tab entry
    for (const layer of ['arch', 'schema', 'api']) {
      if (key === layer && DATA.diagrams[layer] && !renderedDiagrams.has(`diagram-${layer}`)) {
        renderDiagram({ hostId: `diagram-${layer}`, code: DATA.diagrams[layer], refId: `mmd-${layer}` });
      }
    }
    if (key === 'flow') {
      const sel = document.getElementById('flow-select');
      if (sel && sel.value) renderFlow(sel.value);
    }
    // refit existing
    requestAnimationFrame(() => {
      const entry = renderedDiagrams.get(
        key === 'arch' ? 'diagram-arch' :
        key === 'schema' ? 'diagram-schema' :
        key === 'api' ? 'diagram-api' :
        key === 'flow' ? 'diagram-flow' : null
      );
      if (entry && entry.pz) { entry.pz.resize(); entry.pz.fit(); entry.pz.center(); }
    });
  };
  tabs.forEach(t => t.addEventListener('click', () => activateTab(t.dataset.tab)));

  // ── data flow dropdown ─────────────────────────────────────────
  const FLOW_TITLES = {
    'http-route': 'Request lifecycle',
    'cli-main': 'Command run',
    'lib-main': 'Library entry',
    'queue-consumer': 'Message handling',
    other: 'Call flow',
  };
  const renderFlow = (id) => {
    const flow = DATA.dataFlows.find(f => f.id === id);
    if (!flow) return;
    // update summary
    document.getElementById('flow-summary-title').innerHTML =
      `${FLOW_TITLES[flow.kind] || 'Flow'} for <span class="mono accent">${escapeHTML(flow.label)}</span>`;
    document.getElementById('flow-summary-text').textContent = flow.summary || '';
    const metaEl = document.getElementById('flow-meta');
    metaEl.innerHTML = (flow.meta || []).map(([k, v]) =>
      `<div class="kv"><span class="k">${escapeHTML(k)}</span><span class="v">${escapeHTML(v)}</span></div>`
    ).join('');
    // tear down any existing flow diagram so we re-render
    renderedDiagrams.delete('diagram-flow');
    renderDiagram({ hostId: 'diagram-flow', code: flow.mermaidCode, refId: 'mmd-flow' });
  };

  const initFlowSelect = () => {
    const sel = document.getElementById('flow-select');
    const empty = document.getElementById('flow-empty');
    const wrap = document.getElementById('flow-wrap');
    if (!DATA.dataFlows.length) {
      if (wrap) wrap.style.display = 'none';
      if (empty) empty.style.display = 'block';
      return;
    }
    sel.innerHTML = DATA.dataFlows.map(f =>
      `<option value="${escapeAttr(f.id)}">${escapeHTML(f.label)}</option>`
    ).join('');
    sel.addEventListener('change', () => renderFlow(sel.value));
  };
  initFlowSelect();

  // ── API routes table (search + method filter) ──────────────────
  const methodColors = { GET: 'get', POST: 'post', PATCH: 'patch', PUT: 'put', DELETE: 'delete' };
  const METHOD_ORDER = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD', 'ALL'];
  let apiFilter = { q: '', methods: new Set() };

  const renderApiTable = () => {
    const tbody = document.getElementById('api-tbody');
    const q = apiFilter.q.toLowerCase();
    const rows = DATA.apiRoutes.filter(r => {
      if (apiFilter.methods.size && !apiFilter.methods.has(r.method)) return false;
      if (!q) return true;
      return (r.path + ' ' + (r.handler || '') + ' ' + (r.validation || '')).toLowerCase().includes(q);
    });
    if (!rows.length) {
      tbody.innerHTML = `<tr><td colspan="5" class="empty-state">No routes match your filters.</td></tr>`;
    } else {
      tbody.innerHTML = rows.map(r => {
        const path = escapeHTML(r.path).replace(/:([a-zA-Z_][a-zA-Z0-9_]*)/g, '<span class="param">:$1</span>');
        return `<tr>
          <td><span class="method ${methodColors[r.method] || ''}">${escapeHTML(r.method)}</span></td>
          <td class="path">${path}</td>
          <td class="handler">${escapeHTML(r.handler || '—')}</td>
          <td>${r.auth ? `<span class="auth session">${escapeHTML(r.auth)}</span>` : '<span class="schema">—</span>'}</td>
          <td class="schema">${escapeHTML(r.validation || '—')}</td>
        </tr>`;
      }).join('');
    }
    document.getElementById('api-count').textContent =
      `${rows.length} of ${DATA.apiRoutes.length}`;
  };

  const initApiFilters = () => {
    const input = document.getElementById('api-search');
    input.addEventListener('input', () => { apiFilter.q = input.value; renderApiTable(); });
    const toolbar = document.getElementById('api-toolbar');
    const present = METHOD_ORDER.filter(m => DATA.apiRoutes.some(r => r.method === m));
    present.forEach(m => {
      const chip = document.createElement('button');
      chip.className = 'chip';
      chip.textContent = m;
      chip.addEventListener('click', () => {
        if (apiFilter.methods.has(m)) apiFilter.methods.delete(m);
        else apiFilter.methods.add(m);
        chip.classList.toggle('active');
        renderApiTable();
      });
      toolbar.appendChild(chip);
    });
    renderApiTable();
  };
  initApiFilters();

  // ── Files list (search + type filter) ──────────────────────────
  let fileFilter = { q: '', kind: '' };
  const renderFiles = () => {
    const host = document.getElementById('files-list');
    const q = fileFilter.q.toLowerCase();
    const rows = DATA.files.filter(f => {
      if (fileFilter.kind && f.kind !== fileFilter.kind) return false;
      if (!q) return true;
      return (f.path + ' ' + f.kind).toLowerCase().includes(q);
    });
    if (!rows.length) {
      host.innerHTML = `<div class="empty-state">No files match.</div>`;
    } else {
      host.innerHTML = rows.map(f => {
        const slash = f.path.lastIndexOf('/');
        const dir = slash >= 0 ? f.path.slice(0, slash + 1) : '';
        const base = slash >= 0 ? f.path.slice(slash + 1) : f.path;
        return `<div class="file-row">
          <span class="ext">${escapeHTML((f.ext || '').toUpperCase())}</span>
          <span class="path"><span class="dir">${escapeHTML(dir)}</span>${escapeHTML(base)}</span>
          <span class="loc">${f.loc} loc</span>
          <span class="kind">${escapeHTML(f.kind || '')}</span>
        </div>`;
      }).join('');
    }
    document.getElementById('files-count').textContent = `${rows.length} / ${DATA.files.length}`;
  };
  const initFiles = () => {
    const input = document.getElementById('files-search');
    input.addEventListener('input', () => { fileFilter.q = input.value; renderFiles(); });
    const sel = document.getElementById('files-kind');
    const kinds = [...new Set(DATA.files.map(f => f.kind).filter(Boolean))].sort();
    sel.innerHTML = `<option value="">all types</option>` + kinds.map(k => `<option value="${escapeAttr(k)}">${escapeHTML(k)}</option>`).join('');
    sel.addEventListener('change', () => { fileFilter.kind = sel.value; renderFiles(); });
    renderFiles();
  };
  initFiles();

  // ── Entities list (search + type filter) ───────────────────────
  let entFilter = { q: '', type: '' };
  const renderEntities = () => {
    const host = document.getElementById('entities-list');
    const q = entFilter.q.toLowerCase();
    const rows = DATA.entities.filter(e => {
      if (entFilter.type && e.type !== entFilter.type) return false;
      if (!q) return true;
      return (e.name + ' ' + e.path).toLowerCase().includes(q);
    });
    if (!rows.length) {
      host.innerHTML = `<div class="empty-state">No entities match.</div>`;
    } else {
      host.innerHTML = `<table class="entities"><tbody>` + rows.map(e =>
        `<tr>
          <td><span class="typebadge ${escapeAttr(e.type)}">${escapeHTML(e.type)}</span></td>
          <td class="name">${escapeHTML(e.name)}</td>
          <td class="where">${escapeHTML(e.path).replace(/\//g, '/<wbr>')}</td>
        </tr>`
      ).join('') + `</tbody></table>`;
    }
    document.getElementById('entities-count').textContent = `${rows.length} / ${DATA.entities.length}`;
  };
  const initEntities = () => {
    const input = document.getElementById('entities-search');
    input.addEventListener('input', () => { entFilter.q = input.value; renderEntities(); });
    const sel = document.getElementById('entities-type');
    const types = [...new Set(DATA.entities.map(e => e.type))].sort();
    sel.innerHTML = `<option value="">all kinds</option>` + types.map(t => `<option value="${escapeAttr(t)}">${escapeHTML(t)}</option>`).join('');
    sel.addEventListener('change', () => { entFilter.type = sel.value; renderEntities(); });
    renderEntities();
  };
  initEntities();

  // ── Dependencies (search) ──────────────────────────────────────
  let depQ = '';
  const renderDeps = () => {
    const host = document.getElementById('deps-list');
    const q = depQ.toLowerCase();
    const rows = DATA.deps.filter(d => !q || d.name.toLowerCase().includes(q));
    if (!rows.length) {
      host.innerHTML = `<div class="empty-state">${DATA.deps.length
        ? 'No dependencies match.'
        : 'No dependencies found. archmap reads package.json and go.mod files.'}</div>`;
    } else {
      host.innerHTML = rows.map(d =>
        `<div class="dep">
          <span class="name">${escapeHTML(d.name)}</span>
          <span class="ver">${escapeHTML(d.version)}${d.type === 'dev' ? ' <em>dev</em>' : ''}</span>
        </div>`
      ).join('');
    }
    document.getElementById('deps-count').textContent = `${rows.length} / ${DATA.deps.length}`;
  };
  const initDeps = () => {
    const input = document.getElementById('deps-search');
    input.addEventListener('input', () => { depQ = input.value; renderDeps(); });
    renderDeps();
  };
  initDeps();

  // ── Copy install command ───────────────────────────────────────
  const snippet = document.getElementById('npx-snippet');
  if (snippet) {
    snippet.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(snippet.dataset.copy || snippet.textContent.trim()); toast('copied'); }
      catch(e) { toast('clipboard unavailable'); }
    });
  }

  // ── Export JSON ────────────────────────────────────────────────
  document.getElementById('export-json').addEventListener('click', () => {
    const graphText = document.getElementById('__graph').textContent;
    const blob = new Blob([graphText], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'archmap-report.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
    toast('exported archmap-report.json');
  });

  // ── Theme toggle ───────────────────────────────────────────────
  const toggleTheme = () => {
    theme = theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem(THEME_KEY, theme);
    applyTheme(theme);
    // re-init mermaid with new theme vars + re-render all diagrams
    initMermaid();
    const active = [...renderedDiagrams.keys()];
    renderedDiagrams.clear();
    active.forEach(hostId => {
      const refId = hostId.replace('diagram-', 'mmd-');
      let code = DATA.diagrams[hostId.replace('diagram-', '')] || '';
      if (hostId === 'diagram-flow') {
        const sel = document.getElementById('flow-select');
        const f = DATA.dataFlows.find(x => x.id === sel.value);
        if (f) code = f.mermaidCode;
      }
      if (code) renderDiagram({ hostId, code, refId });
    });
  };
  document.getElementById('theme-toggle').addEventListener('click', toggleTheme);

  // ── init bindings + initial tab ────────────────────────────────
  bindDiagramControls(document);
  const savedTab = localStorage.getItem('archmap:tab');
  const initial = savedTab && [...tabs].some(t => t.dataset.tab === savedTab) ? savedTab : 'arch';
  activateTab(initial);

  // ── helpers ────────────────────────────────────────────────────
  function escapeHTML(s) {
    return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }
  function escapeAttr(s) { return escapeHTML(s); }
})();
