export function initializeResearchThemeMap(root, d3) {
  const css = name => {
    const probe = document.createElement('span');
    probe.style.cssText = `display:none;color:var(${name})`;
    root.appendChild(probe);
    const value = getComputedStyle(probe).color;
    probe.remove();
    return value;
  };
  const entropy = new Uint32Array(1);
  if (globalThis.crypto?.getRandomValues) crypto.getRandomValues(entropy);
  else entropy[0] = Math.floor(Math.random()*4294967296);
  const loadSeed = entropy[0] / 4294967296;
  root.dataset.systemSeed = entropy[0].toString(16).padStart(8,'0');
  const seededRandom = salt => d3.randomLcg((loadSeed + salt*.61803398875) % 1);

  const {papers, families, concepts} = JSON.parse(root.querySelector('script[type="application/json"]').textContent);
  const themeConcepts = concepts.filter(concept=>concept.kind==='theme');
  const keywordConcepts = concepts.filter(concept=>concept.kind==='keyword');
  const keywordData = keywordConcepts.map(concept=>({
    label:concept.label,
    lines:concept.lines,
    prevalence:concept.prevalence,
    themes:concept.theme_similarities,
    familyWeights:concept.family_weights
  }));

  const familyColor = {};
  families.forEach((family, i) => familyColor[family] = `var(--viz-series-${i + 1})`);
  const colorChannels = value => {
    const channels=(String(value).match(/[\d.]+/g)||[]).slice(0,3).map(Number);
    if (channels.length<3) return [232,246,255];
    return Math.max(...channels)<=1.01?channels.map(channel=>channel*255):channels;
  };
  const familyRgb = {};
  let constellationTextRgb=[232,246,255];
  const refreshPaletteSources = () => {
    families.forEach((family,i)=>familyRgb[family]=colorChannels(css(`--viz-series-${i+1}`)));
    constellationTextRgb=colorChannels(css('--constellation-text'));
  };
  const blendFamilyWeights = (weights, textRatio=0) => {
    const entries=Object.entries(weights).filter(([family,weight])=>familyRgb[family]&&weight>0);
    if (!entries.length) return `rgb(${constellationTextRgb.map(Math.round).join(',')})`;
    const total=entries.reduce((sum,[,weight])=>sum+weight,0);
    const mixed=[0,1,2].map(channel=>entries.reduce((sum,[family,weight])=>sum+familyRgb[family][channel]*weight,0)/total);
    const lifted=mixed.map((channel,index)=>channel*(1-textRatio)+constellationTextRgb[index]*textRatio);
    return `rgb(${lifted.map(Math.round).join(',')})`;
  };
  const recolorConcept = concept => {
    const darkMode=document.documentElement.dataset.theme==='dark';
    const labelTextRatio=darkMode ? .14 : .08;
    concept.blendColor=blendFamilyWeights(concept.familyWeights,darkMode ? .14 : 0);
    concept.labelColor=blendFamilyWeights(concept.familyWeights,labelTextRatio);
  };
  refreshPaletteSources();

  const nodes = themeConcepts.map(concept => {
    const scores = concept.paper_scores;
    const paperIds = papers.filter(p => scores[p.id] >= .12)
      .sort((a,b) => scores[b.id]-scores[a.id] || b.year-a.year || a.id.localeCompare(b.id))
      .map(p=>p.id);
    return {
      id:concept.label,
      labelLines:concept.lines,
      family:concept.family,
      familyWeights:concept.family_weights,
      prevalence:concept.prevalence,
      weight:d3.sum(papers,p=>scores[p.id]),
      scores, paperIds
    };
  }).sort((a,b)=>b.weight-a.weight || a.id.localeCompare(b.id));

  const linkCandidates = [];
  for (let i=0; i<nodes.length; i++) {
    for (let j=i+1; j<nodes.length; j++) {
      let minSum = 0, maxSum = 0, shared = 0, countA = 0, countB = 0;
      papers.forEach(p => {
        const a = nodes[i].scores[p.id];
        const b = nodes[j].scores[p.id];
        minSum += Math.min(a,b);
        maxSum += Math.max(a,b);
        if (a >= .15) countA++;
        if (b >= .15) countB++;
        if (a >= .15 && b >= .15) shared++;
      });
      if (!shared || !maxSum) continue;
      const jaccard = minSum/maxSum;
      const overlap = shared/Math.max(1,Math.min(countA,countB));
      const weight = .72*jaccard + .28*overlap;
      linkCandidates.push({source:nodes[i].id,target:nodes[j].id,weight,shared});
    }
  }
  linkCandidates.sort((a,b) => b.weight-a.weight || b.shared-a.shared);
  const keptLinkKeys = new Set();
  const nodeDegree = new Map(nodes.map(node=>[node.id,0]));
  const addLink = link => {
    const key=`${link.source}|${link.target}`;
    if (keptLinkKeys.has(key)) return false;
    keptLinkKeys.add(key);
    nodeDegree.set(link.source,nodeDegree.get(link.source)+1);
    nodeDegree.set(link.target,nodeDegree.get(link.target)+1);
    return true;
  };
  linkCandidates.forEach(link => {
    if (keptLinkKeys.size>=34 || link.weight<.15) return;
    if (nodeDegree.get(link.source)<5 && nodeDegree.get(link.target)<5) addLink(link);
  });
  nodes.forEach(node => {
    while (nodeDegree.get(node.id)<2) {
      const next=linkCandidates.find(link => {
        const touches=link.source===node.id||link.target===node.id;
        const other=link.source===node.id?link.target:link.source;
        return touches&&!keptLinkKeys.has(`${link.source}|${link.target}`)&&nodeDegree.get(other)<7;
      });
      if (!next) break;
      addLink(next);
    }
  });
  const keptLinks = linkCandidates.filter(l=>keptLinkKeys.has(`${l.source}|${l.target}`));
  const connectedThemes = new Map(nodes.map(d=>[d.id,new Set([d.id])]));
  keptLinks.forEach(link=>{
    connectedThemes.get(link.source)?.add(link.target);
    connectedThemes.get(link.target)?.add(link.source);
  });
  nodes.forEach(recolorConcept);
  keywordData.forEach(recolorConcept);

  const select = document.getElementById('vos-term-select');
  select.innerHTML = '<option value="">Show all themes</option>' + nodes
    .slice().sort((a,b)=>a.id.localeCompare(b.id))
    .map(d=>`<option value="${d.id}">${d.id}</option>`).join('');

  const legend = document.getElementById('vos-legend');
  const shortFamilyLabel = {
    'Random matrices & spectral methods':'Spectral methods',
    'High dimensional statistics':'High-dimensional stats',
    'Linear regression & linear methods':'Linear methods',
    'Machine learning theory':'ML theory',
    'Information theory & optimality':'Info theory & optimality',
    'Probability & its applications':'Probability & applications'
  };
  legend.innerHTML = families.map((family,index) =>
    `<span class="legend-item" role="listitem" data-family-index="${index}" style="--swatch:${familyColor[family]}">`+
      `<span class="legend-swatch"></span><span class="legend-label legend-label-full">${family}</span>`+
      `<span class="legend-label legend-label-short">${shortFamilyLabel[family]}</span><span class="legend-weight"></span>`+
    `</span>`
  ).join('');
  const legendItems=d3.select(legend).selectAll('.legend-item').data(families);

  const selectionText = document.getElementById('vos-selection');
  let currentSelection = '';
  const motionPreference=window.matchMedia('(prefers-reduced-motion: reduce)');
  let shapeAnimationFrame = 0;
  let animationVisibilityObserver = null;
  let readerObserver = null;
  let animationVisibilityHandler = null;
  let lastRenderedWidth = 0;
  let resizeRenderTimer = null;
  let keywordCloudSelection = null;
  let keywordCloudWidth = 0;
  let mapNodeWrapSelection = null;
  let mapNodeSelection = null;
  let mapLabelSelection = null;
  let mapLinkSelection = null;
  const coarsePointer = window.matchMedia('(pointer: coarse)').matches;

  const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  })[char]);
  function updatePaperDetails(theme) {
    if (!theme) {
      selectionText.innerHTML=coarsePointer
        ? '<strong>All themes.</strong> Tap a theme to see its papers.'
        : '<strong>All themes.</strong> Hover over a theme to explore its papers.';
      return;
    }
    const node=nodes.find(d=>d.id===theme);
    selectionText.innerHTML=`<strong>${escapeHtml(theme)}.</strong> ${node.paperIds.length} related ${node.paperIds.length===1?'paper':'papers'}, ranked by corpus-derived full-text relevance.`;
  }

  function updateLegend(theme) {
    const activeNode=nodes.find(node=>node.id===theme);
    const weights=activeNode?.familyWeights||null;
    const maximum=weights?d3.max(families,family=>weights[family]||0):0;
    legend.classList.toggle('is-reading',Boolean(activeNode));
    legendItems
      .classed('is-leading',family=>Boolean(weights)&&Math.abs((weights[family]||0)-maximum)<1e-8)
      .style('opacity',family=>{
        if (!weights||!maximum) return .68;
        const relative=(weights[family]||0)/maximum;
        return .14+.86*Math.pow(relative,.72);
      })
      .attr('aria-label',family=>weights
        ? `${family}: ${Math.round((weights[family]||0)*100)} percent of ${theme}'s color blend`
        : family);
    legendItems.select('.legend-weight').text(family=>weights?`${Math.round((weights[family]||0)*100)}%`:``);
  }

  function applyHighlight(theme) {
    const connected = theme ? connectedThemes.get(theme) : null;
    mapNodeWrapSelection
      ?.classed('is-muted', d => theme && !connected?.has(d.id))
      .classed('is-selected', d=>d.id===theme);
    mapNodeSelection?.attr('aria-pressed',d=>String(d.id===currentSelection));
    mapLabelSelection?.classed('is-muted', d => theme && !connected?.has(d.id));
    mapLinkSelection?.classed('is-muted', d => {
      if (!theme) return false;
      const s = typeof d.source === 'object' ? d.source.id : d.source;
      const t = typeof d.target === 'object' ? d.target.id : d.target;
      return s !== theme && t !== theme;
    });
    if (keywordCloudSelection) {
      keywordCloudSelection
        .style('opacity',d=>{
          if (!theme) return keywordCloudWidth<520 ? .035+.10*d.prevalence : .075+.17*d.prevalence;
          const score=d.themes[theme]||0;
          return .025+.87*Math.pow(score,.78);
        })
        .style('fill',d=>d.blendColor);
    }
    updateLegend(theme);
    updatePaperDetails(theme);
  }

  function showSelection(theme) {
    currentSelection = theme;
    select.value = theme;
    root.dataset.selectedTheme = theme;
    applyHighlight(theme);
  }

  let hoverTimer;
  function renderMap() {
    clearTimeout(hoverTimer);
    cancelAnimationFrame(shapeAnimationFrame);
    shapeAnimationFrame=0;
    readerObserver?.disconnect();
    animationVisibilityObserver?.disconnect();
    animationVisibilityObserver=null;
    if (animationVisibilityHandler) document.removeEventListener('visibilitychange',animationVisibilityHandler);
    animationVisibilityHandler=null;
    const host = document.getElementById('vos-keyword-map');
    host.innerHTML = '';
    keywordCloudSelection=null;
    mapNodeWrapSelection=null;
    mapNodeSelection=null;
    mapLabelSelection=null;
    mapLinkSelection=null;
    const width = Math.max(220, host.clientWidth || 736);
    keywordCloudWidth=width;
    lastRenderedWidth=Math.round(host.getBoundingClientRect().width);
    const height = width < 520 ? 500 : 560;
    const reduceMotion = motionPreference.matches;
    const random = seededRandom(width<520 ? 2.25 : 1.25);
    const systemRotation = (random()-.5)*Math.PI*.9;
    const svg = d3.select(host).append('svg')
      .attr('viewBox', `0 0 ${width} ${height}`)
      .attr('width', width).attr('height', height)
      .attr('aria-labelledby','vos-svg-title vos-svg-desc');
    svg.append('title').attr('id','vos-svg-title').text('Research theme co-occurrence map');
    svg.append('desc').attr('id','vos-svg-desc').text('Themes are closer and connected when their corpus-derived paper relevance overlaps. Label and node size represent prevalence across the full-text corpus. Colors blend six research families according to empirical relevance. A faint outer cloud shows secondary concepts and brightens by cosine similarity when a theme is selected.');
    const motionLayer = svg.append('g');
    const spaceLayer = motionLayer.append('g').attr('aria-hidden','true');
    const starData=Array.from({length:width<520?26:40},()=>({
      x:14+random()*Math.max(30,width-28),
      y:12+random()*Math.max(30,height-24),
      r:.4+random()*1.05,
      opacity:.14+random()*.32,
      phase:random()*Math.PI*2
    }));
    spaceLayer.selectAll('circle').data(starData).join('circle')
      .attr('class','star-dust').attr('cx',d=>d.x).attr('cy',d=>d.y)
      .attr('r',d=>d.r).attr('opacity',d=>d.opacity*(.85+.15*Math.sin(d.phase)));

    const prevalenceExtent=d3.extent(concepts,d=>d.prevalence);
    const commonLabelFont=d3.scaleSqrt().domain(prevalenceExtent).range(width<520?[7.2,13.1]:[8.4,15.2]);
    const keywordFont=d=>commonLabelFont(d.prevalence);
    const cloudData=keywordData.map((d,i)=>({
      ...d,
      angle:i*2*Math.PI/keywordData.length+systemRotation+(random()-.5)*.08,
      speed:.026,
      angularWobble:.018+random()*.018,
      radialBand:.78+(i%3)*.075,
      floatPhase:random()*Math.PI*2
    }));
    const keywordLabels=motionLayer.append('g').attr('class','keyword-cloud').attr('aria-hidden','true')
      .selectAll('text').data(cloudData).join('text')
      .attr('class','keyword-cloud-label')
      .attr('text-anchor','middle')
      .style('font-size',d=>`${keywordFont(d)}px`)
      .style('fill',d=>d.labelColor);
    keywordLabels.each(function(d){
      const lines=d.lines?.length?d.lines:[d.label];
      const text=d3.select(this);
      lines.forEach((line,index)=>{
        text.append('tspan').attr('x',0)
          .attr('dy',index? '1.04em' : `${-(lines.length-1)*.50}em`)
          .text(line);
      });
    });
    /* Measure after inserting every label to avoid interleaving layout reads and writes. */
    keywordLabels.each(function(d){
      const lines=d.lines?.length?d.lines:[d.label];
      d.textWidth=d3.max(Array.from(this.querySelectorAll('tspan')),span=>span.getComputedTextLength())||50;
      d.textHeight=keywordFont(d)*Math.max(1,lines.length)*1.04;
    });
    const positionKeywordCloud=seconds=>{
      const cx=width/2,cy=height/2;
      keywordLabels.each(function(d){
        const angle=d.angle+seconds*d.speed+d.angularWobble*Math.sin(seconds*.11+d.floatPhase);
        const horizontalRoom=Math.max(42,width/2-(d.textWidth||50)/2-10);
        const rx=horizontalRoom*d.radialBand;
        const ry=(height/2-(width<520?17:22))*d.radialBand;
        const drift=3.5*Math.sin(seconds*.23+d.floatPhase);
        d.cloudX=Math.max((d.textWidth||50)/2+6,Math.min(width-(d.textWidth||50)/2-6,cx+Math.cos(angle)*(rx+drift)));
        d.cloudY=Math.max(d.textHeight/2+5,Math.min(height-d.textHeight/2-5,cy+Math.sin(angle)*(ry+drift*.7)));
      });
      keywordLabels.attr('transform',d=>`translate(${d.cloudX.toFixed(1)},${d.cloudY.toFixed(1)})`);
    };
    positionKeywordCloud(0);
    keywordCloudSelection=keywordLabels;
    applyHighlight(currentSelection);

    const centers = {};
    families.forEach((f,i) => {
      const angle = -Math.PI/2 + systemRotation + i * 2*Math.PI/families.length;
      const radial=.23+random()*.07;
      centers[f] = [width/2 + Math.cos(angle)*width*radial, height/2 + Math.sin(angle)*height*(radial-.02)];
    });

    const simNodes = nodes.map(d => ({
      ...d,
      x:centers[d.family][0] + (random()-.5)*42,
      y:centers[d.family][1] + (random()-.5)*42
    }));
    const simLinks = keptLinks.map(d=>({...d}));
    const radius = d3.scaleSqrt().domain(d3.extent(simNodes,d=>d.weight)).range(width < 520 ? [6,15] : [7,19]);
    const mainThemeBonus=width<520?1.25:1.65;
    simNodes.forEach(d=>{d.labelFontSize=commonLabelFont(d.prevalence)+mainThemeBonus;});
    d3.forceSimulation(simNodes)
      .randomSource(random)
      .force('link',d3.forceLink(simLinks).id(d=>d.id).distance(d=>(width<520?68:92)-18*Math.min(1,d.weight)).strength(d=>.18+.12*d.weight))
      .force('charge',d3.forceManyBody().strength(width<520?-110:-175))
      .force('x',d3.forceX(d=>centers[d.family][0]).strength(.12))
      .force('y',d3.forceY(d=>centers[d.family][1]).strength(.12))
      .force('collide',d3.forceCollide(d=>radius(d.weight)+(width<520?16:24)))
      .stop().tick(width<520?220:260);
    simNodes.forEach(d => { d.x=Math.max(28,Math.min(width-28,d.x)); d.y=Math.max(28,Math.min(height-28,d.y)); });
    simNodes.forEach((d,i) => {
      d.originX=d.x;
      d.originY=d.y;
      d.polySides=4+Math.floor(random()*3);
      d.polyPhase=random()*Math.PI*2;
      d.orbitSpeed=.62+random()*.38;
      d.orbitAmpX=.82+random()*.46;
      d.orbitAmpY=.82+random()*.46;
      d.orbitSecondary=.32+random()*.26;
      d.polyFactors=Array.from({length:d.polySides},()=>.84+random()*.18);
      d.currentBaseX=d.originX;
      d.currentBaseY=d.originY;
      d.currentScale=1;
      d.orbitStrength=1;
      d.targetBaseX=d.originX;
      d.targetBaseY=d.originY;
      d.targetScale=1;
    });

    const familyData=families.map((family,i)=>({family,index:i,phase:random()*Math.PI*2,members:simNodes.filter(d=>d.family===family)})).filter(d=>d.members.length);
    function familyPolygon(group,positions) {
      const points=group.members.map(d=>[positions.get(d.id).x,positions.get(d.id).y]);
      let polygon;
      if (points.length===1) {
        const [x,y]=points[0],phase=group.phase;
        polygon=Array.from({length:5},(_,i)=>[x+Math.cos(phase+i*2*Math.PI/5)*(42+(i%2)*7),y+Math.sin(phase+i*2*Math.PI/5)*(38+((i+1)%2)*6)]);
      } else if (points.length===2) {
        const [a,b]=points,dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy)||1,ux=dx/length,uy=dy/length,px=-uy,py=ux;
        polygon=[
          [a[0]-ux*25+px*30,a[1]-uy*25+py*30],
          [b[0]+ux*25+px*24,b[1]+uy*25+py*24],
          [b[0]+ux*31-px*29,b[1]+uy*31-py*29],
          [a[0]-ux*22-px*25,a[1]-uy*22-py*25]
        ];
      } else {
        const base=d3.polygonHull(points)||points;
        const center=d3.polygonCentroid(base);
        polygon=base.map((point,i)=>{
          const dx=point[0]-center[0],dy=point[1]-center[1],length=Math.hypot(dx,dy)||1,pad=24+(i%2)*5;
          return [point[0]+dx/length*pad,point[1]+dy/length*pad];
        });
      }
      return polygon.map(point=>`${Math.max(4,Math.min(width-4,point[0]))},${Math.max(4,Math.min(height-4,point[1]))}`).join(' ');
    }
    const displayedPositions=new Map(simNodes.map(d=>[d.id,{x:d.x,y:d.y}]));
    const hull=motionLayer.append('g').attr('aria-hidden','true').selectAll('polygon').data(familyData).join('polygon')
      .attr('class','family-polytope')
      .attr('points',d=>familyPolygon(d,displayedPositions))
      .attr('fill',d=>familyColor[d.family]).attr('fill-opacity',.075)
      .attr('stroke',d=>familyColor[d.family]).attr('stroke-opacity',.42);

    function connectionPath(edge,positions) {
      const a=positions.get(edge.source.id), b=positions.get(edge.target.id);
      return `M${a.x.toFixed(1)},${a.y.toFixed(1)}L${b.x.toFixed(1)},${b.y.toFixed(1)}`;
    }
    const link = motionLayer.append('g').selectAll('path').data(simLinks).join('path')
      .attr('class','vos-link')
      .attr('data-source',d=>d.source.id).attr('data-target',d=>d.target.id)
      .attr('aria-label',d=>`${d.source.id} connected to ${d.target.id}`)
      .attr('d',d=>connectionPath(d,displayedPositions))
      .attr('stroke-width',d=>.5+Math.min(2.5,d.weight));
    mapLinkSelection=link;

    /* Only real pointer motion should change a hover. Animated nodes can pass
       under a stationary pointer and generate spurious pointerenter events. */
    let pendingTheme='';
    let lastTouch=-Infinity;
    function cancelHover() {
      clearTimeout(hoverTimer);
      pendingTheme='';
    }
    const themePosition=d=>({
      x:d.targetBaseX/width, y:d.targetBaseY/height,
      labelX:d.targetLabelX/width, labelHalfWidth:d.labelWidth*.6+14
    });
    function chooseTheme(event,d) {
      cancelHover();
      const hover=event.pointerType==='mouse' || (event.type==='click' && event.detail>0 && !coarsePointer);
      showSelection(d.id);
      focusNode(d,hover);
      root.dispatchEvent(new CustomEvent('theme-papers',{detail:{
        title:d.id, paperIds:d.paperIds, keyboard:event.type==='keydown',
        ...themePosition(d),
        pointer:hover ? {x:event.clientX,y:event.clientY,clicked:event.type==='click'} : null
      }}));
    }

    function preview(event,d) {
      if (event.pointerType!=='mouse'||event.buttons||pendingTheme===d.id||performance.now()-lastTouch<600) return;
      // Crossing another moving star on the way to a clicked list must not replace it.
      if (root.classList.contains('has-click-selection')) return;
      cancelHover();
      if (currentSelection===d.id) return;
      pendingTheme=d.id;
      hoverTimer=setTimeout(()=>chooseTheme(event,d),85);
    }

    function bindThemeEvents(selection) {
      selection.on('pointermove',preview)
        .on('pointerleave',cancelHover)
        .on('pointerup', (event,d)=>{
          if (event.pointerType!=='touch' && event.pointerType!=='pen') return;
          if (!event.isPrimary) return;
          lastTouch=performance.now();
          event.stopPropagation();
          chooseTheme(event,d);
        })
        .on('touchend',event=>{
          // The pointerup already opened the list. Suppress the synthetic mouse
          // sequence at the old coordinates as the sheet moves under the finger.
          if (event.cancelable && !event.touches.length && performance.now()-lastTouch<100) {
            event.preventDefault();
          }
        },{passive:false})
        .on('click',(event,d)=>{
          event.stopPropagation();
          if (performance.now()-lastTouch<600) return;
          chooseTheme(event,d);
        });
    }

    d3.select(root).on('papers-closed.map',()=>{
      cancelHover();
      showSelection('');
      focusNode(null);
    });
    select.onchange=event=>{
      const next=simNodes.find(d=>d.id===select.value);
      if (next) chooseTheme(event,next);
      else root.dispatchEvent(new CustomEvent('theme-papers'));
    };

    const ranked = simNodes.slice().sort((a,b)=>b.weight-a.weight);
    ranked.forEach((d,i)=>{
      d.rank=i;
      d.motionSpeed=d.orbitSpeed*.35;
      d.motionAmpX=3*((width<520?8:12)+(i%3)*(width<520?2.2:3.2))*d.orbitAmpX;
      d.motionAmpY=3*((width<520?7:10)+((i+2)%3)*(width<520?2:3))*d.orbitAmpY;
      d.motionRadius=radius(d.weight);
      const points=d.polyFactors.map((factor,index)=>{
        const angle=-Math.PI/2+index*2*Math.PI/d.polySides+d.polyPhase*.08;
        return [Math.cos(angle)*factor*d.motionRadius,Math.sin(angle)*factor*d.motionRadius];
      });
      d.facetPath=d3.line().curve(d3.curveLinearClosed)(points);
    });
    const nodeWrap = motionLayer.append('g').selectAll('g').data(simNodes).join('g')
      .attr('class','vos-node-wrap')
      .attr('transform',d=>`translate(${d.x},${d.y})`);
    mapNodeWrapSelection=nodeWrap;
    nodeWrap.append('circle')
      .attr('class','node-hit-target')
      .attr('r',d=>radius(d.weight)+(width<520?10:13))
      .attr('aria-hidden','true')
      .call(bindThemeEvents);
    nodeWrap.append('path')
      .attr('class','node-depth').attr('d',d=>d.facetPath)
      .attr('transform','translate(4,5)')
      .attr('fill',d=>d.blendColor);
    const node = nodeWrap.append('path')
      .attr('class','vos-node').attr('d',d=>d.facetPath)
      .attr('data-polytope-sides',d=>d.polySides)
      .attr('fill',d=>d.blendColor).attr('fill-opacity',.72)
      .attr('role','button').attr('tabindex',0).attr('aria-controls','topic-papers')
      .attr('aria-pressed',d=>String(d.id===currentSelection))
      .attr('aria-label',d=>`${d.id}, connected to ${d.paperIds.length} papers`)
      .call(bindThemeEvents)
      .on('keydown',(event,d)=>{
        if (event.key!=='Enter'&&event.key!==' ') return;
        event.preventDefault();
        event.stopPropagation();
        chooseTheme(event,d);
      });
    mapNodeSelection=node;
    nodeWrap.append('path')
      .attr('class','node-highlight').attr('d',d=>d.facetPath)
      .attr('transform','translate(-1.5,-1.5) scale(.76)');
    if (!reduceMotion) {
      let lastFrameTime=0;
      /* A single decorative path carries a bounded number of glints along real edges. */
      const glints=motionLayer.insert('path',()=>nodeWrap.node().parentNode)
        .attr('class','link-particles').attr('aria-hidden','true');
      let particleTheme=null, routes=[];
      function drawParticles(seconds) {
        const theme=currentSelection;
        if (theme!==particleTheme) {
          particleTheme=theme;
          glints.style('stroke',theme?familyColor[simNodes.find(d=>d.id===theme).family]:null);
          const edges=theme?simLinks.filter(e=>e.source.id===theme||e.target.id===theme):simLinks;
          const count=Math.min(edges.length,width<520?4:7);
          routes=Array.from({length:count},(_,i)=>edges[Math.floor(i*edges.length/count)]);
        }
        const segments=routes.map((edge,i)=>{
          const reverse=theme===edge.target.id;
          const a=displayedPositions.get((reverse?edge.target:edge.source).id);
          const b=displayedPositions.get((reverse?edge.source:edge.target).id);
          const t=(seconds*(.18+.015*(i%3))+i*.381966)%1;
          const tail=Math.max(0,t-.035);
          const dx=b.x-a.x,dy=b.y-a.y;
          return 'M'+(a.x+tail*dx).toFixed(1)+','+(a.y+tail*dy).toFixed(1)
            +'L'+(a.x+t*dx).toFixed(1)+','+(a.y+t*dy).toFixed(1);
        });
        glints.attr('d',segments.join(''));
      }
      let elapsed=0;
      let lastLabelFrame=-Infinity;
      let lastCloudFrame=-Infinity;
      let mapVisible=true;

      const animateShapes=time=>{
        shapeAnimationFrame=0;
        if (!mapVisible||document.hidden) return;
        const delta=lastFrameTime?Math.min(50,time-lastFrameTime):16.7;
        lastFrameTime=time;
        elapsed+=delta;
        const seconds=elapsed/1000;
        const focusBlend=1-Math.exp(-delta/140);

        simNodes.forEach(d=>{
          d.currentBaseX+=(d.targetBaseX-d.currentBaseX)*focusBlend;
          d.currentBaseY+=(d.targetBaseY-d.currentBaseY)*focusBlend;
          d.currentScale+=(d.targetScale-d.currentScale)*focusBlend;
          if (Number.isFinite(d.targetLabelX)) {
            d.currentLabelX+=(d.targetLabelX-d.currentLabelX)*focusBlend;
            d.currentLabelY+=(d.targetLabelY-d.currentLabelY)*focusBlend;
          }
        });
        nodeWrap.attr('transform',d=>{
          const speed=d.motionSpeed;
          const targetStrength=d.id===currentSelection ? .22 : 1;
          d.orbitStrength+=(targetStrength-d.orbitStrength)*focusBlend;
          const orbitStrength=d.orbitStrength;
          const secondary=d.orbitSecondary;
          const rawX=orbitStrength*d.motionAmpX*((1-secondary)*Math.sin(seconds*speed+d.polyPhase)+secondary*Math.sin(seconds*speed*.41+d.polyPhase*2.1));
          const rawY=orbitStrength*d.motionAmpY*((1-secondary)*Math.cos(seconds*speed*.81+d.polyPhase*1.31)+secondary*Math.sin(seconds*speed*.37+d.polyPhase*.63));
          const margin=d.motionRadius*(d.id===currentSelection?1.5:1)+8;
          const minX=(margin-d.currentBaseX)/d.currentScale;
          const maxX=(width-margin-d.currentBaseX)/d.currentScale;
          const minY=(margin-d.currentBaseY)/d.currentScale;
          const maxY=(height-margin-d.currentBaseY)/d.currentScale;
          const dx=Math.max(minX,Math.min(maxX,rawX));
          const dy=Math.max(minY,Math.min(maxY,rawY));
          const tilt=8*Math.sin(seconds*(speed*.78)+d.polyPhase*.7);
          const squash=.94+.08*(.5+.5*Math.sin(seconds*(speed*.91)+d.polyPhase));
          d.orbitX=dx;
          d.orbitY=dy;
          const point=displayedPositions.get(d.id);
          point.x=d.currentBaseX+dx*d.currentScale;
          point.y=d.currentBaseY+dy*d.currentScale;
          return `translate(${point.x.toFixed(2)},${point.y.toFixed(2)}) scale(${d.currentScale}) rotate(${tilt}) skewX(${tilt*.55}) scale(${squash},1)`;
        });
        labels.attr('transform',d=>`translate(${d.currentLabelX+(d.orbitX||0)*d.currentScale},${d.currentLabelY+(d.orbitY||0)*d.currentScale})`);

        if (time-lastLabelFrame>=120) {
          const animatedLabelItems=[];
          labels.each(function(d){
            if (this.style.display==='none') return;
            animatedLabelItems.push({d,el:this});
          });
          animatedLabelItems.sort((a,b)=>a.d.id===currentSelection?-1:b.d.id===currentSelection?1:a.d.rank-b.d.rank);
          const animatedOccupied=[];
          animatedLabelItems.forEach(({d,el})=>{
            const anchor=el.getAttribute('text-anchor')||'start';
            const x=d.currentLabelX+(d.orbitX||0)*d.currentScale;
            const y=d.currentLabelY+(d.orbitY||0)*d.currentScale;
            const textWidth=(d.labelWidth||0)*(d.id===currentSelection?1.16:1);
            const textHeight=(d.labelHeight||d.labelFontSize)*(d.id===currentSelection?1.16:1);
            const left=anchor==='middle'?x-textWidth/2:anchor==='end'?x-textWidth:x;
            const box={left:left-4,right:left+textWidth+4,top:y-textHeight/2-3,bottom:y+textHeight/2+3};
            const clear=animatedOccupied.every(o=>box.right<o.left||box.left>o.right||box.bottom<o.top||box.top>o.bottom);
            const keep=d.id===currentSelection||clear;
            el.style.visibility=keep?'visible':'hidden';
            if (keep) animatedOccupied.push(box);
          });
          lastLabelFrame=time;
        }

        link.attr('d',d=>connectionPath(d,displayedPositions));
        hull.attr('points',d=>familyPolygon(d,displayedPositions));
        drawParticles(seconds);
        /* The outer keywords move only a few pixels per second. */
        if (time-lastCloudFrame>=65) {
          positionKeywordCloud(seconds);
          lastCloudFrame=time;
        }
        shapeAnimationFrame=requestAnimationFrame(animateShapes);
      };

      const syncAnimationState=()=>{
        const shouldRun=mapVisible&&!document.hidden&&!document.querySelector('dialog.paper-dive[open], body.publication-pdf-reader-open');
        if (shouldRun&&!shapeAnimationFrame) {
          lastFrameTime=0;
          shapeAnimationFrame=requestAnimationFrame(animateShapes);
        } else if (!shouldRun&&shapeAnimationFrame) {
          cancelAnimationFrame(shapeAnimationFrame);
          shapeAnimationFrame=0;
        }
      };
      readerObserver=new MutationObserver(syncAnimationState);
      readerObserver.observe(document.documentElement,{attributes:true,attributeFilter:['class']});
      readerObserver.observe(document.body,{attributes:true,attributeFilter:['class']});
      animationVisibilityHandler=syncAnimationState;
      document.addEventListener('visibilitychange',animationVisibilityHandler);
      if ('IntersectionObserver' in window) {
        animationVisibilityObserver=new IntersectionObserver(entries=>{
          mapVisible=entries[0]?.isIntersecting??true;
          syncAnimationState();
        },{rootMargin:'0px'});
        animationVisibilityObserver.observe(host);
      }
      syncAnimationState();
    }

    const labelData = simNodes.slice().sort((a,b)=>a.rank-b.rank);
    const labels = motionLayer.append('g').selectAll('text').data(labelData).join('text')
      .attr('class','vos-label')
      .style('--label-size',d=>`${d.labelFontSize}px`)
      .style('fill',d=>d.labelColor);
    mapLabelSelection=labels;
    labels.each(function(d){
      const lines=d.labelLines?.length?d.labelLines:[d.id];
      const text=d3.select(this);
      lines.forEach((line,index)=>{
        text.append('tspan').attr('x',0)
          .attr('dy',index? '1.04em' : `${-(lines.length-1)*.50}em`)
          .text(line);
      });
    });
    labels.each(function(d){
      const lines=d.labelLines?.length?d.labelLines:[d.id];
      d.labelWidth=d3.max(Array.from(this.querySelectorAll('tspan')),span=>span.getComputedTextLength())||0;
      d.labelHeight=d.labelFontSize*Math.max(1,lines.length)*1.04;
    });
    const occupied = [];
    labels.each(function(d) {
      const r = radius(d.weight), el = d3.select(this);
      el.style('display',null);
      const candidates = [
        [d.x,d.y-r-5,'middle'], [d.x,d.y+r+14,'middle'],
        [d.x+r+6,d.y+4,'start'], [d.x-r-6,d.y+4,'end'],
        [d.x+r+5,d.y-r-3,'start'], [d.x-r-5,d.y-r-3,'end'],
        [d.x+r+5,d.y+r+12,'start'], [d.x-r-5,d.y+r+12,'end']
      ];
      let placed = false;
      for (const [x,y,anchor] of candidates) {
        el.attr('transform',`translate(${x},${y})`).attr('text-anchor',anchor).style('display',null);
        const left=anchor==='middle'?x-d.labelWidth/2:anchor==='end'?x-d.labelWidth:x;
        const box={left:left-3,right:left+d.labelWidth+3,top:y-d.labelHeight/2-3,bottom:y+d.labelHeight/2+3};
        const inside = box.left>=3 && box.right<=width-3 && box.top>=3 && box.bottom<=height-3;
        const clear = occupied.every(o=>box.right<o.left||box.left>o.right||box.bottom<o.top||box.top>o.bottom);
        if (inside && clear) {
          occupied.push(box);
          d.labelDx=x-d.x;
          d.labelDy=y-d.y;
          d.labelAnchor=anchor;
          d.currentLabelX=x;
          d.currentLabelY=y;
          d.targetLabelX=x;
          d.targetLabelY=y;
          placed=true;
          break;
        }
      }
      d.labelVisible=placed;
      if (!placed) {
        d.labelDx=0;
        d.labelDy=-r-5;
        d.labelAnchor='middle';
        d.currentLabelX=d.x;
        d.currentLabelY=d.y-r-5;
        d.targetLabelX=d.currentLabelX;
        d.targetLabelY=d.currentLabelY;
        el.style('display','none');
      }
    });
    labels.call(bindThemeEvents);

    function focusNode(focus,hover=false) {
      const cx=width/2, cy=height/2;
      let positions=new Map(simNodes.map(d=>[d.id,{x:d.originX,y:d.originY}]));
      if (focus && !hover) {
        const angle=Math.atan2(focus.originY-cy,focus.originX-cx);
        let rotation=-Math.PI/2-angle;
        while (rotation>Math.PI) rotation-=2*Math.PI;
        while (rotation<-Math.PI) rotation+=2*Math.PI;
        rotation=Math.max(-0.30,Math.min(0.30,rotation));
        const cos=Math.cos(rotation), sin=Math.sin(rotation);
        positions=new Map(simNodes.map(d=>{
          const ox=d.originX-cx, oy=d.originY-cy;
          return [d.id,{x:cx+cos*ox-sin*oy,y:cy+sin*ox+cos*oy}];
        }));
        const focused=positions.get(focus.id);
        let tx=(cx-focused.x)*0.68, ty=(cy-focused.y)*0.68;
        const px=[...positions.values()].map(p=>p.x), py=[...positions.values()].map(p=>p.y);
        tx=Math.max(28-d3.min(px),Math.min(width-28-d3.max(px),tx));
        ty=Math.max(28-d3.min(py),Math.min(height-28-d3.max(py),ty));
        positions.forEach(p=>{p.x+=tx;p.y+=ty;});
      }
      simNodes.forEach(d=>{
        const p=positions.get(d.id);
        d.targetBaseX=p.x;
        d.targetBaseY=p.y;
        d.targetScale=d===focus?1.45:1;
        if (reduceMotion) {
          d.currentBaseX=d.targetBaseX;
          d.currentBaseY=d.targetBaseY;
          d.currentScale=d.targetScale;
        }
      });
      if (reduceMotion) {
        nodeWrap.attr('transform',d=>`translate(${d.currentBaseX},${d.currentBaseY}) scale(${d.currentScale})`);
        hull.attr('points',d=>familyPolygon(d,positions));
        link.attr('d',d=>connectionPath(d,positions));
      }
      labels.interrupt().style('visibility',null).classed('is-hovered',d=>d===focus).style('display',null);
      const labelTargets=new Map();
      const visibleLabels=new Set();
      const occupiedLabels=[];
      const labelElements=new Map();
      labels.each(function(d){labelElements.set(d.id,this);});
      labelData.slice().sort((a,b)=>a===focus?-1:b===focus?1:a.rank-b.rank).forEach(d=>{
        if (d!==focus&&!d.labelVisible) return;
        const p=positions.get(d.id), el=labelElements.get(d.id);
        let x=p.x+d.labelDx, y=p.y+d.labelDy, anchor=d.labelAnchor;
        const textWidth=(d.labelWidth||0)*(d===focus?1.16:1);
        const textHeight=(d.labelHeight||d.labelFontSize)*(d===focus?1.16:1);
        if (d===focus) {
          x=Math.max(textWidth/2+4,Math.min(width-textWidth/2-4,p.x));
          y=Math.max(textHeight/2+4,p.y-radius(d.weight)*1.45-8-textHeight/2);
          anchor='middle';
        }
        const left=anchor==='middle'?x-textWidth/2:anchor==='end'?x-textWidth:x;
        const box={left:left-3,right:left+textWidth+3,top:y-textHeight/2-3,bottom:y+textHeight/2+3};
        const inside=box.left>=2&&box.right<=width-2&&box.top>=2&&box.bottom<=height-2;
        const clear=occupiedLabels.every(o=>box.right<o.left||box.left>o.right||box.bottom<o.top||box.top>o.bottom);
        if (d===focus||(inside&&clear)) {
          visibleLabels.add(d.id);
          occupiedLabels.push(box);
          labelTargets.set(d.id,{x,y,anchor});
        }
      });
      labels.style('display',d=>visibleLabels.has(d.id)?null:'none')
        .attr('text-anchor',d=>(labelTargets.get(d.id)||{anchor:d.labelAnchor}).anchor)
        .each(function(d){
          const target=labelTargets.get(d.id)||{x:positions.get(d.id).x,y:positions.get(d.id).y};
          d.targetLabelX=target.x;
          d.targetLabelY=target.y;
          if (reduceMotion) {
            d.currentLabelX=target.x;
            d.currentLabelY=target.y;
            d3.select(this).attr('transform',`translate(${target.x},${target.y})`);
          }
        });
    }

    showSelection(currentSelection);
    const active=simNodes.find(d=>d.id===currentSelection);
    if (active) {
      focusNode(active,!root.classList.contains('is-browsing'));
      root.dispatchEvent(new CustomEvent('theme-position',{detail:themePosition(active)}));
    }
  }

  renderMap();
  if (motionPreference.addEventListener) motionPreference.addEventListener('change',renderMap);
  else motionPreference.addListener(renderMap);
  showSelection('');
  const mapHost=document.getElementById('vos-keyword-map');
  const scheduleResizeRender=nextWidth=>{
    if (Math.abs(nextWidth-lastRenderedWidth)<2) return;
    clearTimeout(resizeRenderTimer);
    resizeRenderTimer=setTimeout(()=>{
      const settledWidth=Math.round(mapHost.getBoundingClientRect().width);
      if (Math.abs(settledWidth-lastRenderedWidth)>=2) renderMap();
    },140);
  };
  if ('ResizeObserver' in window) {
    new ResizeObserver(entries=>{
      const nextWidth=Math.round(mapHost.getBoundingClientRect().width);
      scheduleResizeRender(nextWidth);
    }).observe(mapHost);
  } else {
    window.addEventListener('resize',()=>scheduleResizeRender(Math.round(mapHost.getBoundingClientRect().width)),{passive:true});
  }
  let activeThemeMode=document.documentElement.dataset.theme||'light';
  const refreshRenderedPalette=()=>{
    refreshPaletteSources();
    nodes.forEach(recolorConcept);
    keywordData.forEach(recolorConcept);
    keywordCloudSelection?.each(recolorConcept).style('fill',d=>d.labelColor);
    mapNodeWrapSelection?.each(recolorConcept);
    mapNodeWrapSelection?.select('.node-depth').attr('fill',d=>d.blendColor);
    mapNodeSelection?.attr('fill',d=>d.blendColor);
    mapLabelSelection?.each(recolorConcept).style('fill',d=>d.labelColor);
  };
  new MutationObserver(()=>{
    const nextThemeMode=document.documentElement.dataset.theme||'light';
    if (nextThemeMode===activeThemeMode) return;
    activeThemeMode=nextThemeMode;
    requestAnimationFrame(refreshRenderedPalette);
  }).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
}
