// All numerical comparisons use saved forecasts. Only the small explanatory demos are synthetic.
let dir;
const one=(el,s)=>el.querySelector(s), all=(el,s)=>Array.from(el.querySelectorAll(s));
const labels=['Model predictions','ACI','Rolling calibration','Split 20%','Split 50%'];
const color=i=>`var(--m${i})`, fx=(x,n=2)=>Number(x).toFixed(n), pct=(x,n=2)=>fx(100*x,n)+'%';
const arr=(n,f)=>Array.from({length:n},(_,i)=>f(i)), clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const jsonCache=new Map(), bins=new Map();
function cached(map,key,get,limit=24){
  if(!map.has(key)){
    if(map.size>=limit)map.delete(map.keys().next().value);
    map.set(key,get().catch(e=>{map.delete(key);throw e;}));
  }
  return map.get(key);
}
async function read(name){
  const response=await fetch(dir+name);
  if(!response.ok) throw Error(name);
  return response;
}
const data=name=>cached(jsonCache,name,async()=> (await read(name+'.json')).json());
const bytes=name=>cached(bins,name,async()=>{
  const stream=(await read(name+'.bin')).body.pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
},6);
const btn=(label,act,extra='')=>`<button type="button" data-act="${act}" ${extra}>${label}</button>`;
const line=(text,extra='')=>`<p class="explain ${extra}">${text}</p>`;
const row=(a,cls='')=>`<div class="row ${cls}">${a}</div>`;
const chart=(content,w,h,alt)=>`<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${alt}" xmlns="http://www.w3.org/2000/svg">${content}</svg>`;
const txt=(x,y,t,c='var(--muted)',a='middle',size=11)=>`<text x="${x}" y="${y}" font-size="${size}" text-anchor="${a}" fill="${c}">${t}</text>`;
const path=(d,c,width=1.6,dash='')=>`<path d="${d}" stroke="${c}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round" fill="none" stroke-dasharray="${dash}"/>`;
const circle=(x,y,r,c)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const dots=(num,f)=>arr(num,f).join('');
const key=(i,name=labels[i])=>`<span class="key" style="--key:${color(i)}">${name}</span>`;
const action=(el,name,f)=>one(el,`[data-act="${name}"]`).onclick=f;
const bar=(name,min,max,value,title,step=1)=>`<label class="slide"><span>${title}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${value}" data-slider="${name}"><output></output></label>`;
function slider(el,name,f){
  const ctl=one(el,`[data-slider="${name}"]`);
  const set=v=>{ctl.value=v;ctl.nextElementSibling.textContent=f(+ctl.value)};
  ctl.oninput=()=>set(ctl.value);
  set(ctl.value);
  return set;
}
const choices=(k,opts,sel=0)=>`<div class="seg" role="group" aria-label="${k}" data-picker="${k}">${opts.map((x,i)=>btn(x,i,`aria-pressed="${i===sel}"`)).join('')}</div>`;
function bind(el,k,f){
  const xs=all(el,`[data-picker="${k}"] button`);
  const set=i=>{xs.forEach((x,j)=>x.setAttribute('aria-pressed',i===j));f(i)};
  xs.forEach((x,i)=>x.onclick=()=>set(i));return set;
}
// Milliseconds per round or historical prompt at 1×.
const playbackMs={motivation:1120,prompt:2560,sample:2560,trajectory:160,mask:108};
function clock(el,n,init,render,rate=playbackMs.trajectory){
  el.innerHTML=btn('◀','prev','aria-label="Previous round"')+btn('Play','play')+btn('▶','next','aria-label="Next round"')+bar('rd',1,n,init,'Round')+`<select aria-label="Playback speed"><option value="2">½×</option><option selected value="1">1×</option><option value=".5">2×</option><option value=".25">4×</option></select>`;
  const first=()=>Number(one(el,"input").min);
  let round=init,timer=null,speed=one(el,'select'),play=one(el,'[data-act="play"]');
  function pause(){clearTimeout(timer);timer=null;play.textContent=round===n?'Replay':'Play'}
  function show(r){round=r;one(el,'[data-act="prev"]').disabled=r===first();one(el,'[data-act="next"]').disabled=r===n;if(r===n||!timer)pause();render(r);return r+' / '+n}
  const move=slider(el,'rd',show),jump=r=>{pause();move(clamp(r,first(),n))};
  one(el,'input').addEventListener('input',pause);
  action(el,'prev',()=>jump(round-1));action(el,'next',()=>jump(round+1));
  function tick(){
    if(document.hidden||!el.closest('dialog').open||!el.closest('section').classList.contains('dv-open')||el.closest('details:not([open])'))return pause();
    if(round===n)return pause();
    move(round+1);
    if(round<n)timer=setTimeout(tick,(typeof rate==='function'?rate():rate)*Number(speed.value));
  }
  play.onclick=()=>{if(timer)return pause();if(round===n)move(first());play.textContent='Pause';timer=setTimeout(tick,(typeof rate==='function'?rate():rate)*Number(speed.value))};
  el.closest('dialog').addEventListener('close',pause);
  return {jump,pause,get:()=>round};
}
async function grow(el){
  const films=await data('motivation');
  const tick='<svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true"><path d="M2.7 8.4l3.4 3.4 7.3-8" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>';
  const cross='<svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.6 3.6l8.8 8.8m0-8.8l-8.8 8.8" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" fill="none"/></svg>';
  const outcome=ok=>'<i class="result '+(ok?'hit':'miss')+'" aria-hidden="true">'+(ok?tick:cross)+'</i>';
  el.innerHTML=`<div class="filmstrip"></div>
    <div class="filmkey"><span>Six rounds selected to illustrate misses.</span><span>${outcome(true)} Covered</span><span>${outcome(false)} Missed</span></div>
    <div class="row between"><div class="info" role="status"></div><div class="row">${btn('Pause','auto')}${btn('Reveal rating','reveal')}${btn('Start over','reset')}</div></div>`;
  const dive=el.closest('dialog'), section=el.closest('section');
  const auto=one(el,'[data-act="auto"]'),reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const interval=playbackMs.motivation;
  let i=0, playing=!reduce.matches, inView=false, timer, progress;
  function visible(){
    return dive.open && section.classList.contains('dv-open') && inView && !document.hidden;
  }
  function stopClock(){
    clearTimeout(timer);
    progress?.cancel();
    progress=null;
  }
  function schedule(){
    stopClock();
    if(!playing || !visible() || i>=films.length)return;
    if(!reduce.matches){
      progress=one(nodes[i],'.pace').animate(
        [{transform:'scaleX(0)'},{transform:'scaleX(1)'}],
        {duration:interval,easing:'linear',fill:'forwards'}
      );
    }
    timer=setTimeout(()=>{
      if(!playing || !visible())return;
      i++;draw();
    },interval);
  }
  function manual(index){
    playing=false;
    i=Math.min(index,films.length);
    draw();
  }
  const nodes=films.map((f,j)=>{
    const b=document.createElement('button');
    b.type='button';b.dataset.j=j;
    b.onclick=()=>manual(j);
    one(el,'.filmstrip').appendChild(b);
    return b;
  });
  function draw(){
    nodes.forEach((b,j)=>{
      const {round,movie,rating,range:[lo,hi]}=films[j];
      const known=j<i,next=j===i,hit=lo<=rating&&rating<=hi;
      const verdict=hit?'covered':'missed';
      const limits=lo+'–'+hi;
      const state=known?'seen':next?'next':'pending';
      // Keep every unchanged card in place while the active pair transitions.
      if(b.className===state)return;
      const revealed=b.classList.contains('next') && known;
      const upcoming=b.classList.contains('pending') && next;
      b.className=state;
      b.setAttribute('aria-pressed',next);
      b.setAttribute('aria-label',`Round ${round}, ${movie}. ${known||next?'Model interval '+limits+' stars. ':''}${known?'Viewer rating '+rating+' stars, '+verdict+'. ':''}Go to this round.`);
      b.innerHTML=`<small>Round ${round}</small><b>${movie}</b>
        <span class="limits">${known||next?limits:'···'}</span>
        <span class="actual">${known?'<span class="stars">'+rating+' ★</span>'+outcome(hit):next?'? ★':'&nbsp;'}<i aria-hidden="true" class="pace"></i></span>`;
      if(reduce.matches)return;
      const ease='cubic-bezier(.2,.75,.25,1)';
      if(revealed){
        one(b,'.stars').animate([{opacity:0,transform:'translateY(5px)'},{opacity:1,transform:'none'}],
          {duration:280,easing:ease});
        one(b,'.result').animate([{opacity:0,transform:'scale(.55)'},{opacity:1,transform:'scale(1.08)',offset:.72},{opacity:1,transform:'scale(1)'}],
          {delay:100,duration:260,fill:'backwards',easing:ease});
      }
      if(upcoming){
        one(b,'.limits').animate([{opacity:0,transform:'translateY(4px)'},{opacity:1,transform:'none'}],
          {delay:125,duration:310,fill:'backwards',easing:ease});
      }
    });
    one(el,'.info').innerHTML=i===films.length?'<b>Round 101</b> · 121 ratings in the updated prompt':`<b>Round ${films[i].round}</b> · ${20+films[i].round-1} ratings in the prompt`;
    const done=i===films.length;
    if(done)playing=false;
    one(el,'[data-act="reveal"]').disabled=done;
    auto.textContent=done?'Replay':playing?'Pause':(i?'Resume':'Play');
    schedule();
  }
  action(el,'auto',()=>{
    if(i===films.length)i=0;
    playing=!playing;draw();
  });
  action(el,'reveal',()=>manual(i+1));
  action(el,'reset',()=>manual(0));
  // Count only time spent looking at the example. Explicit pauses persist on return.
  new IntersectionObserver(([entry])=>{
    inView=entry.isIntersecting && entry.intersectionRatio>=.5;
    schedule();
  },{root:one(dive,'.dv-scroll'),threshold:[0,.5]}).observe(one(el,'.filmstrip'));
  new MutationObserver(schedule).observe(section,{attributes:true,attributeFilter:['class']});
  new MutationObserver(()=>{
    if(dive.open){i=0;playing=!reduce.matches;draw();}
    else stopClock();
  }).observe(dive,{attributes:true,attributeFilter:['open']});
  document.addEventListener('visibilitychange',schedule);
  reduce.addEventListener('change',()=>{if(reduce.matches)manual(i)});
  draw();
}
function contrast(el){
  // Each position is one of the same 100 ratings in both diagrams.
  const ratings=split=>`<div class="rating-use">${['In the prompt','For calibration'].map((label,row)=>{
    const count=split?(row?20:80):100;
    const strip=dots(100,i=>`<i${!split||(row?i>=80:i<80)?' class="used"':''}></i>`);
    return `<div style="--role:${color(row?2:0)}"><span>${label}</span><div aria-hidden="true">${strip}</div><b>${count}</b></div>`;
  }).join('')}</div>`;
  const headings='<div class="cycle-label"><span>Round</span><span>Prediction set</span><span>Coverage</span></div>';
  const cycle=dots(10,i=>{
    const full=(i+1)%5!==0;
    return `${i===5?headings:''}<div class="${full?'rc-all':'rc-none'}"><span>${i+1}</span><b>${full?'All':'∅'}</b><span>${full?'100%':'0%'}</span></div>`;
  });
  el.innerHTML=`<div class="rc-overview">
    <p><strong>Split CP.</strong> Suppose we reserve the last 20 of a viewer’s first 100 ratings for calibration. The LLM then predicts the 101st rating with <strong>just 80 ratings in its prompt</strong>.</p>
    ${ratings(true)}
    <p><strong>Adaptive conformal inference (ACI)</strong> allows us to update the prompt after each rating. However, even with 80% coverage in the long run, <strong>coverage at a given round can be zero</strong>.</p>
    <p>For example, the following hypothetical rule achieves 80% coverage for any sequence of ratings. It predicts all possible ratings except on every fifth round, when it returns the empty set.</p>
    <div class="coverage-cycle" role="img" aria-label="In this hypothetical example, the prediction set contains every rating on rounds 1 through 4 and 6 through 9, and is empty on rounds 5 and 10.">
      ${headings}${cycle}
    </div>
    <p>None of the ten prediction sets is informative.</p>
    <div class="rolling-example">
      <p><strong>Rolling calibration.</strong> For each of the first 100 movies, we restore the prompt used to predict its rating. Using this same prompt, we compare the score of the viewer’s actual rating with that of a candidate rating for the 101st movie.</p>
      ${ratings(false)}
      <p>All 100 ratings thus contribute to both in-context learning and calibration. Under exchangeability of the prediction tasks, we obtain a <strong>marginal coverage guarantee at each round</strong>.</p>
    </div>
  </div>`;
}

// Vector illustrations adapted from the authors' MovieLens drawing in Figure 2.3.
function movieArtwork(){
  const pictures={
    Alien:`<rect width="80" height="58" fill="#972f3e"/>
      <path d="M50 28 80 15V55L50 39Z" fill="#f3aa60"/>
      ${[19,41].map(x=>`<g transform="translate(${x} 16)"><circle r="11" fill="#ffdb90"/><path d="M-6 0H6M0-6V6" stroke="#923747" stroke-width="5" stroke-dasharray="3 6"/></g>`).join('')}
      <rect x="11" y="27" width="37" height="17" rx="3" fill="#ffd182"/>
      <path d="M47 32 56 27V43L47 38Z" fill="#fff4bf"/>
      <path d="M17 34H31" stroke="#90323c" stroke-width="4"/><path d="M19 54 29 43 39 54" stroke="#ffd182" stroke-width="3" fill="none"/>`,
    Crank:`<rect width="80" height="58" fill="#f1a469"/><circle cx="23" cy="19" r="12" fill="#ffe7aa"/>
      <path d="M0 32 16 26 34 36 52 28 80 35V58H0Z" fill="#b55f5d"/>
      <path d="M0 44H6V38H16V43H31V36H44V44H46V28H57V44H65V32H75V44H80V58H0Z" fill="#453e55"/>
      <path d="M59 37 61 12M50 14Q60 8 71 13M55 19Q59 9 67 18M55 8Q62 14 66 9M69 39 70 21M62 23Q71 17 78 21M65 27Q70 18 76 26" stroke="#453e55" stroke-width="2.7" fill="none"/>
      <path d="M18 52H41M53 52H60" stroke="#ebc290" stroke-width="2"/>`,
    Contact:`<rect width="80" height="58" fill="#0e3650"/><path d="M0 49 18 42 37 49 60 38 80 43V58H0Z" fill="#36778b"/>
      ${[[6,8],[24,13],[46,4],[22,28],[59,17],[54,29],[73,33],[6,30],[47,23],[75,8]].map(([x,y])=>circle(x,y,1.3,'#c7f5ff')).join('')}
      <path d="M64 2 65 8 71 9 65 10 64 16 63 10 57 9 63 8Z" fill="#ffe9ab"/>
      <path d="M18 54 31 32 44 54M10 9 40 11 47 40" stroke="#f4ce82" stroke-width="3" fill="none"/>
      <path d="M8 8Q10 39 49 42Z" fill="#ecf8ff"/><circle cx="40" cy="11" r="3" fill="#edbd4c"/>`,
    'Easy A':`<rect width="80" height="58" fill="#ecbb60"/><circle cx="41" cy="17" r="10" fill="#ffe7a1"/>
      <path d="M0 34 22 17 41 32 64 15 80 33V58H0Z" fill="#518875"/>
      <path d="M0 34H80V58H0Z" fill="#1e5145"/><path d="M0 36 9 8 18 36ZM11 44 19 16 27 44ZM55 41 63 13 71 41ZM64 32 72 4 80 32Z" fill="#163f37"/>
      <path d="M36 32H44M34 36H46M30 41H50M25 47H55M18 55H62" stroke="#cb9a61" stroke-width="3"/>
      <path d="M21 58 38 31M59 58 42 31" stroke="#f9d79a" stroke-width="2.5"/>`,
    Jade:`<rect width="80" height="58" fill="#18284a"/>${dots(10,c=>dots(3+(c*7+3)%5,i=>`<path transform="translate(${6+7.5*c} ${7+i*7})" d="M0-2V2${(c+2*i)%3?'M-2.2 0H2.2':''}" stroke="${['#37836c','#47a38c','#67d6a0','#a3e9b7','#caffe7'][(c+2*i)%5]}" stroke-width="1.9"/>`))}`,
    'Iron Man':`<rect width="80" height="58" fill="#2b2634"/><path d="M3 3H77V55H3Z" fill="#9c2c27"/>
      ${[26,21,16,12,8].map((r,i)=>`<polygon points="${arr(8,j=>[fx(40+r*Math.cos(j*Math.PI/4),1),fx(29+r*Math.sin(j*Math.PI/4),1)]).join(' ')}" fill="${['#e68c32','#502c3c','#f3cd7c','#284558','#def7ff'][i]}"/>`).join('')}`
  };
  return name=>`<svg viewBox="0 0 80 58" aria-hidden="true">${pictures[name]}</svg>`;
}
const pastAgent=`<svg class="past-agent" viewBox="0 0 96 98" aria-hidden="true">
  <rect x="2" y="56" width="92" height="23" rx="6" fill="#71a8a4"/>
  <rect x="10" y="40" width="76" height="55" rx="16" fill="#f6fbfa" stroke="#71a8a4" stroke-width="3.5"/>
  <rect x="23" y="50" width="56" height="34" rx="12" fill="#476877"/>
  <g fill="#bcf2e3"><circle cx="43" cy="63" r="4.2"/><circle cx="66" cy="63" r="4.2"/></g>
  <path d="M48 70Q54 77 61 70" fill="none" stroke="#ccf6ee" stroke-width="2" stroke-linecap="round"/>
  <g transform="rotate(6 49 26)"><path d="M20 5H79V34L68 45H20Z" fill="#ffec9b" stroke="#d2ad4a" stroke-width="1.7"/><path d="M79 34H68V45Z" fill="#deba57"/>
  <text class="round-tag" x="49" y="33" text-anchor="middle" font-size="26" font-weight="700" fill="#132f42"></text></g></svg>`;

async function movie(el){
  const {rows,bits}=await data('movie');
  const totals=bits.map(m=>m.split('1').length-1);
  const index=arr(100,i=>rows.findIndex(x=>x.round===i+1));
  const movieArt=movieArtwork();
  const films=[...rows,{round:101,movie:'Iron Man'}].map(({round,movie},i)=>{
    const face=`<small><span>Round </span>${round}</small>${movieArt(movie)}<em>${movie}</em>`;
    return i===rows.length?`<div class="new-film">${face}</div>`:btn(face,'film-'+i,`aria-label="Restore the prompt at round ${round} for ${movie}"`);
  }).join('');
  const panel=`<div class="film-score">
    <div class="movie-title"></div><div class="movie-rating"></div>
    <div class="movie-axis" aria-hidden="true"><div class="interval"></div>
      <div class="estimate"></div><div class="rating-star">★</div>
      ${dots(10,j=>`<span style="left:${j*100/9}%">${(j+1)/2}</span>`)}</div>
    <div class="movie-pred"></div><div class="movie-score"></div></div>`;
  el.innerHTML=`<p>For each earlier movie, we use <strong>the same historical prompt</strong> to score the viewer’s rating of that movie and a candidate rating for <em>Iron Man</em>. A higher score for <em>Iron Man</em> counts against the candidate rating.</p>
    <div class="movie-controls">${bar('rating',.5,5,3,'Candidate rating for Iron Man',.5)}
      <div class="movie-play">${btn('‹','back','aria-label="Previous historical prompt"')}${btn('Pause','motion')}${btn('›','forward','aria-label="Next historical prompt"')}</div>
    </div>
    <div class="reel" role="group" aria-label="Five historical movies and the movie at round 101">${films}</div>
    <div class="prompt-fork">
      <div class="shared-prompt">${pastAgent}<div><b></b><small></small></div></div>
      <div class="two-arrows" aria-hidden="true">${dots(2,()=>`<svg viewBox="0 0 100 24" preserveAspectRatio="none">
        <path d="M100 0V2Q100 8 92 8H8Q0 8 0 15V20" pathLength="1" vector-effect="non-scaling-stroke" />
        <path class="pulse" d="M100 0V2Q100 8 92 8H8Q0 8 0 15V20" pathLength="1" vector-effect="non-scaling-stroke"/></svg>`)}</div>
      <div class="film-pair">${panel}${panel}</div>
      <div class="vote-result"></div>
    </div>
    <div class="row between tally"></div>
    <div class="votes" role="group" aria-label="All 100 comparisons in chronological order"></div>
    <div class="explain">Filled squares count against the candidate rating. The five outlined squares correspond to the five historical prompts shown above.</div>
    <div class="ratinglist"></div>
    ${row(btn('Reveal rating','actual')+'<span class="verdict" role="status"></span>')}`;

  const filmButtons=all(el,'.reel button'),panels=all(el,'.film-score'),shared=one(el,'.shared-prompt');
  const slots=index.map((j,i)=>{
    const cell=document.createElement(j<0?'i':'button');
    if(j>=0){
      cell.type='button';
      cell.onclick=()=>select(j);
      cell.setAttribute('aria-label','Show comparison for round '+(i+1));
    }
    one(el,'.votes').appendChild(cell);
    return cell;
  });
  const dive=el.closest('dialog'),section=el.closest('section'),motion=one(el,'[data-act="motion"]');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let current=0,playing=!reduced.matches,inView=false,timer,shown=false,y=3;
  const running=()=>playing&&inView&&dive.open&&section.classList.contains('dv-open')&&!document.hidden;
  const animations=[];
  function stop(){
    clearTimeout(timer);
    animations.splice(0).forEach(x=>x.cancel());
  }
  function animate(node,frames,duration,delay=0,easing='ease-out'){
    if(!reduced.matches)animations.push(node.animate(frames,{duration,delay,easing,fill:'backwards'}));
  }
  function schedule(){
    clearTimeout(timer);
    if(!running())return;
    timer=setTimeout(()=>{
      if(!running())return;
      current=(current+1)%rows.length;
      draw(true);
    },playbackMs.prompt);
  }
  function pause(){
    playing=false;stop();motion.textContent='Play';
  }
  function select(i){
    pause();current=(i+rows.length)%rows.length;draw(false);
  }
  function results(){
    one(el,'.ratinglist').innerHTML=[0,2].map(j=>`<div>${key(j)}<div>${dots(10,i=>{
      const included=j?totals[i]<80.8:i>=6&&i<=8;
      return `<span class="${shown&&i===5?'observed':''}" style="--key:${included?color(j):'var(--muted)'}" data-in="${included}">${(i+1)/2}</span>`;
    })}</div></div>`).join('');
    one(el,'.verdict').textContent=shown?'Viewer’s rating 3 ★ · Covered by rolling calibration':'';
  }
  function draw(moving){
    stop();
    const r=rows[current],k=2*y-1,marks=bits[k],total=totals[k],counts=marks[r.round-1]==='1';
    filmButtons.forEach((b,j)=>b.setAttribute('aria-pressed',j===current));
    one(shared,'.round-tag').textContent=r.round;
    one(shared,'b').textContent='Prompt at round '+r.round;
    one(shared,'small').textContent=`20 initial ratings + ${r.round-1} earlier ratings`;
    const pos=v=>100*(v-.5)/4.5;
    panels.forEach((p,j)=>{
      const [lo,pred,hi]=j?r.query:r.triple,rating=j?y:r.rating;
      one(p,'.movie-title').textContent=j?'Iron Man':r.movie;
      one(p,'.movie-rating').innerHTML=(j?'Candidate':'Viewer’s rating')+` <b>${rating} ★</b>`;
      p.style.setProperty('--lo',pos(lo)+'%');
      p.style.setProperty('--hi',pos(hi)+'%');
      p.style.setProperty('--point',pos(pred)+'%');
      p.style.setProperty('--rating',pos(rating)+'%');
      one(p,'.movie-pred').innerHTML=`<span>Prediction <b>${pred}</b></span> <span>Range <b>${lo}–${hi}</b></span>`;
      one(p,'.movie-score').textContent='Score '+fx(j?r.scores[k]:r.observed);
    });
    const score=r.scores[k],rel=r.observed>score?'&gt;':r.observed<score?'&lt;':'=';
    one(el,'.vote-result').innerHTML=`<b>${fx(r.observed)} ${rel} ${fx(score)}</b>${score===r.observed?' (randomized tie)':''} · <span>${counts?'Counts':'Does not count'} against ${y} ★</span>`;
    one(el,'.tally').innerHTML=`<b>${total} of 100 comparisons count against ${y} ★</b><strong>${total} ${total<80.8?'&lt;':'≥'} 80.8 · ${total<80.8?'Included':'Excluded'}</strong>`;
    slots.forEach((cell,i)=>{
      cell.className='v'+marks[i];
      cell.title=`Round ${i+1} · ${marks[i]==='1'?'Counts':'Does not count'} against ${y} ★`;
      if(index[i]>=0)cell.setAttribute('aria-pressed',index[i]===current);
    });
    if(moving&&!reduced.matches){
      const appear=[{opacity:.12,transform:'translateY(-3px)'},{opacity:1,transform:'translateY(0)'}];
      animate(shared,appear,310);
      all(el,'.pulse').forEach(branch=>animate(branch,[{strokeDashoffset:1.14,opacity:0},{opacity:1,offset:.18},{opacity:1,offset:.75},{strokeDashoffset:0,opacity:0}],510,130,'ease-in-out'));
      panels.forEach(p=>animate(one(p,'.movie-score'),appear,280,480));
      animate(one(el,'.vote-result'),appear,290,650);
      animate(slots[r.round-1],[{transform:'scale(1)'},{transform:'scale(1.28)'},{transform:'scale(1)'}],490,790);
    }
    schedule();
  }
  filmButtons.forEach((b,j)=>b.onclick=()=>select(j));
  action(el,'back',()=>select(current-1));
  action(el,'forward',()=>select(current+1));
  action(el,'motion',()=>{
    if(playing)return pause();
    playing=true;motion.textContent='Pause';draw(true);
  });
  action(el,'actual',e=>{pause();shown=!shown;e.currentTarget.textContent=shown?'Hide rating':'Reveal rating';results()});
  slider(el,'rating',v=>{if(v!==y)pause();y=v;draw(false);return v+' ★'});
  results();
  motion.textContent=playing?'Pause':'Play';
  const sync=()=>{if(!running())stop();else schedule()};
  new IntersectionObserver(([entry])=>{
    const next=entry.isIntersecting && entry.intersectionRatio>=.55;
    if(next===inView)return;
    inView=next;
    if(running())draw(true);else stop();
  },{root:one(dive,'.dv-scroll'),threshold:[0,.55]}).observe(one(el,'.prompt-fork'));
  new MutationObserver(sync).observe(section,{attributes:true,attributeFilter:['class']});
  dive.addEventListener('close',stop);
  new MutationObserver(sync).observe(dive,{attributes:true,attributeFilter:['open']});
  document.addEventListener('visibilitychange',sync);
  reduced.addEventListener('change',()=>{if(reduced.matches)pause()});
}
function averaging(el){
  // These are the two directions of averaging, not observed coverage rates.
  const diagrams=[2,1].map((j,side)=>{
    const c=color(j),x=i=>22+17*i,y=i=>17+12*i;
    const strip=side?`<rect x="14" y="35" width="118" height="12" rx="6" fill="${c}" opacity=".15"/>`:
      `<rect x="66" y="8" width="14" height="66" rx="7" fill="${c}" opacity=".15"/>`;
    const grid=dots(5,r=>dots(7,i=>{
      const on=side?r===2:i===3;
      return circle(x(i),y(r),on?3.6:2.65,on?c:'var(--edge)');
    }));
    const axis=txt(5,41,'Trajectories','var(--muted)','middle',10).replace('<text ','<text transform="rotate(-90 5 41)" ')+
      path('M16 77H135M131 74L135 77 131 80','var(--muted)',.9);
    const focus=side?path('M127 41H140M136 38L140 41 136 44',c,1.4):'';
    const note=side?'Rounds':'Round 101';
    const caption=txt(73,91,note,side?'var(--muted)':c,'middle',10.5);
    const alt=side?'ACI averages coverage over rounds along a single trajectory.':'Rolling calibration averages over possible trajectories at a fixed round, here round 101.';
    return `<div><b style="color:${c}">${labels[j]}</b>${chart(strip+grid+axis+focus+caption,146,96,alt)}</div>`;
  });
  el.innerHTML=diagrams.join('');
}
function guarantee(el){
  el.innerHTML=bar('nominal',60,95,80,'Nominal coverage',5)+'<div class="tracks" aria-live="polite"></div>';
  slider(el,'nominal',v=>{
    const bound=2*v-100;
    one(el,'.tracks').innerHTML=`<div>Per-round lower bound <b>${bound}%</b><div class="meter"><i style="width:${bound}%;background:${color(2)}"></i><span style="left:${v}%"></span></div></div>`;
    return v+'%';
  });
}
async function stability(el){
  el.innerHTML=bar('window',10,200,100,'Window length')+'<div class="stable"></div><div class="movie-stability"></div>';
  function change(n){const k=Math.ceil(4*(n+1)/5);return 200*k*(n+1-k)/((n+2)*n*(n+1))}
  const x=n=>26+(n-10)*251/190,y=d=>98-27*d;
  const curve=arr(191,i=>[x(10+i),y(change(10+i))].join(',')).join('L');
  const grid=[0,1,2,3].map(v=>path(`M26 ${y(v)}H277`,'var(--line)',1)+txt(13,y(v)+3,v)).join('')+
    [10,50,100,150,200].map(v=>txt(x(v),114,v)).join('')+txt(151,132,'Window length');
  slider(el,'window',v=>{
    one(el,'.stable').innerHTML=`<div class="metric">${fx(change(v),3)} pp</div>Expected absolute change in coverage per round at an 80% target (percentage points)`+
      chart(grid+path('M'+curve,color(2),1.9)+path(`M${x(v)} ${y(change(v))}V98`,color(2),1,'3 3')+circle(x(v),y(change(v)),3.7,color(2)),298,136,'Expected absolute change in population coverage with a fixed score, in percentage points.');
    return v;
  });
  const {stats}=await data('ml');
  const pp=j=>100*stats[0][j][2];
  const scale=Math.max(pp(1),pp(2));
  one(el,'.movie-stability').innerHTML=`<p>With 100 observations the formula gives <b>${fx(change(100),3)} pp</b>. In MovieLens, we measure the mean absolute change in hold-out coverage as we update the prompt after each rating.</p>`+
    [1,2].map(j=>`<div class="change-row" style="--method:${color(j)}"><span>${labels[j]}</span><div class="meter"><i style="width:${100*pp(j)/scale}%"></i></div><b>${fx(pp(j),3)} pp</b></div>`).join('');
}
const settings=[['Every rating','Every 10 ratings'],['Full manuscript','Abstract only'],['Nucleus','Whole cell']];
async function under(el){
  const experiments=await data('under');
  const names=['MovieLens','ICLR peer review','Cell segmentation'];
  // Each column uses its own experiment and setting. All six use the same cutoff and scale.
  const panel=(name,i)=>`<table class="risk-table" aria-label="${name}: percentage of rounds below the coverage cutoff">
    <colgroup><col class="method-col"><col><col></colgroup>
    <thead>
      <tr><td></td><th scope="colgroup" colspan="2">${name}</th></tr>
      <tr><td></td>${settings[i].map(setting=>`<th scope="col">${setting}</th>`).join('')}</tr>
    </thead>
    <tbody>${dots(3,j=>`<tr style="--method:${color(j)}">
      <th scope="row">${key(j)}</th>${dots(2,k=>`<td data-series="${i}-${k}-${j}"><span></span><div class="meter" aria-hidden="true"><i></i></div></td>`)}
    </tr>`)}</tbody>
  </table>`;
  el.innerHTML=`<div class="risk-control">${bar('risk',50,80,70,'Coverage cutoff')}${btn('Reset<span> to 70%</span>','reset','aria-label="Reset to 70%"')}</div>
    <div class="risk-summary"><b></b><small>Lower is better</small></div>
    <div class="risk-matrix">${names.map(panel).join('')}</div>`;
  const cells=all(el,'[data-series]').map(node=>{
    const [i,k,j]=node.dataset.series.split('-').map(Number);
    return {values:experiments[i][k],method:j,number:one(node,'span'),fill:one(node,'i')};
  });
  const set=slider(el,'risk',cutoff=>{
    one(el,'.risk-summary b').textContent=`Rounds with hold-out coverage below ${cutoff}%`;
    cells.forEach(({values,method,number,fill})=>{
      const value=values[cutoff-50][method];
      number.textContent=fx(value)+'%';
      fill.style.width=value+'%';
    });
    return cutoff+'%';
  });
  action(el,'reset',()=>set(70));
}
// Two linked continuous charts. Keep the full scale accessible when a focused interval clips a curve.
function seriesChart(A,ys,col,start,end,round,lo,hi,unit,title,target,shade,axis,offset=0){
  let L=39,R=314,T=12,B=143;
  const X=i=>L+(R-L)*(i-start)/(end-start),Y=v=>B-(v-lo)/(hi-lo)*(B-T);
  const raw=t=>unit==='%'?t*100:t;
  const yt=val=>Number(fx(val,2))+(unit==='%'?'%':'');
  let g='';
  if(shade&&lo<70)g+=`<rect x="${L}" width="${R-L}" y="${Y(Math.min(hi,70))}" height="${B-Y(Math.min(hi,70))}" fill="var(--rose)" opacity=".045"/>`;
  for(let i=0;i<=4;i++){
    const p=lo+(hi-lo)*i/4;
    g+=path(`M${L} ${Y(p)} H${R}`,'var(--line)',.9)+txt(L-5,Y(p)+3.5,yt(p),'var(--muted)','end',10.5);
  }
  if(target&&hi>=80&&lo<=80)g+=path(`M${L} ${Y(80)} H${R}`,'var(--ink)',1,'4 3');
  const ticks=[start,Math.round(start+(end-start)/3),Math.round(start+2*(end-start)/3),end];
  g+=ticks.map(i=>txt(X(i),158,axis?axis(i):i+1+offset)).join('');
  if(round!=null)g+=path(`M${X(round)} ${T} V${B}`,'var(--muted)',1.05,'2 2');
  for(const j of ys){
    let d='';
    for(let i=start;i<=end;i++){
      const val=raw(A[i][j][col]);
      d+=(i===start?'M':'L')+fx(X(i),2)+' '+fx(Y(val),2);
    }
    g+=`<svg x="${L-1}" y="${T-2}" width="${R-L+2}" height="${B-T+4}" viewBox="${L-1} ${T-2} ${R-L+2} ${B-T+4}" overflow="hidden">${path(d,color(j),j===2?1.8:1.2)}</svg>`;
  }
  if(round!=null)for(const j of ys){
    const v=raw(A[round][j][col]);
    if(v<=hi&&v>=lo)g+=circle(X(round),Y(v),3.3,color(j));
  }
  return `<div class="plot"><b>${title}</b>${chart(g,333,166,title)}<small>${axis?'Standard deviation of external ratings (stars)':'Round'}</small></div>`;
}
function plots(box,A,shown,r,cell,focused=false,delta=false){
  const off=delta?1:0, sz=cell?'Relative set size':'Mean set size (rating levels)', end=A.length-1;
  const start=focused?100:0;
  let mx=0,peak=0;
  for(let i=start;i<=end;i++)for(const j of shown){mx=Math.max(mx,A[i][j][1]);peak=Math.max(peak,100*A[i][j][0])}
  const top=delta?Math.max(0.04,Math.ceil(mx*(cell?2500:25))/25):cell?Math.min(100,Math.max(12,4*Math.ceil(mx*25))):Math.max(2,Math.ceil(mx/2)*2);
  const range=delta?Math.max(1,Math.ceil(peak)):100;
  let html=seriesChart(A,shown,0,start,end,r,0,range,'%',delta?'Coverage change (pp)':'Hold-out coverage',!delta,!delta,null,off)+seriesChart(A,shown,1,start,end,r,0,top,cell?'%':'',delta?(cell?'Size change (pp)':'Size change'):sz,false,false,null,off);
  if(delta)html=html.replaceAll('%','');
  box.innerHTML=html;
}
async function trajectory(name,q,i){
  const n=q.N,m=q.mean[0][0].length,sz=name==='wbc'?50000:5000;
  const cache=await bytes(name+'-'+Math.floor(i/q.batch)),a=new Uint16Array(cache.buffer);
  let p=(i%q.batch)*2*n*m*2;
  return arr(2,()=>arr(n,()=>arr(m,()=>[a[p++]/50000,a[p++]/sz])));
}
const fmtSize=(x,cell)=>cell?pct(x):fx(x);
function statsTable(rows,cell,shown){
  return `<div class="stats"><div><small>Method</small><small>Coverage</small><small>Size</small><small>Δ coverage</small><small>Δ size</small></div>${shown.map(j=>{
    const [a,b,c,d]=rows[j];
    return `<div>${key(j)}<span>${pct(a)}</span><span>${fmtSize(b,cell)}</span><span>${fx(100*c,3)} pp</span><span>${cell?fx(d*100,3)+' pp':fx(d,3)}</span></div>`;
  }).join('')}</div>`;
}
// Sample one trajectory at a time, keeping the current round and both curves aligned.
// Sample one trajectory at a time, keeping the current round and both curves aligned.
function trajectorySampler(el,clock,drawNext,onStart){
  const dive=el.closest('dialog'),section=el.closest('section'),reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const button=one(el,'[data-act="sample-play"]'),speed=one(el,'.sample-speed'),plots=one(el,'.plots');
  let on=!reduce.matches,visible=false,timer,barMotion,version=0;
  const enabled=()=>on&&visible&&!document.hidden&&dive.open&&section.classList.contains('dv-open')&&!one(el,'.pick').hidden;
  function cancel(){
    version++;clearTimeout(timer);barMotion?.cancel();
  }
  function refresh(){
    cancel();
    button.textContent=on?'Pause sampling':'Start sampling';
    if(!enabled())return;
    const token=version,ms=playbackMs.sample*Number(speed.value);
    const valid=()=>version===token&&enabled();
    if(!reduce.matches)barMotion=one(el,'.sample-progress').animate(
      [{transform:'scaleX(0)'},{transform:'scaleX(1)'}],{duration:ms,easing:'linear',fill:'forwards'});
    timer=setTimeout(async()=>{
      if(!valid())return;
      try{
        await drawNext(valid);
        if(!valid())return;
        if(!reduce.matches)all(plots,'.plot svg[role=img]').forEach(svg=>
          svg.animate([{opacity:.4},{opacity:1}],{duration:Math.min(230,ms*.22),easing:'ease-out'}));
        refresh();
      }catch(error){
        if(!valid())return;
        console.error(error);pause();
        one(el,'.sample-notice').textContent='Could not load the next trajectory. Start sampling to retry.';
      }
    },ms);
  }
  function pause(){
    if(!on)return;
    on=false;refresh();
  }
  button.onclick=()=>{
    if(on)return pause();
    clock.pause();onStart();
    one(el,'.sample-notice').textContent='';
    on=true;refresh();
  };
  speed.onchange=refresh;
  // Pause automatic sampling while the reader inspects a trajectory or changes settings.
  const manually=e=>{
    if(e.target.closest('[data-act="sample-play"],.sample-speed'))return;
    if(e.target.closest('input,button,select,.plot,summary'))pause();
  };
  for(const type of ['pointerdown','click','input','change','focusin'])el.addEventListener(type,manually,true);
  const obs=new IntersectionObserver(([entry])=>{
    const now=entry.isIntersecting&&entry.intersectionRatio>=.35;
    if(now!==visible){visible=now;refresh()}
  },{root:one(dive,'.dv-scroll'),threshold:[0,.35]});
  obs.observe(plots);
  new MutationObserver(refresh).observe(section,{attributes:true,attributeFilter:['class']});
  new MutationObserver(refresh).observe(dive,{attributes:true,attributeFilter:['open']});
  document.addEventListener('visibilitychange',refresh);
  reduce.addEventListener('change',()=>{if(reduce.matches)pause()});
  refresh();
}
function trajectoryChanges(el,changes,setting,focused,id,mode,q,name){
  // The first four entries count trajectories with both changes smaller before rounding.
  const slot=2*setting+Number(focused),both=changes[slot],from=focused?101:1;
  const count=n=>n.toLocaleString('en-US');
  const cell=name==='wbc',size=cell?'relative set size':'set size';
  const result=both===q.n?`all ${q.n} trajectories`:`${count(both)} of ${count(q.n)} trajectories`+(name==='ml'?` (${pct(both/q.n,1)})`:'');
  one(el,'.finding').innerHTML=`Over rounds ${from}–${q.N}, rolling calibration has smaller mean absolute changes than ACI in <b>both coverage and ${size}</b> on <b>${result}</b>.`;
  if(mode!==0)return;
  const base=4+(id*4+slot)*4;
  // Keep the two scales fixed as trajectories change. Both mask metrics are percentages.
  const scales={ml:[7,.7],review:[14,.8],wbc:[3,1.6]}[name];
  all(el,'.plots .plot').forEach((plot,col)=>{
    const pair=[changes[base+col]/1000,changes[base+2+col]/1000];
    const bars=pair.map((v,j)=>`<div class="change-row" style="--method:${color(j+1)}"><span>${labels[j+1]}</span><div class="meter" aria-hidden="true"><i style="width:${100*v/scales[col]}%"></i></div><b>${fx(v,3)}${!col||cell?' pp':''}</b></div>`).join('');
    plot.insertAdjacentHTML('beforeend',`<div class="path-change"><b>Mean absolute change in ${col?size:'coverage'}</b>${bars}</div>`);
  });
}


async function explorer(el,name){
  const q=await data(name), rev=name==='review',cell=name==='wbc',ml=name==='ml';
  const changes=new Uint16Array((await bytes(name+'-changes')).buffer);
  let focused=false,id=q.sample[0],idx=0,mode=0,r=rev?118:cell?500:101,inc=false,show=[0,1,2],current,serial=0;
  const sampler=`<div class="sample-controls">${btn('Pause sampling','sample-play')}<select class="sample-speed" aria-label="Trajectory sampling speed"><option value="2">½×</option><option selected value="1">1×</option><option value=".5">2×</option><option value=".25">4×</option></select></div>`;
  el.innerHTML=row(choices('Setting',settings[cell?2:rev?1:0])+`<label class="checkbox"><input type="checkbox"> Split CP</label>`,'between')+
    row(choices('View',['One trajectory','Average','Mean absolute change'])+'<label class="focusrange"><input type="checkbox"> Rounds 101–'+q.N+'</label>','between')+
    `<div class="row pick">${ml?'<label>Viewer <input min="1" max="250" type="number"></label><label>Movie order <input type="number" min="1" max="50"></label>':'<label>Trial <input type="number" min="1" max="100"></label>'}${sampler}${btn('Sample another','random')+btn(rev?'Trial 46 · Round 118':'Reset','initial')}<i class="sample-progress" aria-hidden="true"></i></div><div class="sample-notice" role="status"></div>${cell?'<div class="mask-preview"></div>':''}
    <div class="row graphkey"></div><div class="plots"></div><div class="clock"></div><div class="row actions"></div>
    <div class="short"></div><div class="finding callout"></div><details class="note"><summary>Summary over rounds 101–${q.N}</summary><div class="summary"></div>${line('Δ denotes the mean absolute change between consecutive rounds, first computed within each trajectory. Coverage changes are in percentage points (pp). '+(cell?'Size is the fraction of accepted candidate masks.':'Size counts rating levels.'))}</details>`;
  const maskBox=one(el,'.mask-preview');
  let ctl,inspecting=false,replay;
  const inputs=all(el,'.pick input');
  function draw(){
    if(!current)return;
    const delta=mode===2;
    const A=mode===0?current[idx]:delta?q.change[idx]:q.mean[idx],pos=r-1-(delta?1:0);
    show=inc?(ml?[0,3,4,1,2]:[0,3,1,2]):[0,1,2];
    const rows=A[pos];
    one(el,'.graphkey').innerHTML=`<small>Round ${r}<br>${delta?'Δ coverage · Δ size':'Coverage · Size'}</small>`+show.map(j=>`<div>${key(j)}<b>${delta?fx(rows[j][0]*100,3)+' pp':pct(rows[j][0])} · ${delta?(cell?fx(rows[j][1]*100,3)+' pp':fx(rows[j][1],3)):fmtSize(rows[j][1],cell)}</b></div>`).join('');
    plots(one(el,'.plots'),A,show,pos,cell,focused,delta);
    one(el,'.pick').hidden=mode!==0;
    one(el,'.actions').hidden=mode!==0;
    one(el,'.short').innerHTML=line(delta?'Changes are measured within each trajectory before averaging. The first change shown ends at round '+(focused?102:2)+'.':mode===1?'Mean over all '+q.n.toLocaleString('en-US')+' trajectories at each round. The dashed line marks the 80% target.':'We average absolute changes between consecutive rounds within each trajectory. The dashed line marks 80% coverage. Shading marks coverage below 70%.');
    one(el,'.summary').innerHTML=statsTable(q.stats[idx],cell,show);
    trajectoryChanges(el,changes,idx,focused,id,mode,q,name);
    if(cell){
      maskBox.hidden=mode!==0;
      if(inspecting)replay.sync(idx,r);
    }
  }
  const clockEl=one(el,'.clock');
  ctl=clock(clockEl,q.N,r,v=>{r=v;draw()},()=>inspecting?playbackMs.mask:playbackMs.trajectory);
  if(cell)replay=maskReplay(maskBox,ctl,inspectMask,hideMasks);
  function hideMasks(){
    if(!inspecting)return;
    ctl.pause();
    inspecting=false;replay.hide();
    one(el,'.finding').after(clockEl);
  }
  async function inspectMask(j){
    ctl.pause();
    if(id!==0&&!(await load(0)))return;
    serial++;
    if(mode!==0||id!==0)return;
    inspecting=true;
    maskBox.after(clockEl);
    replay.sync(idx,r,j);
  }
  async function load(next=id,valid=()=>true){
    const tok=++serial;
    ctl.pause();
    if(!current)one(el,'.plots').innerHTML='<p>Loading trajectory…</p>';
    const result=await trajectory(name,q,next);
    if(serial!==tok||!valid())return;
    if(next!==0)hideMasks();
    id=next;current=result;
    inputs[0].value=ml?1+Math.floor(id/q.batch):id+1;
    if(ml)inputs[1].value=1+id%q.batch;
    draw();return true;
  }
  bind(el,'Setting',i=>{idx=i;draw()});
  function rescale(){
    const first=focused?(mode===2?102:101):(mode===2?2:1);
    one(clockEl,'input').min=first;ctl.jump(Math.max(r,first));
  }
  bind(el,'View',i=>{hideMasks();mode=i;rescale()});
  one(el,'.focusrange input').onchange=e=>{focused=e.target.checked;rescale()};
  linkCursor(one(el,'.plots'),ctl,q.N);
  one(el,'.checkbox input').onchange=e=>{inc=e.target.checked;draw()};
  inputs.forEach(x=>x.onchange=()=>{
    for(const b of inputs)b.value=clamp(Math.round(Number(b.value)||1),1,+b.max);
    const next=ml?(+inputs[0].value-1)*q.batch+Number(inputs[1].value)-1:+inputs[0].value-1;
    load(next);
  });
  const another=valid=>load((id+1+Math.floor(Math.random()*(q.n-1)))%q.n,valid);
  action(el,'random',()=>another());
  action(el,'initial',async()=>{await load(q.sample[0]);ctl.jump(rev?118:cell?500:101)});
  one(el,'.actions').innerHTML=btn('Next ACI dip below 70%','dip');

  action(el,'dip',()=>{
    if(!current)return;
    let next=arr(q.N,k=>(r+k)%q.N).find(j=>(!focused||j>=100)&&current[idx][j][1][0]<.70);
    if(next!=null)ctl.jump(next+1);else one(el,'.short').innerHTML=line('No round below 70% for ACI in this range.');
  });
  await load();
  one(el,'.plots').after(one(el,'.finding'));
  trajectorySampler(el,ctl,another,hideMasks);
}
async function steps(el){
  const a=await data('steps'),ml=await data('ml');
  let idx=0,i=a.eta.indexOf(.005),j=0;
  el.innerHTML=choices('Prompt',settings[0])+bar('eta',0,a.eta.length-1,i,'Initial step')+bar('rho',0,40,0,'Decay exponent')+'<div class="stepout"></div>'+line('ACI uses the initial step multiplied by the round number raised to the negative decay exponent. For all 2,461 choices per schedule, we report changes over rounds 101–200 regardless of the range selected above.');
  function draw(){
    const b=a.grid[idx][i][j],c=ml.stats[idx][2];
    one(el,'.stepout').innerHTML=`<div class="pair">${[0,1].map(m=>`<div><b>Mean absolute ${m?'size':'coverage'} change</b><span>${key(1)} ${fx(b[m],3)} ${m?'levels':'pp'}</span><span>${key(2)} ${fx(c[2+m]*(m?1:100),3)} ${m?'levels':'pp'}</span></div>`).join('')}</div>`;
  }
  bind(el,'Prompt',n=>{idx=n;draw()});
  slider(el,'eta',n=>{i=n;draw();return +a.eta[n].toPrecision(4)});
  slider(el,'rho',n=>{j=n;draw();return +fx(n/40,3)});
}
function linkCursor(box,ctl,N){
  const move=e=>{
    const svg=e.target.closest('svg[role=img]');
    if(!svg)return;
    const rect=svg.getBoundingClientRect(),x=clamp(((e.clientX-rect.left)*333/rect.width-39)/275,0,1);
    const a=Number(box.parentElement.querySelector('.clock input').min);
    ctl.jump(a+Math.round(x*(N-a)));
  };
  box.addEventListener('click',move);
}
function image(url){
  const img=new Image();img.src=dir+url;return img.decode().then(()=>img);
}
const verdict=p=>p===1?'✓ Covered':p===0?'× Missed':pct(p,1)+' on ties';
// The six image sequences were saved for trial 1. The explorer pins that trial before showing any overlays.
function maskReplay(el,ctl,inspect,close){
  let task=0,id=0,r=500,showgt=true,bounds=true,variant=false,radius=0,base,gt,metric,buff,frame,token=0;
  el.innerHTML=`<div class="mask-source"><small><b>Trial 1 · Figure 5.7</b><br>Select a cell to replay trial 1.</small>
    <div class="thumbs">${dots(6,j=>`<button type="button" data-id="${j}" aria-label="Inspect cell ${j+1} from trial 1" aria-pressed="false"><img loading="lazy" alt="" src="${dir}image-${j}.webp"><span>${j+1}</span></button>`)}</div></div>
    <div class="mask-replay" hidden>
    <div class="row between"><b class="celltitle"></b><small class="status" role="status"></small>
      <div class="mask-actions">${btn('Jump to disagreement','find')}${btn('Close masks','close-mask')}</div></div>
    <div class="cells">${dots(3,j=>`<div>${key(j)}<button class="cellZoom" type="button" aria-label="Enlarge ${labels[j]}"><canvas width="512" height="512" role="img" aria-label="${labels[j]} masks"></canvas></button><div class="outcome"></div></div>`)}</div>
    <div class="row layers"><label><input type="checkbox" checked name="gt"><i></i> Expert mask</label><label><input type="checkbox" checked name="bounds"> Accepted boundaries</label><label><input type="checkbox" name="inspect"> Test one mask</label></div>
    <div class="candidate" hidden>${bar('radius',-8,8,0,'Change mask')+line('Start with the first of eight masks sampled by the current model. Shrink it (−) or expand it (+) in pixels. The dashed outline is this candidate. The expert mask stays fixed.')}</div>
    </div>`;
  const panel=one(el,'.mask-replay');

  const canv=all(el,'canvas'),out=all(el,'.outcome'),names=one(el,'.celltitle');
  const small=document.createElement('canvas');small.width=small.height=128;
  const sx=small.getContext('2d',{willReadFrequently:true});
  const outline=(mask)=>{
    let p=new Path2D();
    for(let n=0;n<16384;n++){
      if(!mask[n])continue;
      let x=n%128,y=(n/128)|0;
      if(!x||!mask[n-1]){p.moveTo(x,y);p.lineTo(x,y+1)}
      if(x===127||!mask[n+1]){p.moveTo(x+1,y);p.lineTo(x+1,y+1)}
      if(!y||!mask[n-128]){p.moveTo(x,y);p.lineTo(x+1,y)}
      if(y===127||!mask[n+128]){p.moveTo(x,y+1);p.lineTo(x+1,y+1)}
    }
    return p;
  };
  function paint(){
    if(!metric||!buff||frame!==r)return;
    const start=((r-1)%50)*65536, colors=[[10,80,189],[0,111,93],[220,60,8]];
    const cand=variant?outline(buff.subarray(start+49152,start+65536).map(t=>t<=8+radius?1:0)):null;
    const scores=metric.scores[r-1], alternatives=metric.candidate[r-1];
    canv.forEach((c,j)=>{
      const ctx=c.getContext('2d');ctx.setTransform(4,0,0,4,0,0);
      ctx.drawImage(base,0,0,128,128);
      if(bounds){
        const rgba=sx.createImageData(128,128);
        for(let z=0;z<16384;z++){
          let strength=buff[start+j*16384+z];
          if(!strength)continue;
          const p=z*4;
          rgba.data[p]=colors[j][0];rgba.data[p+1]=colors[j][1];rgba.data[p+2]=colors[j][2];
          rgba.data[p+3]=Math.min(235,60+strength*3.5);
        }
        sx.putImageData(rgba,0,0);ctx.drawImage(small,0,0);
      }
      ctx.lineJoin='round';ctx.lineCap='round';
      if(showgt){
        ctx.fillStyle='#fffae728';ctx.fill(gt);
        ctx.strokeStyle='#291a32cc';ctx.lineWidth=2.2;ctx.stroke(gt);
        ctx.strokeStyle='#fffcda';ctx.lineWidth=1.12;ctx.stroke(gt);
      }
      if(cand){
        ctx.strokeStyle='#3b173c';ctx.lineWidth=2;ctx.stroke(cand);
        ctx.setLineDash([3,2]);ctx.strokeStyle='#ffe447';ctx.lineWidth=1.4;ctx.stroke(cand);ctx.setLineDash([]);
      }
      const p=variant?alternatives[j][radius+8]:scores[0][j];
      const status=variant?(p===1?'✓ Accepted':p===0?'× Rejected':pct(p,1)+' on ties'):verdict(p);
      out[j].innerHTML=`<b class="${p===1?'yes':p===0?'no':''}">${status}</b><small>${pct(scores[1][j],1)} of candidates</small>`;
      c.setAttribute('aria-label',labels[j]+', '+status+', '+(variant?'test mask':'expert mask')+', round '+r);
    });
  }
  async function refresh(){
    if(!metric)return;
    const n=++token;
    const file=`cell-${task}-${id}-${Math.floor((r-1)/50)}`;
    const array=await bytes(file);
    if(n!==token)return;
    buff=array;frame=r;paint();
    one(el,'.cells').style.visibility='';
    one(el,'.status').textContent='Round '+r+' · '+(variant?'Test mask':'Expert mask');
  }
  async function load(){
    ctl.pause();metric=buff=frame=null;
    one(el,'.cells').style.visibility='hidden';
    one(el,'.status').textContent='';
    const saved=++token;
    names.textContent='Loading…';
    const stem=`cell-${task}-${id}`;
    const [a,b,c]=await Promise.all([data(stem),image(stem+'.png'),image(`image-${id}.webp`)]);
    if(saved!==token)return;
    metric=a;base=c;
    sx.drawImage(b,0,0);const pix=sx.getImageData(0,0,128,128).data;
    gt=outline(new Uint8Array(16384).map((_,i)=>pix[4*i]));
    names.textContent='Image ID '+metric.key;
    await refresh();
  }
  all(el,'.cellZoom').forEach((b,j)=>b.onclick=()=>{
    if(frame!==r||!metric)return;
    ctl.pause();
    const modal=one(el.closest('dialog'),'.dv-lightbox'),img=one(modal,'img');
    img.src=canv[j].toDataURL();
    img.alt=metric.key+' · '+settings[2][task]+' · Round '+r+' · '+canv[j].getAttribute('aria-label').split(', ').slice(0,3).join(' · ');
    one(modal,'p').textContent=img.alt;modal.showModal();
  });
  all(el,'.thumbs button').forEach((b,j)=>b.onclick=()=>inspect(j));
  action(el,'close-mask',close);

  action(el,'find',()=>{
    if(!metric)return;
    const first=Number(one(el.parentElement,'.clock input').min);
    for(let h=0;h<500;h++){
      const k=(r+h)%500,hit=metric.scores[k][0];
      if(k+1>=first&&hit[0]!==hit[2]){if(variant)one(el,'[name=inspect]').click();ctl.jump(k+1);return;}
    }
    one(el,'.status').textContent='No disagreement in this range.';
  });
  one(el,'[name=gt]').onchange=e=>{showgt=e.target.checked;paint()};
  one(el,'[name=bounds]').onchange=e=>{bounds=e.target.checked;paint()};
  one(el,'[name=inspect]').onchange=e=>{
    ctl.pause();variant=e.target.checked;one(el,'.candidate').hidden=!variant;
    one(el,'.status').textContent='Round '+r+' · '+(variant?'Test mask':'Expert mask');paint();
  };
  slider(el,'radius',v=>{radius=v;paint();return (v>0?'+':'')+v+' px'});
  function sync(setting,round,j=id){
    const changed=panel.hidden||task!==setting||j!==id||(!metric&&one(el,'.celltitle').textContent!=='Loading…');
    if(!changed&&r===round)return;
    task=setting;r=round;id=j;
    panel.hidden=false;
    all(el,'.thumbs button').forEach((b,k)=>b.setAttribute('aria-pressed',k===id));
    const pending=changed?load():refresh();
    pending.catch(error=>{
      console.error(error);ctl.pause();
      one(el,'.status').textContent='Masks unavailable. Select the image again to retry.';
      metric=null;frame=null;one(el,'.celltitle').textContent='';
    });
  }
  function hide(){
    token++;
    panel.hidden=true;
    all(el,'.thumbs button').forEach(b=>b.setAttribute('aria-pressed','false'));
  }
  return {sync,hide};
}


async function local(el){
  const d=await data('local');
  el.innerHTML=choices('Localization',['Group membership','Gaussian kernel'])+'<div class="comparison"></div>';
  const box=one(el,'.comparison');
  bind(el,'Localization',k=>{
    box.innerHTML=row(key(2,'Full rolling calibration')+key(0,k?'Gaussian kernel':'Group membership'))+(k?bar('bw',0,10,4,'Bandwidth'):'')+'<div class="plots"></div><div class="callout"></div>';
    if(!k){
      one(box,'.plots').innerHTML=['Hold-out coverage','Mean set size (rating levels)'].map((title,j)=>{
        const x=v=>38+250*(v-(j?4.5:76))/(j?1.5:11),F=v=>fx(v)+(j?'':'%');
        const mid=j?'':path('M'+x(80)+' 29 V81 M'+x(80)+' 104 V143','var(--muted)',1,'4 4')+txt(x(80),157,'80%');
        let g=mid+dots(2,i=>{
          let a=d.groups[0][i][j],b=d.groups[1][i][j],y=41+i*72;
          return txt(12,y-24,(i?'High':'Low')+' disagreement','var(--muted)','start',12)+path('M'+x(a)+' '+y+' H'+x(b),'var(--edge)',3)+circle(x(a),y,5,color(2))+circle(x(b),y,5,color(0))+txt(x(a)+(a>b?10:-10),y+4,F(a),color(2),a>b?'start':'end',12)+txt(x(b)+(a<b?10:-10),y+4,F(b),color(0),a<b?'start':'end',12);
        });
        return `<div class="plot"><b>${title}</b>${chart(g,333,166,title+' by disagreement')}</div>`;
      }).join('');
      one(box,'.callout').textContent='With the group membership kernel, mean set size decreases for movies with low disagreement and increases for movies with high disagreement. The resulting hold-out coverage is 83.65% and 83.59%, respectively.';
    }else{
      slider(box,'bw',v=>{
        const a=d.curve[0].map((x,i)=>[d.curve[1+v][i],null,x]);
        one(box,'.plots').innerHTML=seriesChart(a,[2,0],0,0,300,null,60,100,'','Hold-out coverage (%)',true,false,i=>fx(.7+.002*i,1))+seriesChart(a,[2,0],1,0,300,null,4,8,'','Mean set size (rating levels)',false,false,i=>fx(.7+.002*i,1));
        const [local,,full]=a[250]; // Smoothed values at a rating standard deviation of 1.2 stars.
        one(box,'.callout').innerHTML=`At a rating standard deviation of 1.2 stars, the Gaussian kernel increases hold-out coverage from <b>${fx(full[0],1)}%</b> to <b>${fx(local[0],1)}%</b>. Mean set size increases from ${fx(full[1])} to ${fx(local[1])} rating levels.`;
        return fx((v+2)/40,3);
      });
    }
  })(0);
}
function kernel(el){
  el.innerHTML=bar('width',.03,.5,.16,'Bandwidth',.01)+'<div class="weights"></div>'+line('Gaussian kernel with 20 historical observations and a test point at 0.64. The bars show the averaged weights computed by numerical integration. Theorem 3 uses the exact weights.');
  const xs=arr(20,i=>(i+.5)/20).concat([.64]);
  slider(el,'width',h=>{
    const a=xs.map(()=>0);
    let den=0;
    for(let t=-6;t<=6;t+=.02){
      const w=Math.exp(-t*t/2),c=.64+h*t,b=xs.map(x=>Math.exp(-.5*((x-c)/h)**2)),sum=b.reduce((x,y)=>x+y,0);
      den+=w;b.forEach((e,i)=>a[i]+=w*e/sum);
    }
    const x=v=>18+500*v,ht=i=>120*a[i]/Math.max(...a);
    const g=path('M18 131H518','var(--edge)')+dots(21,i=>`<rect x="${x(xs[i])-4}" y="${131-ht(i)}" width="8" height="${ht(i)}" rx="2" fill="${color(i===20?2:0)}"><title>${pct(a[i]/den)}</title></rect>`)+txt(18,149,'0')+txt(518,149,'1')+txt(265,149,'Feature value');
    one(el,'.weights').innerHTML=chart(g,536,155,'Relative weights around a test feature at 0.64')+row(key(0,'History')+key(2,'Test point · weight '+pct(a[20]/den)));
    return fx(h);
  });
}
export function mount(dive,jump){
  dir=dive.querySelector('[data-rc-dir]').dataset.rcDir;
  const labs={grow,contrast,movie,averaging,guarantee,stability,under,ml:el=>explorer(el,'ml'),review:el=>explorer(el,'review'),wbc:el=>explorer(el,'wbc'),steps,local,kernel};
  for(const b of all(dive,'[data-go]'))b.onclick=()=>jump(+b.dataset.go-1);
  for(const el of all(dive,'[data-lab]')){
    const section=el.closest('section'),details=el.closest('details');
    const load=()=>{
      if(!section.classList.contains('dv-open')||details&&!details.open||el.dataset.ready)return;
      el.dataset.ready='true';el.textContent='Loading…';
      Promise.resolve().then(()=>labs[el.dataset.lab](el)).then(()=>obs.disconnect()).catch(err=>{
        console.error(err);delete el.dataset.ready;
        el.innerHTML=btn('Retry loading this example','retry');action(el,'retry',load);
      });
    };
    const obs=new MutationObserver(load);obs.observe(section,{attributes:true,attributeFilter:['class']});
    if(details)details.addEventListener('toggle',load);
    load();
  }
  const section=Number(new URLSearchParams(location.search).get('section'));
  if(Number.isInteger(section)&&section>=2&&section<=11){
    const scroll=one(dive,'.dv-scroll'), tree=one(dive,'.dv-tree');
    const node=all(tree,'section')[section-1];
    // Direct links can open below a panel that is still loading its first example.
    const ready=()=>{
      if(!dive.open)return;
      if(dive.classList.contains('dv-moving')){requestAnimationFrame(ready);return;}
      scroll.style.scrollBehavior='auto';
      jump(section-1);
      const place=()=>{
        if(!dive.open||!node.classList.contains('dv-current'))return;
        scroll.scrollBy({top:node.getBoundingClientRect().top-scroll.getBoundingClientRect().top-20,behavior:'instant'});
      };
      requestAnimationFrame(place);setTimeout(place,450);
    };
    requestAnimationFrame(ready);
  }
}
