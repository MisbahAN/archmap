(() => {
  // The website shows the report in an iframe with ?embed: no header or hints, always the light theme, and the page is told how tall it is.
  const embed = location.search.includes('embed')
  if (embed) document.documentElement.classList.add('embed')
  const $ = (id) => document.getElementById(id)
  const esc = (text) => String(text).replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`)
  const graph = JSON.parse($('__graph').textContent)
  const report = JSON.parse($('__report').textContent)
  // A long folder part is shortened with an ellipsis; the file name is always whole.
  const splitPath = (file) => {
    const slash = file.lastIndexOf('/') + 1
    const dir = file.slice(0, slash)
    const shown = dir.length > 28 ? `…/${dir.split('/').filter(Boolean).slice(-2).join('/')}/` : dir
    return `<span class="dir" title="${esc(file)}">${esc(shown)}</span><span class="file">${esc(file.slice(slash))}</span>`
  }
  const copy = async (button, text) => {
    try {
      await navigator.clipboard.writeText(text)
      button.textContent = 'Copied'
    } catch {
      button.textContent = 'Copy failed'
    }
    setTimeout(() => { button.textContent = 'Copy Mermaid' }, 1500)
  }

  // Theme
  const themeButton = $('theme')
  const setTheme = (theme) => {
    document.documentElement.dataset.theme = theme
    themeButton.textContent = theme === 'dark' ? 'Light' : 'Dark'
    themeButton.setAttribute('aria-label', `Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`)
  }
  setTheme(embed ? 'light' : localStorage.getItem('archmap:theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'))
  themeButton.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'
    localStorage.setItem('archmap:theme', next)
    setTheme(next)
  })

  $('export-json').addEventListener('click', () => {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([`${JSON.stringify(graph, null, 2)}\n`], { type: 'application/json' }))
    link.download = 'archmap-report.json'
    link.click()
    URL.revokeObjectURL(link.href)
  })

  // Tabs
  const tabs = [...document.querySelectorAll('.tab')]
  const showTab = (tab, focus) => {
    for (const other of tabs) {
      const on = other === tab
      other.setAttribute('aria-selected', String(on))
      other.tabIndex = on ? 0 : -1
      $(other.getAttribute('aria-controls')).hidden = !on
    }
    if (focus) tab.focus()
  }
  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => showTab(tab))
    tab.addEventListener('keydown', (event) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key]
      if (step) showTab(tabs[(index + step + tabs.length) % tabs.length], true)
    })
  })

  // Architecture
  const canvas = $('arch-canvas')
  const side = $('arch-side')
  const views = [...canvas.querySelectorAll('.view')]
  const search = $('arch-search')
  const testsBox = $('show-tests')
  const phone = matchMedia('(max-width: 600px)')
  const hasHover = matchMedia('(hover: hover)').matches
  if (hasHover && !phone.matches) search.placeholder = 'Search modules (press /)'
  let zoom = 1
  let pinned = null
  let hovered = null
  // Views come as every tests/direction pair; phones get the top-to-bottom layout.
  const viewIndex = () => {
    const tests = String(testsBox.checked && views.some((view) => view.dataset.tests === 'true'))
    const dir = phone.matches ? 'TB' : 'LR'
    return Math.max(0, views.findIndex((view) => view.dataset.tests === tests && view.dataset.dir === dir))
  }
  const svg = () => views[viewIndex()]?.querySelector('svg')
  const edges = () => report.edges[viewIndex()] ?? []
  const neighbors = (id) => ({
    imports: edges().filter(([from]) => from === id).map(([, to]) => to),
    importers: edges().filter(([, to]) => to === id).map(([from]) => from),
  })
  const nodeEl = (id) => [...svg().querySelectorAll('.node')].find((node) => node.dataset.id === id)
  const nodeY = (id) => Number(/translate\([\d.]+ ([\d.]+)\)/.exec(nodeEl(id)?.getAttribute('transform') ?? '')?.[1] ?? 0)

  // A diagram narrower than the canvas is enlarged to fill it, up to 3x.
  const baseScale = (width) => Math.min(3, Math.max(1, (canvas.clientWidth - 18) / width))
  const scaleOf = (el) => {
    const [, , width] = el.getAttribute('viewBox').split(' ').map(Number)
    return Math.min(3, Math.max(0.5, baseScale(width) * zoom))
  }
  const applyZoom = () => {
    for (const view of views) {
      const el = view.querySelector('svg')
      const [, , width, height] = el.getAttribute('viewBox').split(' ').map(Number)
      const scale = scaleOf(el)
      el.setAttribute('width', Math.round(width * scale))
      el.setAttribute('height', Math.round(height * scale))
    }
    $('zoom-level').textContent = `${Math.round(scaleOf(svg()) * 100)}%`
    $('scroll-hint').hidden = canvas.scrollWidth <= canvas.clientWidth + 1
  }
  const setZoom = (value) => {
    zoom = Math.min(6, Math.max(0.25, value))
    applyZoom()
  }
  $('zoom-in').addEventListener('click', () => setZoom(zoom * 1.25))
  $('zoom-out').addEventListener('click', () => setZoom(zoom / 1.25))
  canvas.addEventListener('wheel', (event) => {
    if (!event.ctrlKey && !event.metaKey) return
    event.preventDefault()
    setZoom(zoom * Math.exp(-event.deltaY * 0.01))
  }, { passive: false })

  const highlight = (id) => {
    const el = svg()
    if (!el) return
    el.classList.toggle('focus', Boolean(id))
    const near = id ? neighbors(id) : { imports: [], importers: [] }
    const keep = new Set(id ? [id, ...near.imports, ...near.importers] : [])
    for (const node of el.querySelectorAll('.node')) {
      node.classList.toggle('on', keep.has(node.dataset.id))
      node.classList.toggle('pinned', node.dataset.id === pinned)
    }
    for (const edge of el.querySelectorAll('.edge[data-from]'))
      edge.classList.toggle('on', Boolean(id) && (edge.dataset.from === id || edge.dataset.to === id))
  }
  const renderSide = (id) => {
    side.hidden = !id || !report.nodes[id]
    if (side.hidden) return
    const node = report.nodes[id]
    const near = neighbors(id)
    const files = node.files.filter(([, , isTest]) => testsBox.checked || !isTest)
    const links = (ids) => ids.length
      ? `<ul>${ids.map((other) => `<li><button class="link" data-pin="${esc(other)}" type="button">${esc(report.nodes[other].label)}</button></li>`).join('')}</ul>`
      : '<p class="muted">None.</p>'
    side.innerHTML = `<div class="pop"><button class="btn close" data-close type="button" aria-label="Close details">Close</button><h3>${esc(node.label)}</h3>
      <p class="muted">${files.length} ${files.length === 1 ? 'file' : 'files'}, ${files.reduce((sum, file) => sum + file[1], 0).toLocaleString('en-US')} lines</p>
      <h4>Imports (${near.imports.length})</h4>${links(near.imports)}
      <h4>Imported by (${near.importers.length})</h4>${links(near.importers)}
      <h4>Files</h4><ul>${files.map(([file, lines]) => `<li>${splitPath(file)} <span class="loc">${lines}</span></li>`).join('')}</ul></div>`
  }
  const refresh = () => {
    const id = hovered ?? pinned
    highlight(id)
    renderSide(pinned)
  }
  const pin = (id) => {
    pinned = pinned === id ? null : id
    refresh()
  }
  const applySearch = () => {
    const query = search.value.trim().toLowerCase()
    const el = svg()
    if (!el) return
    el.classList.toggle('search', Boolean(query))
    for (const node of el.querySelectorAll('.node')) {
      const data = report.nodes[node.dataset.id]
      node.classList.toggle('match', Boolean(query) && (node.dataset.id.toLowerCase().includes(query) || data.files.some(([file]) => file.toLowerCase().includes(query))))
    }
  }
  const clear = () => {
    pinned = null
    hovered = null
    search.value = ''
    applySearch()
    refresh()
  }

  canvas.addEventListener('mouseover', (event) => {
    const node = event.target.closest('.node')
    if (node && hovered !== node.dataset.id) { hovered = node.dataset.id; refresh() }
  })
  canvas.addEventListener('mouseout', (event) => {
    if (event.target.closest('.node') && !event.relatedTarget?.closest?.('.node')) { hovered = null; refresh() }
  })
  canvas.addEventListener('focusin', (event) => {
    const node = event.target.closest('.node')
    if (node) { hovered = node.dataset.id; refresh() }
  })
  canvas.addEventListener('focusout', () => { hovered = null; refresh() })
  canvas.addEventListener('click', (event) => {
    const node = event.target.closest('.node')
    if (node) pin(node.dataset.id)
  })
  canvas.addEventListener('keydown', (event) => {
    const node = event.target.closest('.node')
    if (!node) return
    const id = node.dataset.id
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); pin(id); return }
    const near = neighbors(id)
    const byDistance = (ids) => [...ids].sort((a, b) => Math.abs(nodeY(a) - nodeY(id)) - Math.abs(nodeY(b) - nodeY(id)))
    const all = [...new Set([...near.imports, ...near.importers])].sort((a, b) => nodeY(a) - nodeY(b))
    let next
    if (event.key === 'ArrowRight') next = byDistance(near.imports)[0]
    else if (event.key === 'ArrowLeft') next = byDistance(near.importers)[0]
    else if (event.key === 'ArrowDown') next = all.find((other) => nodeY(other) > nodeY(id)) ?? all[0]
    else if (event.key === 'ArrowUp') next = [...all].reverse().find((other) => nodeY(other) < nodeY(id)) ?? all.at(-1)
    else return
    event.preventDefault()
    if (next) nodeEl(next)?.focus()
  })
  side.addEventListener('click', (event) => {
    if (event.target.closest('[data-close]')) { pinned = null; refresh(); return }
    const id = event.target.closest('[data-pin]')?.dataset.pin
    if (id) { pinned = id; hovered = null; refresh(); nodeEl(id)?.focus() }
  })
  search.addEventListener('input', applySearch)
  search.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return
    const first = svg().querySelector('.node.match')
    if (first) { pinned = first.dataset.id; refresh(); first.focus() }
  })
  const showView = () => {
    views.forEach((view, index) => { view.hidden = index !== viewIndex() })
    if (pinned && !nodeEl(pinned)) pinned = null
    applyZoom()
    applySearch()
    refresh()
  }
  testsBox.addEventListener('change', showView)
  phone.addEventListener('change', showView)
  new ResizeObserver(applyZoom).observe(canvas)
  $('copy-arch').addEventListener('click', (event) => copy(event.currentTarget, report.mermaid.arch ?? ''))
  $('copy-schema').addEventListener('click', (event) => copy(event.currentTarget, report.mermaid.schema ?? ''))
  document.addEventListener('keydown', (event) => {
    const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName ?? '')
    if (event.key === '/' && !typing && !event.metaKey && !event.ctrlKey) {
      event.preventDefault()
      showTab(tabs[0])
      search.focus()
    } else if (event.key === 'Escape') {
      clear()
      document.activeElement?.blur?.()
    }
  })
  if (views.length) { showView() }

  // Data flow
  const treeHtml = (node) => {
    const tag = (node.r ? `<span class="tag">+${node.r} already listed</span>` : '') + (node.m ? `<span class="tag">+${node.m} more not shown</span>` : '')
    const kids = node.c ? `<ul>${node.c.map(treeHtml).join('')}</ul>` : ''
    return `<li>${splitPath(node.f)}${tag}${kids}</li>`
  }
  const flowSelect = $('flow-select')
  const showFlow = (index) => {
    const flow = report.flows[index]
    if (!flow) return
    $('flow-title').innerHTML = `Files reached from <span class="mono">${esc(flow.label)}</span>`
    $('flow-text').textContent = `Starts in ${flow.file} and follows its imports. ${flow.reached} ${flow.reached === 1 ? 'file' : 'files'} reached. Imports are the only call information archmap has.`
    $('flow-tree').innerHTML = treeHtml(flow.tree)
  }
  flowSelect.innerHTML = report.flows.map((flow, index) => `<option value="${index}">${esc(flow.label)}</option>`).join('')
  flowSelect.addEventListener('change', () => showFlow(Number(flowSelect.value)))
  showFlow(0)

  // API
  const methodSet = new Set()
  let apiQuery = ''
  const baseName = (file) => file.slice(file.lastIndexOf('/') + 1)
  // Minimal APIs and inline functions have no handler name, so name the file instead.
  const handlerCell = (route) => route.handler && route.handler !== 'inline'
    ? esc(route.handler)
    : `${route.handler ? 'inline in ' : ''}${esc(baseName(route.fileId))}`
  const renderApi = () => {
    const rows = graph.routes.filter((route) =>
      (!methodSet.size || methodSet.has(route.method)) &&
      `${route.path} ${route.handler ?? ''} ${route.validation ?? ''}`.toLowerCase().includes(apiQuery))
    $('api-body').innerHTML = rows.length
      ? rows.map((route) => `<tr><td class="method">${esc(route.method)}</td><td class="path">${esc(route.path).replace(/:([A-Za-z_]\w*)/g, '<span class="param">:$1</span>')}</td><td class="handler">${handlerCell(route)}</td><td>${esc(route.auth ?? 'not seen')}</td><td>${esc(route.validation ?? 'not seen')}</td></tr>`).join('')
      : '<tr><td colspan="5" class="muted">No routes match.</td></tr>'
    $('api-count').textContent = `${rows.length} of ${graph.routes.length}`
  }
  const methods = [...new Set(graph.routes.map((route) => route.method))].sort()
  $('api-methods').innerHTML = methods.map((method) => `<button class="chip" aria-pressed="false" type="button">${esc(method)}</button>`).join('')
  $('api-methods').addEventListener('click', (event) => {
    const chip = event.target.closest('.chip')
    if (!chip) return
    const on = chip.getAttribute('aria-pressed') !== 'true'
    chip.setAttribute('aria-pressed', String(on))
    methodSet[on ? 'add' : 'delete'](chip.textContent)
    renderApi()
  })
  $('api-search').addEventListener('input', (event) => { apiQuery = event.target.value.trim().toLowerCase(); renderApi() })
  renderApi()

  // Details
  const MAX_ROWS = 400
  const list = (host, countEl, rows, total, render) => {
    host.innerHTML = rows.length
      ? rows.slice(0, MAX_ROWS).map(render).join('') + (rows.length > MAX_ROWS ? `<div class="row muted">Showing ${MAX_ROWS} of ${rows.length}. Filter to narrow.</div>` : '')
      : '<div class="row muted">Nothing matches.</div>'
    countEl.textContent = `${rows.length} of ${total}`
  }
  const entities = [
    ...graph.models.map((item) => ({ type: 'model', name: item.name, path: item.fileId })),
    ...graph.classes.filter((item) => !graph.models.some((model) => model.name === item.name && model.fileId === item.fileId)).map((item) => ({ type: item.fileId.endsWith('.go') ? 'type' : 'class', name: item.name, path: item.fileId })),
    ...[...graph.functions].sort((a, b) => Number(b.exported) - Number(a.exported)).map((item) => ({ type: 'function', name: item.name, path: item.fileId })),
  ]
  const renderFiles = () => {
    const query = $('files-search').value.trim().toLowerCase()
    list($('files-list'), $('files-count'), graph.files.filter((file) => file.path.toLowerCase().includes(query)), graph.files.length,
      (file) => `<div class="row"><span class="grow">${splitPath(file.path)}</span><span class="meta">${file.lines} lines${file.role && file.role !== 'other' ? ` · ${esc(file.role)}` : ''}</span></div>`)
  }
  const renderEntities = () => {
    const query = $('entities-search').value.trim().toLowerCase()
    list($('entities-list'), $('entities-count'), entities.filter((item) => `${item.name} ${item.path}`.toLowerCase().includes(query)), entities.length,
      (item) => `<div class="row"><span class="grow"><b>${esc(item.name)}</b> ${splitPath(item.path)}</span><span class="meta">${esc(item.type)}</span></div>`)
  }
  $('files-search').addEventListener('input', renderFiles)
  $('entities-search').addEventListener('input', renderEntities)
  renderFiles()
  renderEntities()
  $('deps-count').textContent = String(graph.dependencies.length)
  if (graph.dependencies.length && graph.unreadManifests.length)
    $('deps-count').textContent += ` (not read: ${graph.unreadManifests.join(', ')})`
  $('deps-list').innerHTML = graph.dependencies.length
    ? graph.dependencies.map((dep) => `<div class="dep"><span>${esc(dep.name)}</span><span class="meta">${esc(dep.version)}${dep.dev ? ' dev' : ''}</span></div>`).join('')
    : `<p class="muted">${graph.unreadManifests.length ? `Not read: archmap cannot read ${esc(graph.unreadManifests.join(', '))} yet.` : 'No dependencies found. archmap reads package.json, go.mod, .csproj and Directory.Packages.props files.'}</p>`
  // System design
  const sysCanvas = $('sys-canvas')
  const sysSide = $('sys-side')
  const system = graph.system
  const sysViews = [...sysCanvas.querySelectorAll('.view')]
  const partById = new Map(system.parts.map((part) => [part.id, part]))
  const KIND_NAMES = { client: 'client', web: 'web app', service: 'service', worker: 'worker', database: 'database', cache: 'cache', queue: 'queue', storage: 'file storage', external: 'outside API' }
  let sysPinned = null
  let sysHovered = null
  const devBox = $('show-dev')
  const showDev = () => devBox.checked
  const sysSvg = () => sysViews.find((view) => !view.hidden)?.querySelector('svg')
  const isShown = (item) => showDev() || !item.dev
  const sysFit = () => {
    for (const view of sysViews) {
      const el = view.querySelector('svg')
      const [, , width, height] = el.getAttribute('viewBox').split(' ').map(Number)
      // On a phone the 12px labels stay at 11px or more, and a wider diagram scrolls instead of shrinking.
      const floor = phone.matches ? 11 / 12 : 0.75
      const pad = parseFloat(getComputedStyle(sysCanvas).paddingLeft) * 2
      const scale = Math.min(1.4, Math.max(floor, (sysCanvas.clientWidth - pad - 2) / width))
      el.setAttribute('width', Math.round(width * scale))
      el.setAttribute('height', Math.round(height * scale))
    }
    $('sys-hint').hidden = sysCanvas.scrollWidth <= sysCanvas.clientWidth + 1
  }
  const proof = (list) => `<ul>${list.map((item) => `<li>${esc(item.file)}:${item.line} <span class="loc">${esc(item.note)}</span></li>`).join('')}</ul>`
  // Arrows between the same two boxes in one direction are drawn as one; these are the links behind a drawn arrow.
  const linksBehind = (link) => system.links.map((other, index) => [other, index]).filter(([other]) => other.from === link.from && other.to === link.to && isShown(other))
  const labelsOf = (group) => [...new Set(group.map(([link]) => link.label))].join(', ')
  const linkText = (link) => `${esc(partById.get(link.from).name)} → ${esc(partById.get(link.to).name)}`
  const sysSideHtml = () => {
    if (sysPinned === null) return ''
    const close = '<button class="btn close" data-close type="button" aria-label="Close details">Close</button>'
    if (sysPinned.startsWith('link:')) {
      const link = system.links[Number(sysPinned.slice(5))]
      if (!link) return ''
      const group = linksBehind(link)
      const how = (one) => one.certainty === 'found'
        ? '<p>Solid arrow: found in code or config that connects the two.</p>'
        : `<p>Dashed arrow: likely. ${esc(one.reason ?? '')}</p>`
      const added = (one) => (one.addedByYou ? ' · added by you' : '')
      if (group.length === 1) return `<div class="pop">${close}<h3>${linkText(link)}</h3><p class="muted">${esc(link.label)}${added(link)}</p>${how(link)}<h4>Proof</h4>${proof(link.evidence)}</div>`
      const each = group.map(([one]) => `<h4>${esc(one.label)}${added(one)}</h4>${how(one)}${proof(one.evidence)}`).join('')
      return `<div class="pop">${close}<h3>${linkText(link)}</h3><p class="muted">${esc(labelsOf(group))}</p>${each}</div>`
    }
    const part = partById.get(sysPinned)
    if (!part) return ''
    const arrows = []
    const drawn = new Set()
    system.links.forEach((link, index) => {
      const key = `${link.from}>${link.to}`
      if ((link.from !== part.id && link.to !== part.id) || !isShown(link) || drawn.has(key)) return
      drawn.add(key)
      arrows.push([link, index])
    })
    return `<div class="pop">${close}<h3>${esc(part.name)}</h3><p class="muted">${KIND_NAMES[part.kind]}${part.tech ? ` · ${esc(part.tech)}` : ''}${part.addedByYou ? ' · added by you' : ''}</p>
      <h4>Proof it exists</h4>${proof(part.evidence)}
      <h4>Arrows (${arrows.length})</h4>${arrows.length ? `<ul>${arrows.map(([link, index]) => `<li><button class="link" data-pin="link:${index}" type="button">${linkText(link)}</button> <span class="loc">${esc(labelsOf(linksBehind(link)))}${link.certainty === 'likely' ? ', likely' : ''}</span></li>`).join('')}</ul>` : '<p class="muted">None.</p>'}</div>`
  }
  const sysRefresh = () => {
    const el = sysSvg()
    if (!el) return
    const focus = sysHovered ?? sysPinned
    el.classList.toggle('focus', focus !== null)
    for (const node of el.querySelectorAll('.node')) {
      const link = focus?.startsWith('link:') ? system.links[Number(focus.slice(5))] : null
      const near = focus && !link && system.links.some((l) => (l.from === focus && l.to === node.dataset.id) || (l.to === focus && l.from === node.dataset.id))
      node.classList.toggle('on', focus === node.dataset.id || Boolean(near) || Boolean(link && (link.from === node.dataset.id || link.to === node.dataset.id)))
      node.classList.toggle('pinned', node.dataset.id === sysPinned)
    }
    for (const arrow of el.querySelectorAll('.link')) {
      const key = `link:${arrow.dataset.link}`
      arrow.classList.toggle('on', focus === key || (focus !== null && !focus.startsWith('link:') && (arrow.dataset.from === focus || arrow.dataset.to === focus)))
      arrow.classList.toggle('pinned', key === sysPinned)
    }
    sysSide.innerHTML = sysSideHtml()
    sysSide.hidden = sysSide.innerHTML === ''
  }
  const sysTarget = (event) => {
    const el = event.target.closest('.node, .link')
    return el ? (el.classList.contains('node') ? el.dataset.id : `link:${el.dataset.link}`) : null
  }
  sysCanvas.addEventListener('mouseover', (event) => { const id = sysTarget(event); if (id && id !== sysHovered) { sysHovered = id; sysRefresh() } })
  sysCanvas.addEventListener('mouseout', (event) => { if (sysTarget(event) && !event.relatedTarget?.closest?.('.node, .link')) { sysHovered = null; sysRefresh() } })
  sysCanvas.addEventListener('focusin', (event) => { const id = sysTarget(event); if (id) { sysHovered = id; sysRefresh() } })
  sysCanvas.addEventListener('focusout', () => { sysHovered = null; sysRefresh() })
  sysCanvas.addEventListener('click', (event) => {
    const id = sysTarget(event)
    if (id) { sysPinned = sysPinned === id ? null : id; sysRefresh() }
  })
  sysCanvas.addEventListener('keydown', (event) => {
    const id = sysTarget(event)
    if (id && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); sysPinned = sysPinned === id ? null : id; sysRefresh() }
  })
  sysSide.addEventListener('click', (event) => {
    if (event.target.closest('[data-close]')) { sysPinned = null; sysRefresh(); return }
    const id = event.target.closest('[data-pin]')?.dataset.pin
    if (id) { sysPinned = id; sysHovered = null; sysRefresh() }
  })
  const showSysView = () => {
    const dir = phone.matches ? 'TB' : 'LR'
    const dev = showDev() && sysViews.some((view) => view.dataset.dev === '1') ? '1' : '0'
    sysViews.forEach((view) => { view.hidden = view.dataset.dir !== dir || view.dataset.dev !== dev })
    sysFit()
    // A diagram wider than the screen opens in the middle, not on its empty left edge.
    sysCanvas.scrollLeft = (sysCanvas.scrollWidth - sysCanvas.clientWidth) / 2
    sysRefresh()
  }
  if (sysViews.length) {
    phone.addEventListener('change', showSysView)
    devBox.addEventListener('change', () => {
      const item = sysPinned?.startsWith('link:') ? system.links[Number(sysPinned.slice(5))] : partById.get(sysPinned)
      if (item && !isShown(item)) sysPinned = null
      showSysView()
    })
    new ResizeObserver(sysFit).observe(sysCanvas)
    showSysView()
  }
  // The report opens on the system design when there is one, and on the modules when there is not.
  showTab(tabs[system.parts.length >= 2 ? 0 : 1])
  if (embed) {
    const main = document.querySelector('main')
    const tell = () => parent.postMessage({ archmap: 'height', height: Math.ceil(main.getBoundingClientRect().bottom + scrollY) }, '*')
    new ResizeObserver(tell).observe(main)
    tell()
  }
})()
