(() => {
document.querySelectorAll('.publication-link--dive').forEach(trigger => {
  const dive = document.getElementById(trigger.getAttribute('aria-controls'));
  if (!dive?.showModal) return;
  document.body.append(dive);
  const get = selector => dive.querySelector(selector);
  const card = trigger.closest('article');
  const tree = get('.dv-tree');
  const scroll = get('.dv-scroll');
  const menu = get('.dv-menu');
  const abstract = get('.dv-abstract');
  const contents = get('.dv-contents');
  const nodes = [...tree.querySelectorAll('section')];
  const links = get('.dv-links');
  const edges = [];
  const narrow = matchMedia('(max-width: 820px)');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const anchor = '#deep-dive-' + trigger.id;
  const number = n => String(n).padStart(2, '0');
  const pdf = card.querySelector('[data-pdf-url]').dataset.pdfUrl;
  const demo = get('[data-curves]');
  const loadRisk = demo && setupRisk(get, dive, demo, pdf);
  if (get('.dv-tilts')) setupTilts(get);
  if (get('.rc-stream')) setupRolling(get);
  const shared = [
    ['.publication-card__title', '.dv-title'],
    ['.publication-card__authors', '.dv-author'],
    ['.publication-card__abstract p', '.dv-abstract p']
  ].map(([a, b]) => [card.querySelector(a), get(b)]).filter(([, target]) => !target.hasChildNodes());
  shared.forEach(([from, to]) => { to.textContent = from.textContent.trim().replace(/\s+/g, ' '); });
  get('.dv-pdf').href = pdf;

  let active = 0;
  const items = [];
  function select(i) {
    active = i;
    nodes.forEach((node, j) => {
      node.classList.toggle('dv-current', i === j);
      items[j].setAttribute('aria-current', i === j ? 'step' : 'false');
    });
    if (dive.open && !narrow.matches) {
      const paper = get('.dv-paper');
      const bounds = items[i].getBoundingClientRect();
      const bar = paper.querySelector('.dv-bar').offsetHeight;
      if (bounds.bottom > paper.clientHeight || bounds.top < bar) {
        paper.scrollBy({top: bounds.top < bar ? bounds.top - bar - 12 : bounds.bottom - paper.clientHeight + 12,
          behavior: reduce.matches ? 'instant' : 'smooth'});
      }
    }
    edges.forEach(({a, b, path}) => {
      path.classList.toggle('dv-lit', a === i || b === i);
    });
    get('.dv-position').textContent = number(i + 1) + ' / ' + number(nodes.length);
    get('.dv-prev').disabled = i === 0;
    get('.dv-next').disabled = i === nodes.length - 1;
  }

  // Measure only when cards actually change size, never on every scroll frame.
  function connect() {
    if (!dive.open || motion) return;
    const rects = nodes.map(n => n.getBoundingClientRect());
    const frame = tree.getBoundingClientRect();
    const gap = parseFloat(getComputedStyle(tree).rowGap);
    edges.forEach(({a, b, path}) => {
      const start = rects[a], end = rects[b];
      let x = start.left + start.width / 2 - frame.left;
      let y = start.bottom - frame.top;
      let u = end.left + end.width / 2 - frame.left;
      let v = end.top - frame.top;
      let d;
      if (narrow.matches && b - a > 1) {
        x = start.left - frame.left;
        y -= 32;
        v += 32;
        const lane = x - (nodes[a].dataset.branch ? 13 : 24);
        d = 'M'+x+' '+y+' Q'+lane+' '+y+' '+lane+' '+(y+12)+' V'+(v-12)+' Q'+lane+' '+v+' '+x+' '+v;
      } else {
        // Cross columns only in the empty gutter below the taller sibling.
        const turn = Math.max(y, v - gap);
        const mid = (turn + v) / 2;
        d = 'M'+x+' '+y+' V'+turn+' C'+x+' '+mid+' '+u+' '+mid+' '+u+' '+v;
      }
      path.setAttribute('d', d);
    });
  }

  function expand(i, open = true) {
    select(i);
    const node = nodes[i];
    if (open && demo && node.contains(demo)) loadRisk();
    node.querySelector('.dv-header').setAttribute('aria-expanded', open);
    node.querySelector('.dv-reveal').inert = !open;
    node.classList.toggle('dv-open', open);
  }

  function setMenu(open) {
    dive.classList.toggle('dv-browsing', open);
    menu.setAttribute('aria-expanded', open);
  }

  function jump(i) {
    if (!nodes[i]) return;
    setMenu(false);
    if (narrow.matches) abstract.open = false;
    // Establish the final scroll extent before scrolling to a newly revealed last row.
    const panel = nodes[i].querySelector('.dv-reveal');
    panel.style.transitionProperty = 'opacity';
    expand(i);
    const top = nodes[i].getBoundingClientRect().top - scroll.getBoundingClientRect().top;
    panel.style.removeProperty('transition-property');
    scroll.scrollBy({top: top - 32, behavior: reduce.matches ? 'instant' : 'smooth'});
    nodes[i].querySelector('.dv-header').focus({preventScroll: true});
  }

  nodes.forEach((node, i) => {
    const {title, kind, page, group, summary} = node.dataset;
    if (group) {
      const label = document.createElement('div');
      label.className = 'dv-group';
      label.textContent = group;
      contents.append(label);
    }
    const item = document.createElement('button');
    item.type = 'button';
    item.innerHTML = '<span>' + number(i+1) + '</span>' + title;
    item.onclick = () => jump(i);
    contents.append(item);
    items.push(item);

    const header = document.createElement('button');
    header.type = 'button';
    header.className = 'dv-header';
    header.setAttribute('aria-controls', dive.id + '-content-' + i);
    header.setAttribute('aria-expanded', 'false');
    header.innerHTML = '<span class="dv-kicker">' + number(i+1) + ' &nbsp; / &nbsp; ' + kind +
      '</span><span class="dv-name">' + title + '</span>' + (summary ? '<span class="dv-summary">' + summary + '</span>' : '') + '<span class="dv-toggle" aria-hidden="true"></span>';
    node.prepend(header);
    const panel = node.querySelector('.dv-reveal');
    panel.id = dive.id + '-content-' + i;
    panel.inert = true;
    const source = document.createElement('a');
    source.href = pdf + '#page=' + page;
    source.target = '_blank';
    source.rel = 'noopener';
    source.innerHTML = 'View page ' + page + ' <i class="fas fa-arrow-up" aria-hidden="true"></i>';
    const footer = document.createElement('div');
    footer.className = 'dv-footer';
    footer.append(source);
    panel.firstElementChild.append(footer);

    // Keep revealed rows in place so moving down the map never shifts a target up.
    let hover;
    node.addEventListener('pointermove', event => {
      if (event.pointerType !== 'mouse' || hover || (!event.movementX && !event.movementY)) return;
      hover = setTimeout(() => {
        if (dive.open && node.matches(':hover')) expand(i);
      }, 200);
    });
    node.addEventListener('pointerleave', () => {
      clearTimeout(hover);
      hover = null;
    });
    node.addEventListener('focusin', () => select(i));
    node.addEventListener('pointerdown', () => select(i));
    header.onclick = () => {
      clearTimeout(hover);
      expand(i, !node.classList.contains('dv-open'));
    };
  });

  nodes.forEach((node, b) => {
    if (!node.dataset.from) return;
    node.dataset.from.split(' ').forEach(index => {
      const path = document.createElementNS(links.namespaceURI, 'path');
      const a = Number(index) - 1;
      edges.push({a, b, path});
      links.append(path);
      // Give readers a direct way to follow a curve beyond the viewport.
      for (const [start, end] of [[a, b], [b, a]]) {
        const link = document.createElement('button');
        link.type = 'button';
        link.title = (end < start ? 'Back to ' : 'Continue to ') + nodes[end].dataset.title;
        link.setAttribute('aria-label', link.title);
        link.textContent = (end < start ? '↑ ' : '↓ ') + number(end + 1);
        link.onclick = () => jump(end);
        nodes[start].querySelector('.dv-footer').append(link);
      }
    });
  });
  const layout = () => {
    abstract.open = !narrow.matches;
    setMenu(false);
    connect();
  };
  const resize = new ResizeObserver(connect);
  nodes.forEach(node => resize.observe(node));
  resize.observe(tree);
  narrow.addEventListener('change', layout);
  menu.onclick = () => {
    abstract.open = false;
    setMenu(!dive.classList.contains('dv-browsing'));
  };
  get('.dv-prev').onclick = () => jump(active - 1);
  get('.dv-next').onclick = () => jump(active + 1);
  get('.dv-theme').onclick = () => document.getElementById('theme-toggle').click();

  const lightbox = get('.dv-lightbox');
  dive.querySelectorAll('.dv-zoom').forEach(button => {
    button.onclick = () => {
      const img = button.querySelector('img');
      get('.dv-lightbox img').src = img.src;
      get('.dv-lightbox p').textContent = img.alt;
      lightbox.showModal();
      get('.dv-lightbox div').scrollLeft = 0;
    };
  });
  get('.dv-lightbox button').onclick = () => lightbox.close();
  lightbox.onclick = e => { if (e.target === lightbox) lightbox.close(); };

  const paper = get('.dv-paper');
  const map = get('.dv-map');
  const root = document.documentElement;
  let motion, returnY;

  // All tracks share one clock so even a mid-entrance Back can retrace
  // the exact frames already shown. Only the visible tree needs animating.
  function transition(opening) {
    const rate = opening ? 1 : -1.55;
    if (motion) {
      motion.forEach(animation => animation.updatePlaybackRate(rate));
      return;
    }
    if (reduce.matches || !dive.animate) {
      if (!opening) closeDialog();
      return;
    }
    const tracks = [];
    const layers = [];
    const ease = 'cubic-bezier(.35,0,.34,1)';
    function play(el, frames) {
      if (frames[0].offset > 0) frames.unshift({...frames[0], offset: 0});
      const last = frames[frames.length - 1];
      if (last.offset < 1) frames.push({...last, offset: 1});
      const animation = el.animate(frames, {duration: 1100, fill: 'both'});
      if (!opening) {
        animation.currentTime = 1100;
        animation.playbackRate = rate;
      }
      tracks.push(animation);
    }
    function fade(el, start, end) {
      play(el, [{opacity: 0, offset: start}, {opacity: 1, offset: end}]);
    }
    function layer(className) {
      const el = document.createElement('div');
      el.className = className;
      el.setAttribute('aria-hidden', 'true');
      dive.append(el);
      layers.push(el);
      return el;
    }

    const frame = scroll.getBoundingClientRect();
    const barHeight = get('.dv-bar').offsetHeight;
    const bounds = nodes.map(node => node.getBoundingClientRect());
    const visible = rect => rect.top < frame.bottom && rect.bottom > frame.top;
    const rows = [...new Set(bounds.filter(visible).map(rect => rect.top))];
    const start = rect => .51 + Math.min(.3, Math.max(0, rows.indexOf(rect.top)) * .15);
    const cardRect = card.getBoundingClientRect();
    const texts = shared.map(([source, target]) => ({
      source, target, from: source.getBoundingClientRect(), to: target.getBoundingClientRect()
    }));

    dive.classList.add('dv-moving');
    fade(layer('dv-soften'), 0, .22);
    fade(layer('dv-veil'), .08, .48);
    play(card, [{scale: '1'}, {scale: '1.025', offset: .26, easing: ease}, {scale: '1.025'}]);
    fade(paper, .49, .72);
    fade(contents, .66, .85);
    fade(get('.dv-abstract summary'), .61, .76);
    fade(map, .4, .72);

    // A title can wrap to three lines in the sidebar. Move both typesettings
    // along the same path and exchange them without stretching the letters.
    texts.forEach(({source, target, from, to}, i) => {
      if (!from.width || !to.width || to.top < barHeight ||
          to.top >= innerHeight || from.bottom < 0 || from.top >= innerHeight) return;
      if (i === 2 && (!abstract.open || !card.classList.contains('dv-keep') || narrow.matches)) return;
      const dx = (from.left - cardRect.left - cardRect.width/2) * .025;
      const dy = (from.top - cardRect.top - cardRect.height/2) * .025;
      const delay = i * .035;
      const ratio = parseFloat(getComputedStyle(source).fontSize) / parseFloat(getComputedStyle(target).fontSize);
      const move = (x,y,s) => 'translate('+x+'px,'+y+'px) scale('+s+')';
      [source, target].forEach((el, dest) => {
        play(el, [{opacity: 0}, {opacity: 0}]);
        // Keep a single short byline visible throughout the move.
        const single = i === 1 && source.children.length === 1 && source.firstElementChild.textContent.trim() === target.textContent;
        if (single && !dest) return;
        const style = getComputedStyle(i === 1 && !single ? el : el.firstElementChild || el);
        const copy = layer('dv-copy');
        copy.textContent = el.textContent.trim();
        for (const key of ['fontFamily','fontSize','fontWeight','lineHeight','color','letterSpacing','textWrap']) {
          copy.style[key] = style[key];
        }
        copy.style.width = (dest ? to : from).width + 'px';
        const size = dest ? ratio : 1;
        play(copy, [
          {transform: move(from.left, from.top, size)},
          {transform: move(from.left+dx, from.top+dy, size*1.025), offset: .16+delay, easing: ease},
          {transform: move(to.left, to.top, dest ? 1 : 1/ratio), offset: .67+delay}
        ]);
        // Keep differently wrapped paragraphs from printing over one another.
        if (single) {
          play(copy, [{color: getComputedStyle(source.firstElementChild || source).color}, {color: style.color, offset: .6}]);
        } else if (dest) fade(copy, i === 0 ? .29 : .32+delay, .43+delay);
        else play(copy, [{opacity: 1, offset: .23+delay}, {opacity: 0, offset: i === 0 ? .36 : .33+delay}]);
      });
    });

    bounds.forEach((rect, i) => {
      if (!visible(rect)) return;
      const at = start(rect);
      play(nodes[i], [
        {opacity: 0, transform: 'translateY(10px)', offset: at, easing: 'ease-out'},
        {opacity: 1, transform: 'none', offset: at+.19}
      ]);
    });
    edges.forEach(({a,b,path}) => {
      if (bounds[a].bottom > frame.bottom || bounds[b].top < frame.top) return;
      const length = path.getTotalLength();
      const at = visible(bounds[b]) ? start(bounds[b]) : .84;
      play(path, [
        {strokeDasharray: String(length), strokeDashoffset: length, opacity: 0, offset: at-.07},
        {strokeDasharray: String(length), strokeDashoffset: 0, opacity: 1, offset: at+.14}
      ]);
    });

    motion = tracks;
    tracks[0].onfinish = () => {
      motion = null;
      tracks.forEach(track => track.cancel());
      layers.forEach(el => el.remove());
      dive.classList.remove('dv-moving');
      if (location.hash !== anchor) closeDialog();
      else connect();
    };
  }

  function show(animate = true) {
    if (dive.open) return transition(true);
    returnY = animate ? scrollY : null;
    card.classList.toggle('dv-keep', !narrow.matches && card.classList.contains('is-abstract-open'));
    layout();
    nodes.forEach(node => {
      node.classList.remove('dv-open');
      node.querySelector('.dv-header').setAttribute('aria-expanded', 'false');
      node.querySelector('.dv-reveal').inert = true;
    });
    expand(0);
    if (dive.id === 'calibration-dive' && !dive.dataset.loaded) {
      dive.dataset.loaded = 'loading';
      import(dive.querySelector('[data-rc-module]').dataset.rcModule)
        .then(mod => {mod.mount(dive, jump); dive.dataset.loaded = 'ready';})
        .catch(err => {delete dive.dataset.loaded; console.error(err);});
    }
    dive.showModal();
    root.classList.add('dv-lock');
    scroll.scrollTop = paper.scrollTop = 0;
    connect();
    if (animate) transition(true);
  }

  function closeDialog() {
    dive.close();
    root.classList.remove('dv-lock');
    card.classList.remove('dv-keep');
    trigger.focus({preventScroll: true});
    if (returnY == null) trigger.scrollIntoView({block: 'center', behavior: 'instant'});
    else window.scrollTo({top: returnY, behavior: 'instant'});
  }
  function hide() {
    if (lightbox.open) lightbox.close();
    if (returnY == null) closeDialog();
    else transition(false);
  }
  function exit() {
    if (location.hash !== anchor) return;
    if (history.state?.paperDive === trigger.id) history.back();
    else {
      history.replaceState(history.state, '', location.pathname + location.search);
      hide();
    }
  }
  trigger.hidden = false;
  if (location.hash === '#' + trigger.id) trigger.scrollIntoView({block: 'center', behavior: 'instant'});
  trigger.onclick = () => {
    history.pushState({paperDive: trigger.id}, '', anchor);
    show();
  };
  get('.dv-back').onclick = exit;
  dive.oncancel = event => {
    event.preventDefault();
    if (dive.classList.contains('dv-browsing')) setMenu(false);
    else exit();
  };
  window.addEventListener('hashchange', () => {
    if (location.hash === anchor) show();
    else if (dive.open) hide();
  });
  if (location.hash === anchor) show(false);
});

function setupRisk(get, dive, demo, pdf) {
  // Static grids are generated by _tools/spectral-dive/risk.py. Variance is
  // proportional to tau squared, while bias is independent of the noise.
  const methods = [...dive.querySelectorAll('.dv-methods button')];
  const graph = get('.dv-risk');
  const parameter = get('#dv-parameter');
  const noise = get('#dv-noise');
  const fmt = val => val === 0 ? '0' : val.toExponential(2).replace('e-', 'e−');
  const x = u => 44 + 287*u;
  const names = ['total','bias','variance'];
  let tables, loading, flow = false;
  const selected = [30,45];
  let curves, axis, sy, sx, units;

  function showPoint() {
    if (!tables) return;
    const i = selected[+flow] = +parameter.value;
    const u = sx(i);
    get('.dv-marker').setAttribute('x1',u);
    get('.dv-marker').setAttribute('x2',u);
    curves.forEach((series,j) => {
      const point = get('.dv-risk circle.dv-'+names[j]);
      point.setAttribute('cx',u);
      point.setAttribute('cy', series[i] ? sy(series[i]) : -20);
      get('.dv-key .dv-'+names[j]+' b').textContent = fmt(series[i]);
    });
    const value = axis(i).toFixed(flow ? 4 : 2);
    get('output[for="dv-parameter"]').value = value;
    const raw = units * axis(i);
    get('.dv-raw output').value = flow ? Number(raw.toPrecision(5)) : fmt(raw);
    parameter.setAttribute('aria-valuetext',value);
    graph.setAttribute('aria-label', (flow ? 'Scaled time ' : 'Scaled penalty ') + value +
      ', risk ' + fmt(curves[0][i]) + ', squared bias ' + fmt(curves[1][i]) + ', variance ' + fmt(curves[2][i]));
  }

  function plot() {
    const law = get('#dv-law').value;
    dive.querySelectorAll('.dv-exponent').forEach((el,i) => el.hidden = i !== +(law === 'critical'));
    get('output[for="dv-noise"]').value = Number(noise.value).toFixed(3);
    if (!tables) return;
    const key = [law,get('#dv-decay').value,get('#dv-n').value].join('_');
    const grid = tables[key];
    units = flow ? +get('#dv-n').value/grid.tail : grid.edge;
    const data = grid[flow ? 'flow' : 'ridge'];
    const variance = data[0].map(v => v * (noise.value/.01)**2);
    const bias = data[get('#dv-q').selectedIndex+1];
    const risk = variance.map((v,i) => v + bias[i]);
    curves = [risk,bias,variance];
    const max = risk.length-1;
    parameter.max = max;
    parameter.value = selected[+flow];
    axis = i => flow ? (i/45)**2 : (i-30)/50;
    sx = i => x((i/max)**(flow ? 2 : 1));
    const bottom = Math.floor(Math.log10(Math.min(...variance.filter(Boolean), ...bias)));
    const top = Math.ceil(Math.log10(Math.max(...risk)));
    sy = y => 12 + 160*(top-Math.log10(y))/(top-bottom);
    const ticks = [];
    for (let e = bottom; e <= top; e += Math.ceil((top-bottom)/5)) {
      const y = sy(10**e);
      ticks.push('<line x1="44" x2="331" y1="'+y+'" y2="'+y+'"/><text x="37" y="'+(y+4)+'" text-anchor="end">10<tspan dy="-5" font-size="10">'+e+'</tspan></text>');
    }
    for (const t of flow ? [0,1,2,3,4] : [-.6,0,.5,1,1.5,2]) {
      ticks.push('<text x="'+x(flow ? t/4 : (t+.6)/2.6)+'" y="191" text-anchor="middle">'+t+'</text>');
    }
    get('.dv-grid').innerHTML = ticks.join('');
    curves.forEach((series,j) => {
      const points = series.map((v,i) => v ? sx(i).toFixed(2)+','+sy(v).toFixed(2) : '').filter(Boolean);
      get('.dv-risk path.dv-'+names[j]).setAttribute('d','M'+points.join(' L'));
    });
    const low = Math.min(...risk);
    const index = risk.indexOf(low);
    get('.dv-min').textContent = 'Lowest risk on this grid is ' + fmt(low) + ' at ' +
      (flow ? 'scaled time ' : 'scaled penalty ') + axis(index).toFixed(flow ? 4 : 2) + '.';
    showPoint();
  }

  function loadRisk() {
    if (loading) return;
    loading = true;
    fetch(demo.dataset.curves).then(response => {
      if (!response.ok) throw new Error(response.status);
      return response.json();
    }).then(data => {
      tables = data;
      plot();
      get('.dv-loading').hidden = true;
      get('.dv-chart').hidden = false;
    }).catch(() => {
      loading = false;
      get('.dv-loading').textContent = 'Risk curves unavailable. Reopen this node to retry.';
    });
  }

  methods.forEach((method,i) => {
    method.onclick = () => {
      flow = Boolean(i);
      methods.forEach((button,j) => button.setAttribute('aria-pressed',i === j));
      dive.querySelectorAll('.dv-filter,.dv-axis').forEach((el,j) => el.hidden = i !== j%2);
      const link = method.closest('section').querySelector('.dv-footer a');
      const page = i ? 16 : 14;
      link.href = pdf + '#page=' + page;
      link.firstChild.textContent = 'View page ' + page + ' ';
      plot();
    };
  });
  dive.querySelectorAll('.dv-settings select').forEach(el => el.onchange = plot);
  noise.oninput = plot;
  parameter.oninput = showPoint;
  function pick(event) {
    const bounds = graph.getBoundingClientRect();
    const u = Math.max(0, Math.min(1, (342*(event.clientX-bounds.left)/bounds.width-44)/287));
    parameter.value = Math.round(parameter.max * (flow ? Math.sqrt(u) : u));
    showPoint();
  }
  graph.onpointerdown = event => {
    graph.setPointerCapture(event.pointerId);
    pick(event);
  };
  graph.onpointermove = event => { if (graph.hasPointerCapture(event.pointerId)) pick(event); };
  return loadRisk;
}

function setupTilts(get) {
  const budget = get('#tilt-budget');
  const support = get('#tilt-support');
  const density = get('.tilt-density');
  const chart = get('.tilt-max');
  const X = g => 39 + 280*g;
  const Y = effect => 139 - 800*effect;
  const line = (x,y,u,v,cls='') => '<line class="'+cls+'" x1="'+x+'" y1="'+y+'" x2="'+u+'" y2="'+v+'"/>';
  const label = (x,y,text,anchor='middle') => '<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'">'+text+'</text>';

  function draw() {
    const k = +support.value, g = +budget.value;
    const D = 1 + k*k;
    const mean = (1 + k**4)/(2*D);
    // Section 7.1. In the coordinate u = x², either tail has mass du / D.
    function tail(lo,hi) {
      return Math.max(0, hi-lo) * ((hi+lo)/2 - mean)/D;
    }
    function extrema(gamma) {
      const a = Math.max(mean, 1-D*gamma);
      const b = Math.max(a, D*(1-gamma)/2);
      return {a: Math.sqrt(a), b: Math.sqrt(b),
        one: tail(a,1), two: tail(b,1) + tail(b,k*k)};
    }
    const {a,b,one,two} = extrema(g);
    get('output[for="tilt-budget"]').value = g.toFixed(2);
    get('output[for="tilt-support"]').value = k.toFixed(2);
    get('.tilt-values .dv-bias b').textContent = one.toFixed(4);
    get('.tilt-values .dv-variance b').textContent = two.toFixed(4);

    const x = z => 16 + 296*(z+k)/(1+k);
    const y = z => 120 - 99*Math.abs(z);
    function shade(l,r) {
      return '<polygon points="'+x(l)+',120 '+x(l)+','+y(l)+' '+x(r)+','+y(r)+' '+x(r)+',120"/>';
    }
    density.innerHTML = line(16,120,312,120) + shade(b,1) + (b<k ? shade(-k,-b) : '') +
      line(16,y(-k),x(0),120,'tilt-outline') + line(x(0),120,312,y(1),'tilt-outline') +
      line(x(a),131,312,131,'dv-bias') + line(x(b),140,312,140,'dv-variance') +
      (b<k ? line(16,140,x(-b),140,'dv-variance') : '') +
      label(16,159,'−'+k.toFixed(2),'start') + label(x(0),159,0) + label(312,159,1);
    const left = b<k ? '[−'+k.toFixed(2)+', −'+b.toFixed(3)+'] and ' : '';
    density.setAttribute('aria-label','One interval ['+a.toFixed(3)+', 1]. Two intervals select '+left+'['+b.toFixed(3)+', 1].');

    let plot = '';
    for (const v of [0,.05,.10,.15]) plot += line(39,Y(v),319,Y(v)) + label(32,Y(v)+4,v.toFixed(2),'end');
    for (const u of [0,.25,.5,.75,1]) plot += label(X(u),159,u);
    const grid = Array.from({length:201},(_,i)=>extrema(i/200));
    for (const [key,cls] of [['two','dv-variance'],['one','dv-bias']]) {
      const d = grid.map((v,i)=>X(i/200)+','+Y(v[key]).toFixed(3)).join(' L');
      plot += '<path class="'+cls+'" d="M'+d+'"/>';
    }
    chart.innerHTML = plot + line(X(g),15,X(g),139,'tilt-guide') +
      '<circle class="dv-variance" r="4.5" cx="'+X(g)+'" cy="'+Y(two)+'"/>' +
      '<circle class="dv-bias" r="3.5" cx="'+X(g)+'" cy="'+Y(one)+'"/>';
    chart.setAttribute('aria-label','At budget '+g+', maximum influence is '+one.toFixed(4)+' for one interval and '+two.toFixed(4)+' for two.');
    const split = (1-k*k)/D;
    let note = 'The left tail starts to contribute when the budget exceeds '+split.toFixed(3)+'.';
    if (k*k <= mean) note = 'Only the right tail helps. On the entire left side, the squared value is below the mean.';
    else if (b < k) note = 'Both tails contribute. The second interval raises the maximum by '+(two-one).toFixed(4)+'.';
    if (b*b <= mean+1e-10) note += ' The maximum has plateaued. Adding more mass would lower the mean.';
    get('.tilt-caption').textContent = note;
  }

  function pick(event) {
    const box = chart.getBoundingClientRect();
    budget.value = (330*(event.clientX-box.left)/box.width-39)/280;
    draw();
  }
  chart.onpointerdown = event => { chart.setPointerCapture(event.pointerId); pick(event); };
  chart.onpointermove = event => { if (chart.hasPointerCapture(event.pointerId)) pick(event); };
  support.oninput = budget.oninput = draw;
  draw();
}
// Equation (4) with constant features. Each center uses only earlier responses.
// Compare integer hundredths after clearing the running mean's denominator.
function setupRolling(get) {
  const responses = [-90, 120, 50, 150, -70, 30, 95, -35, 110, 5, 65, -60];
  const candidate = get('#rc-y');
  const count = get('#rc-n');
  const level = get('#rc-alpha');
  const chart = get('.rc-rows');
  const pct = x => (x+300)/6 + '%';
  const number = x => x.toFixed(2).replace('-', '−');
  let sum = 0;
  const rows = responses.map((y,i) => {
    const d = Math.max(i,1);
    const radius = Math.abs(d*y-sum);
    const lo = sum-radius, hi = sum+radius;
    const row = document.createElement('div');
    row.className = 'rc-row';
    row.innerHTML = '<span>'+(i+1)+'</span><div class="rc-track"><i style="left:'+pct(lo/d)+
      ';right:'+pct(-hi/d)+'"></i><b style="left:'+pct(sum/d)+'"></b><em style="left:'+pct(y)+
      '"></em></div><span></span>';
    chart.append(row);
    sum += y;
    return {row,lo,hi,d};
  });
  const axis = document.createElement('div');
  axis.className = 'rc-axis';
  axis.innerHTML = '<span>−3</span><span>−2</span><span>−1</span><span>0</span><span>1</span><span>2</span><span>3</span>';
  const accepted = document.createElement('div');
  accepted.className = 'rc-track rc-accepted';
  chart.append(accepted, axis);

  // Equation (4) requires at least floor(alpha*(n+1)) closed intervals.
  // At a shared endpoint, count starts before ends to preserve ties.
  function predictionSet(n, required) {
    if (!required) return [[-300,300]];
    const events = rows.slice(0,n).flatMap(({lo,hi,d}) => [[lo/d,1],[hi/d,-1]]);
    events.sort(([u,a],[v,b]) => u-v || b-a);
    const parts = [];
    let depth = 0, left;
    for (const [x,change] of events) {
      depth += change;
      if (change > 0 && depth === required) left = x;
      if (change < 0 && depth === required-1) parts.push([left,x]);
    }
    return parts;
  }
  let lastSet;

  function draw() {
    const n = +count.value, y = Math.round(100*candidate.value);
    const alpha = Math.round(100*level.value);
    get('output[for="rc-n"]').value = n;
    get('output[for="rc-y"]').value = number(y/100);
    get('output[for="rc-alpha"]').value = number(alpha/100);
    chart.style.setProperty('--candidate', pct(y));
    let against = 0;
    rows.forEach(({row,lo,hi,d},i) => {
      row.hidden = i >= n;
      if (row.hidden) return;
      const outside = y*d < lo || y*d > hi;
      row.classList.toggle('rc-out',outside);
      row.lastChild.textContent = outside ? '+1' : '0';
      if (outside) against++;
    });
    const cutoff = (100-alpha)*(n+1);
    const included = 100*against < cutoff;
    const required = Math.floor(alpha*(n+1)/100);
    const key = n+':'+required;
    if (lastSet !== key) {
      lastSet = key;
      const parts = predictionSet(n, required);
      accepted.innerHTML = parts.map(([lo,hi]) =>
        '<i style="left:'+pct(lo)+';right:'+pct(-hi)+'"></i>').join('');
      accepted.title = !required ? 'All responses' : parts.map(([lo,hi]) =>
        '['+number(lo/100)+', '+number(hi/100)+']').join(' ∪ ') || 'Empty set';
    }
    const text = (included ? 'Included' : 'Excluded')+' · '+against+' of '+n+
      ' comparisons against the candidate. The count must be below '+Number((cutoff/100).toFixed(2))+'.';
    get('.rc-result').textContent = text + (cutoff > 100*n ? ' Every response qualifies.' : '');
    chart.setAttribute('aria-label','Candidate '+number(y/100)+'. '+text+' Prediction set: '+accepted.title);
  }
  function pick(event) {
    const bounds = axis.getBoundingClientRect();
    candidate.value = 6*(event.clientX-bounds.left)/bounds.width-3;
    draw();
  }
  chart.onpointerdown = event => {chart.setPointerCapture(event.pointerId); pick(event);};
  chart.onpointermove = event => {if (chart.hasPointerCapture(event.pointerId)) pick(event);};
  candidate.oninput = level.oninput = count.oninput = draw;
  draw();

  // Proposition 1, the branch 0 < nu < alpha with r = 1.
  const error = get('#rc-error'), gap = get('#rc-gap');
  const scores = get('.rc-scores');
  const x = z => 24+262*z, y = s => 160-146*s;
  function reflect() {
    const a = +error.value, nu = +gap.value, l = 1-2*a+nu;
    const mid = (l+1)/2;
    get('output[for="rc-error"]').value = a.toFixed(2);
    get('output[for="rc-gap"]').value = nu.toFixed(3);
    const point = (z,s) => x(z)+' '+y(s);
    const start = 'M'+point(0,0)+' L'+point(l,l);
    scores.innerHTML = '<rect class="rc-zone" x="'+x(l)+'" y="14" width="'+(x(1)-x(l))+'" height="146"/>'+
      '<path class="rc-frame" d="M24 14V160H286"/>'+
      '<path class="rc-cut" d="M24 '+y(1-a)+'H286"/>'+
      '<path class="rc-odd" d="M'+point(0,0)+' L'+point(1,1)+'"/>'+
      '<path class="rc-even" d="M'+point(l,1)+' L'+point(1,l)+'"/>'+
      '<path class="rc-average" d="'+start+' M'+point(l,mid)+'H286"/>'+
      '<text x="3" y="18">1</text><text x="20" y="178">0</text><text x="282" y="178">1</text>'+
      '<text x="'+x(l)+'" y="178" text-anchor="middle">'+l.toFixed(3)+'</text>'+
      '<text x="28" y="'+(y(1-a)-5)+'">'+(1-a).toFixed(2)+'</text>';
    const summary = 'Target '+((1-a)*100).toFixed(0)+'% · Limiting coverage '+(100*l).toFixed(1)+
      '% · Lower bound '+(100*(1-2*a)).toFixed(0)+'%';
    scores.setAttribute('aria-label','Reflection starts at '+l.toFixed(3)+'. Average score on the shaded interval is '+mid.toFixed(4)+'. '+summary);
    get('.rc-limit').innerHTML = summary.split(' · ').map(item => {
      const at = item.lastIndexOf(' ');
      return '<span>'+item.slice(0,at)+'<strong>'+item.slice(at+1)+'</strong></span>';
    }).join('');
  }
  error.oninput = gap.oninput = reflect;
  reflect();
}
})();
