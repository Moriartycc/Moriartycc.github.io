const diamond = document.querySelector('.research-diamond');
const map = document.getElementById('research-keyword-previews');
const buttons = [...diamond.querySelectorAll('button[data-topic]')];
const panel = document.getElementById('topic-papers');
const title = panel.querySelector('h2');
const list = panel.querySelector('.topic-papers__list');
const mapHost = map.querySelector('#vos-keyword-map');
const themeSelect = map.querySelector('#vos-term-select');
const cards = [...list.querySelectorAll('[data-paper-topics]')];
const byId = new Map(cards.map(card => [card.dataset.paperId, card]));
const revision = new URL(import.meta.url).search;
const stacked = matchMedia('(max-width: 920px) and (min-height: 501px)');
let selected;

// Keep the illustrated walkthroughs out of the homepage's initial download.
async function loadDives() {
  const triggers = [...list.querySelectorAll('.publication-link--dive')];
  if (!triggers.length) return;
  try {
    const response = await fetch(panel.dataset.dives);
    if (!response.ok) throw new Error(response.statusText);
    const template = document.createElement('template');
    template.innerHTML = await response.text();
    const dialogs = [...template.content.querySelectorAll('dialog.paper-dive')];
    if (!triggers.every(t => dialogs.some(d => d.id === t.getAttribute('aria-controls')))) {
      throw new Error('Missing paper walkthrough');
    }
    document.body.append(...dialogs);
    await import('./spectral-dive.js' + revision);
  } catch {
    // The full publications page also supports direct links to each walkthrough.
    for (const button of triggers) {
      button.hidden = false;
      button.onclick = () => location.assign(panel.dataset.publications + '#deep-dive-' + button.id);
    }
  }
}

// Don't parse three large walkthroughs during the first tap or a theme change.
let dives;
const prepare = () => (dives ??= loadDives());
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const coarse = matchMedia('(pointer: coarse)');
const reading = () => !!document.querySelector('dialog.paper-dive[open], body.publication-pdf-reader-open');
let activeStar;
let leaveTimer;
let pendingDive;
let usingKeyboard = false;
let layoutPending = false;
for (const button of list.querySelectorAll('.publication-link--dive')) {
  button.hidden = false;
  button.addEventListener('pointerenter', e => {
    if (e.pointerType === 'mouse') prepare();
  }, {once: true});
  button.addEventListener('focus', prepare, {once: true});
  button.addEventListener('click', async () => {
    if (button.onclick || pendingDive) return;
    pendingDive = button;
    button.setAttribute('aria-busy', 'true');
    await prepare();
    button.removeAttribute('aria-busy');
    if (pendingDive !== button) return;
    pendingDive = null;
    if (button.onclick && !panel.hidden && !button.closest('article').hidden) button.click();
  });
}
if (location.hash.startsWith('#deep-dive-')) prepare();

function positionSource() {
  if (!selected) return;
  if (reading()) {
    layoutPending = true;
    return;
  }
  layoutPending = false;
  const top = document.querySelector('.masthead').getBoundingClientRect().bottom;
  const mobile = stacked.matches && !activeStar?.pointer;
  const floating = selected === map && !mobile;
  panel.classList.toggle('is-floating', floating);
  if (floating) {
    // Anchor beside the pointer, leaving a short path into the scrollable list.
    const sky = (mapHost.querySelector('svg') || themeSelect).getBoundingClientRect();
    const x = activeStar.pointer?.x ?? sky.left + sky.width * activeStar.x;
    let y = activeStar.pointer?.y ?? sky.top + sky.height * activeStar.y;
    // A rotation can restore the portrait scroll offset far below the star.
    if (!activeStar.pointer && (y < top + 60 || y > innerHeight - 40)) {
      const previous = scrollY;
      window.scrollBy({top: y - (top + innerHeight) / 2, behavior: 'instant'});
      y -= scrollY - previous;
    }
    // Prefer the outside of the map, even when the sidebar offsets its center.
    const labelX = sky.left + sky.width * activeStar.labelX;
    const rightEdge = Math.max(x + 32, labelX + activeStar.labelHalfWidth);
    const leftEdge = Math.min(x - 32, labelX - activeStar.labelHalfWidth);
    const toRight = leftEdge < 296 ? innerWidth - rightEdge > leftEdge :
      labelX > sky.left + sky.width / 2 && innerWidth - rightEdge >= 296;
    const room = toRight ? innerWidth - rightEdge : leftEdge;
    const width = Math.min(470, innerWidth - 20, Math.max(286, room - 10));
    let left = Math.max(10, Math.min(innerWidth - width - 10, toRight ? rightEdge : leftEdge - width));
    const ceiling = Math.max(60, top + 8);
    const height = Math.min(570, innerHeight - 88);
    let y0 = Math.max(ceiling, Math.min(innerHeight - height - 10, y - height * .40));
    // At high zoom neither side may have enough space. Keep the trigger
    // uncovered so the next click cannot accidentally activate a paper link.
    const vertical = activeStar.pointer && x > left - 20 && x < left + width + 20 &&
      (!activeStar.pointer.clicked || innerHeight >= 501);
    panel.style.removeProperty('--papers-height');
    if (vertical) {
      const above = y - ceiling, below = innerHeight - y - 10;
      const available = Math.min(height, Math.max(above, below) - 22);
      left = (innerWidth - width) / 2;
      y0 = above > below ? y - 22 - available : y + 22;
      panel.style.setProperty('--papers-height', available + 'px');
    }
    if (activeStar.pointer) {
      activeStar.pointer.vertical = vertical;
      activeStar.pointer.edge = vertical ? (y0 > y ? y0 : y - 22) : (toRight ? left : left + width);
    }
    panel.style.setProperty('--papers-width', width + 'px');
    panel.style.setProperty('--papers-left', (scrollX + left) + 'px');
    panel.style.setProperty('--papers-top', (scrollY + y0) + 'px');
    return;
  }
  const box = panel.getBoundingClientRect();
  const bottom = mobile ? box.top : innerHeight;
  if (selected === map) {
    const sky = (mapHost.querySelector('svg') || themeSelect).getBoundingClientRect();
    const start = top + map.querySelector('.map-controls').offsetHeight;
    const y = sky.top + sky.height * activeStar.y;
    // Leave the background still if the new star and its label are already clear.
    if (y < start + 58 || y > bottom - 35) {
      window.scrollBy({top: y - (start + bottom) / 2 - 12,
        behavior: reduceMotion.matches ? 'instant' : 'smooth'});
    }
    return;
  }
  const bounds = diamond.getBoundingClientRect();
  const inset = mobile ? 0 : Math.max(0, box.right + 16 - bounds.left);
  diamond.style.setProperty('--papers-inset', inset + 'px');
  if (bounds.top < top + 8 || bounds.bottom > bottom - 8) {
    window.scrollBy({ top: bounds.top - top - Math.max(8, (bottom - top - bounds.height) / 2), behavior: 'instant' });
  }
}

// Keep native scrolling within the list. Some browsers chain input to the
// document at its limits, even with overscroll-behavior: contain.
function atLimit(down) {
  return down ? list.scrollTop + list.clientHeight >= list.scrollHeight - 1 : list.scrollTop <= 0;
}

function scrollPapers(event) {
  if (!activeStar || !event.cancelable || event.ctrlKey || event.metaKey || event.shiftKey ||
      !event.deltaY || Math.abs(event.deltaX) > Math.abs(event.deltaY) || reading()) return;
  if (list.contains(event.target)) {
    if (atLimit(event.deltaY > 0)) event.preventDefault();
    return;
  }
  // Forward wheel input over the header or a click-selected map to the list.
  const scale = event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? list.clientHeight :
    event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 20 : 1;
  event.preventDefault();
  stayInPreview();
  list.scrollTop += event.deltaY * scale;
}

function setClickSelection(enabled) {
  map.classList.toggle('has-click-selection', enabled);
  if (enabled) {
    mapHost.addEventListener('wheel', scrollPapers, {passive: false});
    list.focus({preventScroll: true});
  } else {
    mapHost.removeEventListener('wheel', scrollPapers);
  }
}

function closePapers(restoreFocus = false) {
  if (!selected) return;
  stayInPreview();
  pendingDive = null;
  const fromNode = activeStar?.fromNode;
  activeStar = null;
  layoutPending = false;
  panel.hidden = true;
  panel.classList.remove('is-floating');
  if (selected === map) {
    setClickSelection(false);
    map.classList.remove('is-browsing');
    if (restoreFocus) {
      const node = fromNode && mapHost.querySelector('[aria-pressed="true"]');
      (node || themeSelect).focus({preventScroll: true});
    }
    themeSelect.value = '';
    map.dispatchEvent(new Event('papers-closed'));
  } else {
    diamond.classList.remove('is-browsing');
    diamond.style.removeProperty('--papers-inset');
    selected.setAttribute('aria-expanded', 'false');
    if (restoreFocus) selected.focus({ preventScroll: true });
  }
  selected = null;
}

function showPapers(source, label, matches, keyboard, star) {
  stayInPreview();
  if (selected && selected !== source) closePapers();
  pendingDive = null;
  activeStar = star;
  usingKeyboard = keyboard;
  selected = source;
  if (source === map) {
    map.classList.toggle('is-browsing', !star.pointer);
  } else {
    source.setAttribute('aria-expanded', 'true');
    diamond.classList.add('is-browsing');
  }
  title.textContent = label;
  for (const card of cards) {
    const hide = !matches.includes(card);
    if (hide !== card.hidden) card.hidden = hide;
    if (card.classList.contains('is-abstract-open')) card.dispatchEvent(new Event('reset-abstract'));
  }
  // Preserve the map's relevance ranking and the diamond's publication order.
  // Avoid detaching every card (including already rendered equations) on each switch.
  let before = list.firstElementChild;
  for (const card of matches) {
    if (card !== before) list.insertBefore(card, before);
    before = card.nextElementSibling;
  }
  panel.hidden = false;
  list.scrollTop = 0;
  positionSource();
  if (keyboard) list.focus({preventScroll: true});
  if (!reduceMotion.matches && !coarse.matches) {
    list.getAnimations?.().forEach(animation => animation.cancel());
    list.animate?.([{opacity: .45, transform: 'translateY(5px)'}, {opacity: 1, transform: 'none'}],
      {duration: 170, easing: 'ease-out'});
  }
}

buttons.forEach(button => button.addEventListener('click', event => {
  if (selected === button) return closePapers(true);
  const matches = cards.filter(card => card.dataset.paperTopics.split(' ').includes(button.dataset.topic));
  const label = button.querySelector('strong').innerText.replace(/\n/g, ' · ');
  showPapers(button, label, matches, event.detail === 0);
}));
map.addEventListener('theme-papers', ({detail}) => {
  if (!detail) return closePapers();
  const clicked = !!detail.pointer?.clicked;
  if (clicked && activeStar?.pointer && activeStar.title === detail.title) {
    // Promote the existing preview without resetting its scroll or open abstracts.
    stayInPreview();
    activeStar.pointer.clicked = true;
    if (activeStar.pointer.vertical && innerHeight < 501) positionSource();
    setClickSelection(true);
    return;
  }
  const matches = detail.paperIds.map(id => byId.get(id)).filter(Boolean);
  showPapers(map, detail.title, matches, detail.keyboard, detail);
  setClickSelection(clicked);
});
map.addEventListener('theme-position', ({detail}) => {
  if (!activeStar || activeStar.pointer) return;
  Object.assign(activeStar, detail);
  // Let the browser lay out the resized SVG and restore its scroll anchor first.
  requestAnimationFrame(() => {
    if (activeStar && !activeStar.pointer) positionSource();
  });
});
panel.querySelector('.topic-papers__close').addEventListener('click', () => closePapers(true));
panel.addEventListener('wheel', scrollPapers, {passive: false});
panel.querySelector('header').addEventListener('click', event => {
  if (activeStar && !event.target.closest('button')) list.focus({preventScroll: true});
});
list.addEventListener('keydown', event => {
  if (!activeStar || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key === ' ' && event.target === list && atLimit(!event.shiftKey)) {
    event.preventDefault();
    return;
  }
  const down = ['PageDown', 'End', 'ArrowDown'].includes(event.key);
  const up = ['PageUp', 'Home', 'ArrowUp'].includes(event.key);
  if ((down || up) && atLimit(down)) event.preventDefault();
});
// A short grace period bridges the gap between the moving SVG target and the panel.
function leavePreview(delay = 320) {
  if (!activeStar?.pointer || activeStar.pointer.clicked || leaveTimer || reading()) return;
  leaveTimer = setTimeout(() => {
    leaveTimer = null;
    if (activeStar?.pointer && !reading() && !pendingDive && !panel.matches(':hover') &&
        !(usingKeyboard && panel.contains(document.activeElement))) closePapers();
  }, delay);
}
function stayInPreview() {
  clearTimeout(leaveTimer);
  leaveTimer = null;
}
document.addEventListener('pointermove', event => {
  if (!activeStar?.pointer || activeStar.pointer.clicked || event.pointerType !== 'mouse') return;
  usingKeyboard = false;
  const anchor = activeStar.pointer;
  if (panel.contains(event.target) || event.target.closest('.vos-node-wrap, .vos-label') ||
      Math.hypot(event.clientX - anchor.x, event.clientY - anchor.y) < 18) return stayInPreview();
  // Give slower pointers time to cross the label-sized gap in either direction.
  const dx = event.clientX - anchor.x, dy = event.clientY - anchor.y;
  const progress = anchor.vertical ? dy / (anchor.edge - anchor.y) : dx / (anchor.edge - anchor.x);
  if (progress > 0 && progress < 1 && Math.abs(anchor.vertical ? dx : dy) < 120) {
    stayInPreview();
    leavePreview(650);
  } else leavePreview();
}, {passive: true});
panel.addEventListener('pointerenter', stayInPreview);
panel.addEventListener('pointerleave', () => leavePreview());
document.documentElement.addEventListener('pointerleave', () => leavePreview());
// Reader exits restore scroll position programmatically, which isn't a dismissal.
window.addEventListener('wheel', event => {
  if (!panel.contains(event.target)) leavePreview();
}, {passive: true});
let width = innerWidth;
window.addEventListener('resize', () => {
  if (width !== innerWidth || !stacked.matches || panel.classList.contains('is-floating')) {
    if (activeStar?.pointer) {
      if (!activeStar.pointer.clicked && !reading()) {
        closePapers();
        width = innerWidth;
        return;
      }
      // A pointer in the previous viewport is no longer a useful anchor.
      activeStar.pointer = null;
      map.classList.add('is-browsing');
    }
    positionSource();
  }
  width = innerWidth;
}, {passive: true});

// A reader may have hidden the map during rotation. Restore the panel only
// after its reader has released scroll lock and restored the page position.
const readerLayout = new MutationObserver(() => {
  if (!layoutPending || reading()) return;
  requestAnimationFrame(() => {
    if (!layoutPending || reading()) return;
    positionSource();
    const focus = document.activeElement;
    if (list.contains(focus) && focus !== list) {
      const item = focus.getBoundingClientRect(), frame = list.getBoundingClientRect();
      if (item.top < frame.top || item.bottom > frame.bottom) {
        list.scrollTop += item.top - frame.top - (frame.height - item.height) / 2;
      }
    }
  });
});
for (const el of [document.documentElement, document.body]) {
  readerLayout.observe(el, {attributes:true, attributeFilter:['class']});
}
if ('IntersectionObserver' in window) {
  // Scrolling the page away must not leave the map routing wheel events
  // to a list that can no longer be seen.
  new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting || !activeStar || layoutPending || reading() ||
        !panel.classList.contains('is-floating')) return;
    const bounds = panel.getBoundingClientRect();
    if (bounds.bottom <= 0 || bounds.top >= innerHeight) closePapers();
  }).observe(panel);
}
// The PDF reader and Deep Dives live outside the panel and manage their own Escape.
function dismissOutside(event) {
  if (!selected || panel.contains(event.target) || buttons.some(b => b.contains(event.target))) return;
  if (!event.target.closest('[data-pdf-reader], dialog, #theme-toggle, #vos-term-select, .vos-node-wrap, .vos-label')) closePapers();
}
document.addEventListener('click', dismissOutside);
// WebKit can omit click on plain page backgrounds. Scrolling cancels the pointer.
document.addEventListener('pointerup', event => {
  if (event.pointerType === 'touch' || event.pointerType === 'pen') dismissOutside(event);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Tab') usingKeyboard = true;
  if (!selected || event.key !== 'Escape' || event.defaultPrevented) return;
  if (event.target.closest('[data-pdf-reader], dialog')) return;
  closePapers(true);
});

// Fetch the visualization and D3 in parallel only as the map approaches the viewport.
function loadD3() {
  if (window.d3) return Promise.resolve(window.d3);
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/d3@7.9.0/dist/d3.min.js';
    script.onload = () => resolve(window.d3);
    script.onerror = reject;
    document.head.appendChild(script);
  });
}

async function startMap() {
  const {papers, families, concepts} = JSON.parse(map.querySelector('script[type="application/json"]').textContent);
  const themes = concepts.filter(c => c.kind === 'theme').sort((a,b) => a.label.localeCompare(b.label));
  // The dropdown and the animated map share the same ordered paper IDs.
  themeSelect.add(new Option('Show all themes', ''));
  for (const theme of themes) {
    const scores = theme.paper_scores;
    theme.paperIds = papers.filter(p => scores[p.id] >= .12)
      .sort((a,b) => scores[b.id]-scores[a.id] || b.year-a.year || a.id.localeCompare(b.id))
      .map(p => p.id);
    themeSelect.add(new Option(theme.label, theme.label));
  }
  // Allow a selection even before the visualization finishes downloading.
  const selectWithoutMap = () => {
    const theme = themes.find(t => t.label === themeSelect.value);
    if (!theme) return closePapers();
    map.dispatchEvent(new CustomEvent('theme-papers', {detail:{
      title:theme.label, paperIds:theme.paperIds, x:.5, y:.5, labelX:.5, labelHalfWidth:0
    }}));
  };
  themeSelect.onchange = selectWithoutMap;
  let timer;
  try {
    const [{initializeResearchThemeMap}, d3] = await Promise.race([
      Promise.all([import('./research-theme-map.js' + revision), loadD3()]),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('Map loading timed out')), 12000);
      })
    ]);
    initializeResearchThemeMap(map, d3, {papers, families, concepts});
  } catch (error) {
    console.warn('Using the theme selector without the animation', error);
    mapHost.closest('.map-shell').hidden = true;
    map.querySelector('#vos-selection').textContent = 'Choose a research theme above to browse its papers.';
    themeSelect.onchange = selectWithoutMap;
    if (activeStar) positionSource();
  } finally {
    clearTimeout(timer);
  }
}
if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    observer.disconnect();
    startMap();
  }, {rootMargin: '420px 0px'});
  observer.observe(map);
} else {
  startMap();
}
