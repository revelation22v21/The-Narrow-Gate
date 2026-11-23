/* Index page, from v3 05-index-tool: facets, dense list with call numbers, reader pane, keyboard and URL state (#index?q=…&a=…).
   mountIndex(root, D) builds the tool inside root and returns {fromURL(), destroy()}. */
function mountIndex(root,DATA){
var ac=new AbortController(),sig={signal:ac.signal};
root.innerHTML='<div class="app" id="app">'+
  '<div class="top"><h1 class="brand" tabindex="-1"><b>Index</b><span>199 answers · B.J.E. Van Noort</span></h1>'+
  '<form class="search" role="search" id="sform" autocomplete="off"><label for="q" class="sr">Search titles, references, SAB numbers and text</label>'+
  '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>'+
  '<input id="q" type="search" placeholder="Mark 15, 2 Kings 22:20, SAB 264, Josiah" spellcheck="false" autocomplete="off" autocapitalize="off" enterkeyhint="search" data-1p-ignore data-lpignore="true" aria-controls="list" aria-describedby="rcount">'+
  '<span class="s-end"><button type="button" class="clear" id="clear" aria-label="Clear search" hidden><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button><kbd aria-hidden="true">/</kbd></span></form></div>'+
  '<nav class="canon" id="canon" aria-label="Books of the Bible, bar height shows matching articles"></nav>'+
  '<div class="panes"><aside class="facets" id="facets" aria-label="Filters">'+
  '<div class="sheet-head"><span class="grab" aria-hidden="true"></span><h2 id="fh">Filters</h2><button type="button" class="btn" id="fdone">Show results</button></div>'+
  '<div class="fgrid" id="fgrid"></div>'+
  '<p class="fcredit">Articles by B.J.E. (Ben) Van Noort, recovered from <a href="https://www.contradictingbiblecontradictions.com/" target="_blank" rel="noopener">contradictingbiblecontradictions.com</a>. Free copying permitted, announcing source prescribed.</p></aside>'+
  '<section class="results" aria-label="Results"><div class="rhead"><span class="rcount" id="rcount" aria-live="polite"></span><div class="chips" id="chips"></div>'+
  '<div class="rtools"><button type="button" class="btn btn-facets" id="fopen" aria-controls="facets" aria-expanded="false">Filters</button></div></div>'+
  '<div class="colhead" id="colhead"><button type="button" data-sort="canon">Call<span class="cno">&nbsp;no.</span></button><button type="button" data-sort="title">Title · passages</button>'+
  '<span class="c-sides" title="Number of sides compared">Sides</span><button type="button" class="r" data-sort="sab">SAB</button><button type="button" class="r c-yr" data-sort="date">Year</button></div>'+
  '<ol class="list" id="list" role="listbox" tabindex="0" aria-label="Articles"></ol>'+
  '<div class="keys" aria-hidden="true"><span><kbd>j</kbd><kbd>k</kbd> move</span><span><kbd>↵</kbd> read</span><span><kbd>esc</kbd> back</span><span><kbd>/</kbd> search</span><span><kbd>n</kbd> next hit</span><span><kbd>f</kbd> filters</span></div></section>'+
  '<div class="reader" id="reader" tabindex="-1" role="region" aria-label="Reader"></div></div></div><div class="scrim" id="scrim"></div>';
function sabRanges(s){var out=[];String(s||'').split(/,\s*/).forEach(function(part){var m=part.trim().match(/^(\d+)(?:-(\d+))?$/);if(m)out.push([+m[1],+(m[2]||m[1])])});return out}
function textOf(html){var d=document.createElement('div');d.innerHTML=html;return d.textContent.replace(/\s+/g,' ').trim()}
function sideHTML(s){return '<p class="lbl">'+s.l+'</p>'+s.p.map(function(pt){return (pt.q||'')+'<p class="ref">'+pt.r+'</p>'}).join('')}
var D={
  books:DATA.books.map(function(b){return{n:b.n,t:b.t,g:b.grp}}),cats:DATA.cats,pages:DATA.pages,site:DATA.site,
  verses:DATA.verses.map(function(v){return{ref:v.r,text:v.t,svg:v.e}}),
  arts:DATA.arts.map(function(a){return{s:a.s,t:a.t,d:a.iso,b:a.bk,r:a.refs,c:a.cat,sab:a.sab,sr:sabRanges(a.sab),w:a.w,n:a.sides.length,
    v:a.v?textOf(a.v):'',u:a.src,sides:a.sides.map(sideHTML),body:a.body}})
};
var BOOKS=D.books,CATS=D.cats,ARTS=D.arts;
var ABBR='Gen Exo Lev Num Deu Jos Jdg Rut 1Sa 2Sa 1Ki 2Ki 1Ch 2Ch Ezr Neh Est Job Psa Pro Ecc Sng Isa Jer Lam Eze Dan Hos Joe Amo Oba Jon Mic Nah Hab Zep Hag Zec Mal Mat Mrk Luk Joh Act Rom 1Co 2Co Gal Eph Php Col 1Th 2Th 1Ti 2Ti Tit Phm Heb Jas 1Pe 2Pe 1Jn 2Jn 3Jn Jud Rev'.split(' ');
var $=function(id){return document.getElementById(id)};
var app=$('app'),qEl=$('q'),list=$('list'),reader=$('reader'),facetsEl=$('facets');
var mqNarrow=matchMedia('(max-width:760px)'),mqSheet=matchMedia('(max-width:1180px)');
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function slugify(s){return s.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')}
function plural(n,one,many){return n===1?one:many}
var MONTHS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
var MONTHS_L=['January','February','March','April','May','June','July','August','September','October','November','December'];
function fmtDate(d,long){var p=d.split('-');return (+p[2])+' '+(long?MONTHS_L:MONTHS)[+p[1]-1]+' '+p[0]}

/* ——— Book name lookup for reference parsing ——— */
var bookByKey={};
BOOKS.forEach(function(b,i){
  var n=b.n.toLowerCase(),keys=[n,n.replace(/\s+/g,''),ABBR[i].toLowerCase()];
  var m=n.match(/^([123]) (.+)$/);
  if(m){keys.push(m[1]+' '+m[2].slice(0,3),m[1]+m[2].slice(0,3),m[1]+' '+m[2].slice(0,2));}
  else{keys.push(n.slice(0,3),n.slice(0,4))}
  keys.forEach(function(k){if(!(k in bookByKey))bookByKey[k]=i});
});
Object.assign(bookByKey,{'psalm':18,'ps':18,'song of songs':21,'song':21,'mk':40,'mt':39,'lk':41,'jn':42,'rev':65,'revelations':65,'phil':49,'philem':56,'jas':58,'jude':64});
var bookAlt=Object.keys(bookByKey).filter(function(k){return bookByKey[k]!=null}).sort(function(a,b){return b.length-a.length}).map(function(k){return k.replace(/ /g,'\\s*')}).join('|');
var REF_RE=new RegExp('(?:^|\\s)('+bookAlt+')\\.?\\s*(\\d{1,3})(?:\\s*[:.]\\s*(\\d{1,3})(?:\\s*[-–]\\s*(\\d{1,3}))?)?(?=\\s|$|[,;])','i');
var fullAlt=BOOKS.map(function(b){return b.n.toLowerCase()}).concat(['psalm','song of songs','revelations']).sort(function(a,b){return b.length-a.length}).map(function(k){return k.replace(/ /g,'\\s*')}).join('|');
var FULL_RE=new RegExp('(?:^|\\s)('+fullAlt+')(?=\\s|$)','i');
function keyToBook(k){k=k.toLowerCase().replace(/\s+/g,' ');if(k in bookByKey)return bookByKey[k];k=k.replace(/ /g,'');return bookByKey[k]}

function parseRef(s){
  var m=s.match(/^(.+?)\s+(\d+)(?::(\d+)(?:\s*[-–]\s*(\d+))?)?/);if(!m)return null;
  var bi=-1;for(var i=0;i<BOOKS.length;i++){if(BOOKS[i].n===m[1]){bi=i;break}}
  if(bi<0){var k=keyToBook(m[1]);bi=k==null?-1:k}
  if(bi<0)return null;
  var v1=m[3]?+m[3]:null;return{b:bi,c:+m[2],v1:v1,v2:m[4]?+m[4]:v1};
}
/* ——— Prepare articles ——— */
var SAB_BUCKETS=[['1–100',1,100],['101–200',101,200],['201–300',201,300],['301–400',301,400],['401–492',401,492],['493 and up',493,1e9]];
ARTS.forEach(function(a,i){
  a.i=i;a.y=a.d.slice(0,4);
  a.pr=a.r.map(parseRef).filter(Boolean);
  var f=a.pr[0];
  /* Roundups cite dozens of books, so their first reference says nothing: they file after Revelation by series number. */
  a.round=a.r.length>12;
  var isl=a.c.some(function(c){return CATS[c].n==='Islamic Contradictions'}),lead=(a.t.match(/^(\d+)/)||[])[1];
  if(a.round){var series=isl&&lead?'ISL':a.sr.length?'SAB':'';a.call=series==='ISL'?'ISL '+lead:series==='SAB'?'SAB '+a.sr[0][0]:'Mixed';a.key=[series==='SAB'?66:series==='ISL'?67:68,series==='SAB'?a.sr[0][0]:+(lead||0),0]}
  else{a.key=f?[f.b,f.c,f.v1||0]:(a.b.length?[a.b[0],0,0]:[69,0,0]);a.call=f?ABBR[f.b]+' '+f.c:(a.b.length?ABBR[a.b[0]]:'—')}
  a.tl=a.t.toLowerCase();a.rl=a.r.join(' · ').toLowerCase();
  a.cl=a.c.map(function(c){return CATS[c].n}).join(' ').toLowerCase();
  a.tst={};a.b.forEach(function(b){a.tst[BOOKS[b].t]=1});
  a.sb=[];SAB_BUCKETS.forEach(function(bk,j){if(a.sr.some(function(r){return r[0]<=bk[2]&&r[1]>=bk[1]}))a.sb.push(j)});
  if(!a.sr.length)a.sb.push(6);
  a.sabn=a.sr.length?a.sr[0][0]:1e9;
});
var textReady=false;
function ensureText(){if(textReady)return;textReady=true;
  ARTS.forEach(function(a){a.tx=(a.sides.join(' ')+' '+a.body).replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/\s+/g,' ');a.txl=a.tx.toLowerCase()});
}
var bySlug={};ARTS.forEach(function(a){bySlug[a.s]=a});
var bookSlug=BOOKS.map(function(b){return slugify(b.n)});
var catSlug=CATS.map(function(c){return slugify(c.n)});

/* ——— Facets model ——— */
var FACETS=[
  {id:'t',label:'Testament',vals:[{k:'OT',n:'Old Testament'},{k:'NT',n:'New Testament'}],has:function(a,k){return !!a.tst[k]}},
  {id:'c',label:'Series',vals:CATS.map(function(c,i){return{k:catSlug[i],n:c.n,i:i}}),has:function(a,k){return a.c.indexOf(catSlug.indexOf(k))>-1}},
  {id:'n',label:'Sides compared',vals:[{k:'2',n:'2 sides'},{k:'3',n:'3 sides'},{k:'4',n:'4 sides'},{k:'0',n:'Essay or roundup'}],has:function(a,k){return String(a.n)===k}},
  {id:'sab',label:'SAB contradiction no.',vals:SAB_BUCKETS.map(function(b,j){return{k:String(j),n:b[0]}}).concat([{k:'6',n:'No SAB number'}]),has:function(a,k){return a.sb.indexOf(+k)>-1}},
  {id:'y',label:'Year published',vals:['2010','2011','2012','2013','2014','2015','2016'].map(function(y){return{k:y,n:y}}),has:function(a,k){return a.y===k}},
  {id:'b',label:'Books',vals:BOOKS.map(function(b,i){return{k:bookSlug[i],n:b.n,i:i,g:b.g}}),has:function(a,k){return a.b.indexOf(bookSlug.indexOf(k))>-1},grouped:true}
];
var FBYID={};FACETS.forEach(function(f){FBYID[f.id]=f});

/* ——— State (mirrored in the URL hash) ——— */
var S={q:'',f:{},sort:'',a:null,p:null};
FACETS.forEach(function(f){S.f[f.id]=[]});
function readHash(){
  var h=location.hash.replace(/^#index\??/,''),P=new URLSearchParams(h);
  S.q=P.get('q')||'';S.sort=P.get('sort')||'';S.a=P.get('a');S.p=P.get('p');
  if(S.a&&!bySlug[S.a])S.a=null;
  if(S.p&&!D.pages[S.p])S.p=null;
  FACETS.forEach(function(f){var v=P.get(f.id);S.f[f.id]=v?v.split(',').filter(function(k){return f.vals.some(function(x){return x.k===k})}):[]});
}
function writeHash(push){
  var P=new URLSearchParams();
  if(S.q)P.set('q',S.q);
  FACETS.forEach(function(f){if(S.f[f.id].length)P.set(f.id,S.f[f.id].join(','))});
  if(S.sort)P.set('sort',S.sort);
  if(S.a)P.set('a',S.a);if(S.p)P.set('p',S.p);
  var h=P.toString().replace(/%2C/g,',').replace(/%3A/g,':').replace(/\+/g,'%20');
  var url=location.pathname+location.search+'#index'+(h?'?'+h:'');
  if(url===location.pathname+location.search+location.hash)return;
  try{if(push)history.pushState({cbc:readingOpen?'open':'list'},'',url);else history.replaceState(history.state,'',url)}catch(e){}
}

/* ——— Query parsing ——— */
function parseQuery(q){
  var Q={refs:[],books:[],sabs:[],terms:[],raw:q.trim()};
  var s=' '+q.toLowerCase()+' ';
  s=s.replace(/"([^"]+)"/g,function(_,p){Q.terms.push(p.trim());return ' '});
  s=s.replace(/(?:\bsab\s*|#)(\d{1,4})\b/g,function(_,n){Q.sabs.push(+n);return ' '});
  var m,guard=0;
  while((m=REF_RE.exec(s))&&guard++<6){
    var bi=keyToBook(m[1]);
    if(bi!=null)Q.refs.push({b:bi,c:+m[2],v1:m[3]?+m[3]:null,v2:m[4]?+m[4]:(m[3]?+m[3]:null)});
    s=s.slice(0,m.index)+' '+s.slice(m.index+m[0].length);
  }
  /* A bare full book name ("Mark", "2 Kings") filters by book instead of matching body text. */
  guard=0;
  while((m=FULL_RE.exec(s))&&guard++<6){var b=keyToBook(m[1]);if(b!=null)Q.books.push(b);s=s.slice(0,m.index)+' '+s.slice(m.index+m[0].length)}
  s.split(/\s+/).forEach(function(w){
    w=w.replace(/^[^\w’']+|[^\w’']+$/g,'');
    if(!w)return;
    if(/^\d{1,4}$/.test(w)){Q.sabs.push(+w);return}
    if(w.length>1)Q.terms.push(w);
  });
  return Q;
}
function refHit(a,r){
  var best=0;
  a.pr.forEach(function(p,j){
    if(p.b!==r.b||p.c!==r.c)return;
    var s;
    if(r.v1==null)s=30;else if(p.v1==null)s=24;else s=(p.v1<=r.v2&&(p.v2||p.v1)>=r.v1)?40:14;
    if(j<4)s+=8;
    best=Math.max(best,s);
  });
  return a.round?Math.round(best/2):best;
}
function scoreArt(a,Q){
  var sc=0;
  for(var i=0;i<Q.refs.length;i++){var h=refHit(a,Q.refs[i]);if(!h){
      ensureText();var r=Q.refs[i],lit=(BOOKS[r.b].n+' '+r.c+(r.v1?':'+r.v1:'')).toLowerCase();
      if(a.txl.indexOf(lit)>-1)h=4;else return 0}
    sc+=h}
  for(i=0;i<Q.books.length;i++){var bi=Q.books[i];if(a.b.indexOf(bi)>-1)sc+=12;else if(a.tl.indexOf(BOOKS[bi].n.toLowerCase())>-1)sc+=8;else return 0}
  for(i=0;i<Q.sabs.length;i++){var n=Q.sabs[i];
    if(a.sr.some(function(r){return n>=r[0]&&n<=r[1]}))sc+=a.sr.length===1&&a.sr[0][0]===a.sr[0][1]?40:10;
    else if(a.tl.indexOf(String(n))>-1)sc+=6;else return 0}
  for(i=0;i<Q.terms.length;i++){var t=Q.terms[i];
    if(a.tl.indexOf(t)>-1)sc+=10;else if(a.rl.indexOf(t)>-1)sc+=6;else if(a.cl.indexOf(t)>-1)sc+=4;
    else{ensureText();if(a.txl.indexOf(t)>-1)sc+=1;else return 0}}
  return sc||1;
}

var VIEW={rows:[],scores:{},Q:null,cursor:-1};
function compute(){
  var Q=parseQuery(S.q),hasQ=!!Q.raw;
  var scores={},base=[];
  ARTS.forEach(function(a){var s=hasQ?scoreArt(a,Q):1;if(s){scores[a.i]=s;base.push(a)}});
  function passes(a,skip){
    for(var j=0;j<FACETS.length;j++){var f=FACETS[j];if(f.id===skip)continue;var sel=S.f[f.id];
      if(sel.length&&!sel.some(function(k){return f.has(a,k)}))return false}
    return true}
  var rows=base.filter(function(a){return passes(a,null)});
  var counts={};
  FACETS.forEach(function(f){var pool=base.filter(function(a){return passes(a,f.id)});var c={};
    f.vals.forEach(function(v){c[v.k]=0});pool.forEach(function(a){f.vals.forEach(function(v){if(f.has(a,v.k))c[v.k]++})});counts[f.id]=c});
  var sort=S.sort||(hasQ?'rel':'canon');
  var oneBook=S.f.b.length===1?bookSlug.indexOf(S.f.b[0]):-1;
  ARTS.forEach(function(a){a.k2=null;a.call2=null;if(oneBook<0)return;
    var p=a.pr.filter(function(r){return r.b===oneBook})[0];
    if(p&&!a.round){a.k2=[oneBook,p.c,p.v1||0];a.call2=ABBR[oneBook]+' '+p.c}});
  var cmp={
    rel:function(a,b){return scores[b.i]-scores[a.i]||ck(a,b)},
    canon:ck,
    '-canon':function(a,b){return ck(b,a)},
    title:function(a,b){return a.t.localeCompare(b.t)},
    '-title':function(a,b){return b.t.localeCompare(a.t)},
    date:function(a,b){return b.d.localeCompare(a.d)},
    '-date':function(a,b){return a.d.localeCompare(b.d)},
    sab:function(a,b){return a.sabn-b.sabn||ck(a,b)},
    '-sab':function(a,b){return (b.sabn===1e9?-1:b.sabn)-(a.sabn===1e9?-1:a.sabn)||ck(a,b)}
  }[sort]||ck;
  rows.sort(cmp);
  /* Strip shows matches for every book under the other filters, ignoring the book filter itself. */
  var stripPool=base.filter(function(a){return passes(a,'b')}),strip=BOOKS.map(function(){return 0});
  stripPool.forEach(function(a){a.b.forEach(function(b){strip[b]++})});
  VIEW={rows:rows,scores:scores,Q:Q,counts:counts,strip:strip,bpool:stripPool,sort:sort,hasQ:hasQ};
}
function ck(a,b){var x=a.k2||a.key,y=b.k2||b.key;return x[0]-y[0]||x[1]-y[1]||x[2]-y[2]||a.t.localeCompare(b.t)}

/* ——— Highlighting ——— */
function hlTerms(){var Q=VIEW.Q;if(!Q||!Q.raw)return[];
  var t=Q.terms.slice();Q.refs.forEach(function(r){t.push(BOOKS[r.b].n+' '+r.c+(r.v1?':'+r.v1:''))});
  Q.books.forEach(function(b){t.push(BOOKS[b].n)});
  return t.filter(function(x){return x.length>1})}
function hlRe(){var t=hlTerms();if(!t.length)return null;
  return new RegExp('('+t.sort(function(a,b){return b.length-a.length}).map(function(x){return x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}).join('|')+')','gi')}
function hl(text,re){var s=esc(text);if(!re)return s;return s.replace(new RegExp(re.source.replace(/&/g,'&amp;'),'gi'),'<mark>$1</mark>')}
function snippet(a,re){
  if(!re||!a.txl)return'';var t=hlTerms(),pos=-1,len=0;
  if(VIEW.Q.terms.every(function(x){return a.tl.indexOf(x)>-1}))return'';
  for(var i=0;i<t.length;i++){var p=a.txl.indexOf(t[i].toLowerCase());if(p>-1&&(pos<0||p<pos)){pos=p;len=t[i].length}}
  if(pos<0)return'';
  var st=Math.max(0,pos-70),en=Math.min(a.tx.length,pos+len+110);
  var s=a.tx.slice(st,en);if(st>0)s='…'+s.replace(/^\S*\s/,'');if(en<a.tx.length)s=s.replace(/\s\S*$/,'')+'…';
  return hl(s,re)}

/* ——— Render: strip ——— */
var canonEl=$('canon');
(function buildStrip(){
  var h='<span class="tlabel" aria-hidden="true">OT</span>';
  BOOKS.forEach(function(b,i){
    if(i===39)h+='<span class="tdiv" aria-hidden="true"></span><span class="tlabel" aria-hidden="true">NT</span>';
    h+='<button type="button" class="bk" data-b="'+i+'" aria-pressed="false"><span class="bars"><span class="g"></span><span class="v"></span><span class="z"></span></span><span class="ab" aria-hidden="true">'+ABBR[i]+'</span><span class="tip" aria-hidden="true"></span></button>';
  });
  canonEl.innerHTML=h;
})();
var TOTAL=BOOKS.map(function(){return 0});ARTS.forEach(function(a){a.b.forEach(function(b){TOTAL[b]++})});
var MAXB=Math.max.apply(null,TOTAL);
function renderStrip(){
  var sel=S.f.b;
  canonEl.querySelectorAll('.bk').forEach(function(el){
    var i=+el.dataset.b,n=VIEW.strip[i],tot=TOTAL[i],on=sel.indexOf(bookSlug[i])>-1;
    el.querySelector('.g').style.height=(tot?Math.max(2,tot/MAXB*100):0)+'%';
    el.querySelector('.v').style.height=(n?Math.max(2,n/MAXB*100):0)+'%';
    el.querySelector('.z').style.display=tot?'none':'block';
    el.setAttribute('aria-pressed',on?'true':'false');
    var label=BOOKS[i].n+', '+n+(n!==tot?' of '+tot:'')+' '+plural(tot,'article','articles');
    el.setAttribute('aria-label',label);
    el.querySelector('.tip').innerHTML=esc(BOOKS[i].n)+' <b>'+n+(n!==tot?'/'+tot:'')+'</b>';
  });
}

/* ——— Render: facets ——— */
var fgrid=$('fgrid'),openGroups={};
function fv(f,v,c){
  var on=S.f[f.id].indexOf(v.k)>-1,id='f-'+f.id+'-'+v.k;
  return '<label class="fv'+(c||on?'':' zero')+'" for="'+id+'"><input type="checkbox" id="'+id+'" data-f="'+f.id+'" data-k="'+esc(v.k)+'"'+(on?' checked':'')+'><span class="nm" title="'+esc(v.n)+'">'+esc(v.n)+'</span><span class="ct">'+c+'</span></label>'}
function renderFacets(){
  var focusId=document.activeElement&&document.activeElement.id,h='';
  FACETS.forEach(function(f){
    var c=VIEW.counts[f.id],sel=S.f[f.id];
    h+='<fieldset class="fgroup"><legend><span>'+f.label+'</span>'+(sel.length?'<span class="fh"><button type="button" data-clear="'+f.id+'">Clear</button></span>':'')+'</legend>';
    if(f.grouped){
      var groups=[];f.vals.forEach(function(v){var g=groups[groups.length-1];if(!g||g.n!==v.g){g={n:v.g,vals:[]};groups.push(g)}g.vals.push(v)});
      groups.forEach(function(g){
        var anyOn=g.vals.some(function(v){return sel.indexOf(v.k)>-1});
        var gcount=VIEW.bpool.filter(function(a){return g.vals.some(function(v){return a.b.indexOf(v.i)>-1})}).length;
        var open=openGroups[g.n]!=null?openGroups[g.n]:anyOn;
        h+='<details class="bg" data-g="'+esc(g.n)+'"'+(open?' open':'')+'><summary><span>'+esc(g.n)+'</span><span class="ct">'+gcount+'</span></summary>';
        g.vals.forEach(function(v){h+=fv(f,v,c[v.k])});h+='</details>';
      });
    }else{
      f.vals.forEach(function(v){if(f.id==='c'&&!c[v.k]&&sel.indexOf(v.k)<0&&VIEW.hasQ)return;h+=fv(f,v,c[v.k])});
    }
    h+='</fieldset>';
  });
  var st=facetsEl.scrollTop;fgrid.innerHTML=h;facetsEl.scrollTop=st;
  if(focusId){var el=document.getElementById(focusId);if(el&&fgrid.contains(el))el.focus({preventScroll:true})}
  var n=0;FACETS.forEach(function(f){n+=S.f[f.id].length});
  $('fopen').textContent=n?'Filters · '+n:'Filters';
  $('fdone').textContent='Show '+VIEW.rows.length+' '+plural(VIEW.rows.length,'result','results');
}

/* ——— Render: list ——— */
function renderList(){
  var re=hlRe(),h='',rows=VIEW.rows;
  if(VIEW.hasQ&&re&&(VIEW.Q.terms.length||VIEW.Q.refs.length))ensureText();
  rows.forEach(function(a,idx){
    var sel=a.s===S.a,sn=VIEW.hasQ&&VIEW.Q.terms.length?snippet(a,re):'';
    var refs=a.r.length?a.r.slice(0,4).join(' · ')+(a.r.length>4?' · +'+(a.r.length-4):''):a.b.map(function(b){return BOOKS[b].n}).join(', ');
    h+='<li class="row" role="option" id="r-'+a.s+'" data-i="'+a.i+'" aria-selected="'+sel+'">'+
      '<span class="call'+(a.round?' rd':'')+'">'+esc(a.call2||a.call)+'</span>'+
      '<span><span class="ttl">'+hl(a.t,re)+'</span><span class="sub">'+hl(refs,re)+'</span>'+(sn?'<span class="snip">'+sn+'</span>':'')+'</span>'+
      '<span class="pips p'+a.n+'" title="'+(a.n?a.n+' sides':'Not split')+'" aria-label="'+(a.n?a.n+' sides':'not split')+'">'+(a.n?'<i></i>'.repeat(a.n):'<i></i>')+'</span>'+
      '<span class="sab'+(a.sab?'':' none')+'">'+(a.sab?esc(a.sab.length>7?a.sab.split(/[-,]/)[0]+'+':a.sab):'—')+'</span>'+
      '<span class="yr">'+a.y+'</span></li>';
  });
  if(!rows.length&&only){var ob=bookSlug.indexOf(S.f.b[0]);h+='<li class="empty dup" role="presentation"><b>No article in the archive cites '+esc(BOOKS[ob].n)+'.</b>The book page beside this list shows its neighbours.</li>'}
  if(!rows.length&&!only){
    var zb=VIEW.hasQ&&VIEW.Q.books.filter(function(b){return !TOTAL[b]})[0];
    var why=zb!=null&&zb!==false?'No article in the archive cites '+esc(BOOKS[zb].n)+'.':VIEW.hasQ?'Nothing matches “'+esc(S.q)+'”'+(anyFacet()?' with these filters':'')+'.':'No article fits these filters together.';
    h='<li class="empty" role="presentation"><b>'+why+'</b>Try a reference like <button type="button" data-try="Matthew 27">Matthew 27</button>, a SAB number like <button type="button" data-try="SAB 264">SAB 264</button>'+(anyFacet()?', or <button type="button" data-clearall>clear the filters</button>':'')+'.</li>';
  }
  var only=S.f.b.length===1&&!VIEW.hasQ&&FACETS.every(function(f){return f.id==='b'||!S.f[f.id].length});
  if(only)h='<li class="intro bookhead" role="presentation">'+bookHTML(bookSlug.indexOf(S.f.b[0]),false)+'</li>'+(rows.length?h:'');
  else if(!VIEW.hasQ&&!anyFacet()&&rows.length)h='<li class="intro" role="presentation">'+VERSE+'<p>Ben Van Noort answers 199 alleged Bible contradictions. Search by passage, SAB number, or text.</p></li>'+h;
  list.innerHTML=h;
  list.setAttribute('aria-activedescendant',S.a&&bySlug[S.a]&&rows.indexOf(bySlug[S.a])>-1?'r-'+S.a:'');
  var n=rows.length;
  $('rcount').innerHTML=n+' <span>of 199 articles</span>';
  document.querySelectorAll('#colhead [data-sort]').forEach(function(b){
    var k=b.dataset.sort,s=VIEW.sort;b.setAttribute('aria-sort',s===k?(k==='date'?'descending':'ascending'):s==='-'+k?(k==='date'?'ascending':'descending'):'none')});
  renderChips();
}
function anyFacet(){return FACETS.some(function(f){return S.f[f.id].length})}
function renderChips(){
  var h='',X='<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  FACETS.forEach(function(f){S.f[f.id].forEach(function(k){var v=f.vals.find(function(x){return x.k===k});
    h+='<button type="button" class="chip" data-f="'+f.id+'" data-k="'+esc(k)+'" aria-label="Remove filter '+esc(v.n)+'"><span>'+esc(v.n)+'</span>'+X+'</button>'})});
  $('chips').innerHTML=h;
}

/* ——— Render: reader ——— */
function rbar(extra){
  return '<div class="rbar"><button type="button" class="ib back" id="back" aria-label="Back to list"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>'+(extra||'')+'</div>'}
function credit(u,date){
  var src=u||D.site.original_url;
  return '<footer class="credit"><p>'+(date?'Originally published '+fmtDate(date,true)+' at ':'Source: ')+'<a href="'+esc(src)+'" target="_blank" rel="noopener">'+esc(src.replace(/^https?:\/\/(www\.)?/,'').replace(/\/$/,''))+'</a>.</p>'+
    '<p>By B.J.E. (Ben) Van Noort. Recovered from the Internet Archive, wording unchanged. Free copying permitted, announcing source prescribed.</p></footer>'}
function renderArticle(a){
  var idx=VIEW.rows.indexOf(a),n=VIEW.rows.length;
  var pos=idx>-1?'<span class="pos">'+(idx+1)+' / '+n+'</span>':'<span class="pos">not in current results</span>';
  var nav='<span class="sp"></span>'+pos+'<button type="button" class="ib" data-step="-1" aria-label="Previous article"'+(idx<=0?' disabled':'')+'><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg></button><button type="button" class="ib" data-step="1" aria-label="Next article"'+(idx<0||idx>=n-1?' disabled':'')+'><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>';
  var refs=a.r.slice(0,24).map(function(r){return '<li><button type="button" data-try="'+esc(r)+'">'+esc(r)+'</button></li>'}).join('')+(a.r.length>24?'<li><button type="button" class="more" data-allrefs>+'+(a.r.length-24)+' more</button></li>':'');
  var sides='';
  if(a.n){sides='<section class="passages n'+a.n+'" aria-label="The passages, side by side">'+a.sides.map(function(s,i){return '<div class="side"><span class="key">'+'ABCD'[i]+'</span>'+s+'</div>'}).join('')+'</section>'}
  var cats=a.c.map(function(c){return CATS[c].n}).join(', ');
  var meta='<p class="meta"><span>'+fmtDate(a.d,true)+'</span>'+(a.sab?'<span>SAB '+esc(a.sab)+'</span>':'')+'<span>'+Math.max(1,Math.ceil(a.w/230))+' min read</span>'+(cats?'<span>'+esc(cats)+'</span>':'')+'</p>';
  reader.innerHTML=rbar(nav)+'<article class="doc"><div class="callno">'+esc(a.call)+(a.b.length?' · '+esc(a.b.slice(0,3).map(function(b){return BOOKS[b].n}).join(', '))+(a.b.length>3?' +'+(a.b.length-3):''):'')+'</div><h1>'+esc(a.t)+'</h1>'+meta+(refs?'<ul class="refs" aria-label="Passages cited, select to search">'+refs+'</ul>':'')+sides+'<div class="prose">'+a.body+'</div>'+(a.v?'<div class="verdict"><span class="vk">Verdict</span><p>'+esc(a.v)+'</p></div>':'')+credit(a.u,a.d)+'</article>';
  markReader();reader.scrollTop=0;
}
function markReader(){
  var re=hlRe();hits=[];hitAt=-1;if(!re)return;
  var root=reader.querySelector('.doc');if(!root)return;
  var w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,{acceptNode:function(n){return n.parentNode.closest('.rbar,.refs,.credit,mark')?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT}}),nodes=[],n;
  while((n=w.nextNode()))nodes.push(n);
  var rx=new RegExp(re.source,'gi');
  nodes.forEach(function(node){var t=node.nodeValue;rx.lastIndex=0;if(!rx.test(t))return;rx.lastIndex=0;
    var frag=document.createDocumentFragment(),last=0,m;
    while((m=rx.exec(t))){if(m.index>last)frag.appendChild(document.createTextNode(t.slice(last,m.index)));var mk=document.createElement('mark');mk.className='hit';mk.textContent=m[0];frag.appendChild(mk);hits.push(mk);last=m.index+m[0].length;if(!m[0].length)rx.lastIndex++}
    if(last<t.length)frag.appendChild(document.createTextNode(t.slice(last)));node.parentNode.replaceChild(frag,node)});
}
var hits=[],hitAt=-1;
function nextHit(dir){if(!hits.length)return;if(hitAt>-1)hits[hitAt].classList.remove('on');hitAt=(hitAt+dir+hits.length)%hits.length;var h=hits[hitAt];h.classList.add('on');h.scrollIntoView({block:'center'})}

function verseHTML(){var v=D.verses[Math.floor(Math.random()*D.verses.length)];
  return '<figure class="verse"><svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+v.svg+'</svg><div><blockquote>'+v.text+'</blockquote><figcaption>'+esc(v.ref)+' · KJV</figcaption></div></figure>'}
var VERSE=verseHTML();
function renderHome(){
  var n=VIEW.rows.length,status='';
  if(VIEW.hasQ||anyFacet())status='<p><b>'+n+' '+plural(n,'article matches','articles match')+'.</b> '+(n?'Press <kbd class="kbdhint">↓</kbd> or pick one from the list to read it here.':'Clear a filter or try a shorter search.')+'</p>';
  var sabSingle=ARTS.filter(function(a){return a.sr.length===1&&a.sr[0][0]===a.sr[0][1]}).length;
  reader.innerHTML=rbar('<span class="pos">Index</span>')+'<div class="home">'+VERSE+status+
    '<h2>Ben Van Noort answers 199 alleged Bible contradictions</h2><p>Each article sets the passages side by side, then gives his reading and a verdict. Type a passage, SAB number, or word above to filter the list.</p>'+
    '<ul class="tries">'+['Mark 15','2 Kings 22:20','SAB 264','Josiah','“three days”','Judas'].map(function(t){return '<li><button type="button" data-try="'+esc(t.replace(/[“”]/g,'"'))+'">'+esc(t)+'</button></li>'}).join('')+'</ul>'+
    '<div class="stats"><div><b>199</b><span>articles, 2010–2016</span></div><div><b>63</b><span>of 66 books cited</span></div><div><b>'+sabSingle+'</b><span>single SAB answers</span></div><div><b>20</b><span>SAB roundups</span></div></div>'+
    '<h2 class="kbdhint">Keyboard</h2><dl class="ktable kbdhint"><dt><kbd>/</kbd></dt><dd>Search</dd><dt><kbd>j</kbd><kbd>k</kbd></dt><dd>Next and previous article</dd><dt><kbd>↵</kbd></dt><dd>Focus the reader pane</dd><dt><kbd>esc</kbd></dt><dd>Return to the list, or clear the search</dd><dt><kbd>n</kbd><kbd>N</kbd></dt><dd>Next and previous search hit</dd><dt><kbd>f</kbd></dt><dd>Open filters</dd></dl>'+
    '<h2>About this archive</h2><p>The original site went offline in 2026. This index is rebuilt from the Internet Archive copy, with the author’s wording unchanged. <a href="#p/about-me">About Ben Van Noort</a>.</p>'+
    credit(D.site.original_url,null)+'</div>';
}
function renderBook(bi){
  reader.innerHTML=rbar('<span class="pos">Book</span>')+'<div class="home bookhead">'+bookHTML(bi,true)+credit(null,null)+'</div>';
}
function bookHTML(bi,wide){
  var b=BOOKS[bi],arts=ARTS.filter(function(a){return a.b.indexOf(bi)>-1}),ch={},maxc=0,maxch=0;
  arts.forEach(function(a){var seen={};a.pr.forEach(function(p){if(p.b===bi&&!seen[p.c]){seen[p.c]=1;ch[p.c]=(ch[p.c]||0)+1;maxc=Math.max(maxc,ch[p.c]);maxch=Math.max(maxch,p.c)}})});
  var CHAPTERS=[50,40,27,36,34,24,21,4,31,24,22,25,29,36,10,13,10,42,150,31,12,8,66,52,5,48,12,14,3,9,1,4,7,3,3,3,2,14,4,28,16,24,21,28,16,16,13,6,6,4,4,5,3,6,4,3,1,13,5,5,3,5,1,1,1,22][bi];
  var cells='';for(var c=1;c<=CHAPTERS;c++){var k=ch[c]||0,lv=k?(k/maxc>.66?3:k/maxc>.33?2:1):0;
    cells+='<button type="button" class="'+(lv?'h'+lv:'')+'"'+(k?' data-try="'+esc(b.n+' '+c)+'" aria-label="'+esc(b.n)+' chapter '+c+', '+k+' '+plural(k,'article','articles')+'"':' disabled aria-label="'+esc(b.n)+' chapter '+c+', none"')+'>'+c+(k>1?'<span class="n" aria-hidden="true">'+k+'</span>':'')+'</button>'}
  var body;
  if(!arts.length){
    var near=[bi-1,bi+1].filter(function(i){return i>=0&&i<66&&TOTAL[i]}).map(function(i){return '<button type="button" class="linkish" data-book="'+i+'">'+esc(BOOKS[i].n)+' ('+TOTAL[i]+')</button>'}).join(' or ');
    body='<p>No article in the archive cites '+esc(b.n)+'.'+(near?' Its neighbours do: '+near+'.':'')+'</p>';
  }else body='<h2>Chapters cited</h2><p class="legend">Stronger shading marks chapters with more articles. Pick a chapter to search it.</p><div class="chmap">'+cells+'</div>';
  return '<span class="tm">'+(b.t==='OT'?'Old Testament':'New Testament')+' · '+esc(b.g)+' · book '+(bi+1)+' of 66</span><h1>'+esc(b.n)+'</h1>'+(arts.length?'<p>'+arts.length+' '+plural(arts.length,'article cites','articles cite')+' '+esc(b.n)+'.'+(wide?' The list sorts them by chapter.':'')+'</p>':'')+body;
}
function renderPage(slug){
  var p=D.pages[slug];
  reader.innerHTML=rbar('<span class="pos">Page</span>')+'<article class="doc"><h1>'+esc(p.t)+'</h1><div class="prose">'+p.body+'</div>'+credit(p.u,null)+'</article>';
  reader.scrollTop=0;
}
var lastReader='';
function renderReader(force){
  var key=S.a?'a:'+S.a:S.p?'p:'+S.p:(S.f.b.length===1&&!S.q?'b:'+S.f.b[0]:'h');
  if(key.charAt(0)==='a'||key.charAt(0)==='h')key+='|'+S.q+'|'+VIEW.rows.length;
  if(!force&&key===lastReader){return}
  var keepScroll=lastReader.split('|')[0]===key.split('|')[0]&&key.charAt(0)==='a';
  var st=reader.scrollTop;lastReader=key;
  if(S.a)renderArticle(bySlug[S.a]);
  else if(S.p)renderPage(S.p);
  else if(S.f.b.length===1&&!S.q)renderBook(bookSlug.indexOf(S.f.b[0]));
  else renderHome();
  if(keepScroll)reader.scrollTop=st;
}

/* ——— Update cycle ——— */
function update(opts){
  opts=opts||{};
  compute();renderStrip();renderFacets();renderList();renderReader();
  app.classList.toggle('reading',!!(mqNarrow.matches&&(S.a||S.p)&&readingOpen));
  $('clear').hidden=!S.q;
  if(opts.hash!==false)writeHash(opts.push);
  if(opts.scroll!==false)scrollToSel();
}
function scrollToSel(){var el=S.a&&document.getElementById('r-'+S.a);if(el)el.scrollIntoView({block:'nearest'})}

/* ——— Selection & keyboard ——— */
var readingOpen=false,autoSel=false;
function select(slug,o){
  o=o||{};autoSel=false;
  if(S.a===slug&&!o.open){return}
  S.a=slug;S.p=null;
  var prev=list.querySelector('[aria-selected="true"]');if(prev)prev.setAttribute('aria-selected','false');
  var el=document.getElementById('r-'+slug);if(el){el.setAttribute('aria-selected','true');el.scrollIntoView({block:'nearest'})}
  list.setAttribute('aria-activedescendant',el?el.id:'');
  if(mqNarrow.matches&&o.open){readingOpen=true;app.classList.add('reading');writeHash(true)}
  else writeHash(false);
  renderReader();
}
function step(d){
  var rows=VIEW.rows;if(!rows.length)return;
  var i=S.a?rows.indexOf(bySlug[S.a]):-1;
  i=i<0?(d>0?0:rows.length-1):Math.max(0,Math.min(rows.length-1,i+d));
  select(rows[i].s);
}
function closeReader(){
  if(mqNarrow.matches&&readingOpen){
    if(history.state&&history.state.cbc==='open'){history.back();return}
    readingOpen=false;app.classList.remove('reading');S.p=null;writeHash(false);renderReader();
    var el=S.a&&document.getElementById('r-'+S.a);(el?list:list).focus({preventScroll:true});scrollToSel();
  }else{list.focus({preventScroll:true})}
}
function isTyping(e){var t=e.target;return t&&(t.tagName==='INPUT'&&t.type!=='checkbox'||t.tagName==='TEXTAREA'||t.isContentEditable)}
document.addEventListener('keydown',function(e){
  if(e.metaKey||e.ctrlKey||e.altKey)return;
  var k=e.key;
  if(facetsEl.classList.contains('open')&&k==='Escape'){closeSheet();e.preventDefault();return}
  if(e.target===qEl){
    if(k==='ArrowDown'){e.preventDefault();step(1);return}
    if(k==='ArrowUp'){e.preventDefault();step(-1);return}
    if(k==='Enter'){e.preventDefault();if(!S.a&&VIEW.rows.length)select(VIEW.rows[0].s);if(S.a)openReader();return}
    if(k==='Escape'){e.preventDefault();if(qEl.value){qEl.value='';onQuery()}else list.focus();return}
    if(k==='/'&&!qEl.value){e.preventDefault();return}
    return;
  }
  if(isTyping(e))return;
  if(k==='/'){e.preventDefault();qEl.focus();qEl.select();return}
  if(k==='f'){e.preventDefault();if(mqSheet.matches)openSheet();else{var c=fgrid.querySelector('input');c&&c.focus()}return}
  if(k==='n'||k==='N'){if(S.a){e.preventDefault();nextHit(k==='n'?1:-1)}return}
  var inReader=reader.contains(document.activeElement);
  if(k==='Escape'){e.preventDefault();if(inReader||readingOpen)closeReader();else if(S.q){qEl.value='';onQuery()}else if(S.a){S.a=null;update()}return}
  if(e.target.closest&&e.target.closest('.facets'))return;
  if(k==='j'||(k==='ArrowDown'&&!inReader)){e.preventDefault();step(1);return}
  if(k==='k'||(k==='ArrowUp'&&!inReader)){e.preventDefault();step(-1);return}
  if(k==='Enter'&&!inReader&&(document.activeElement===list||document.activeElement===document.body)){e.preventDefault();if(!S.a&&VIEW.rows.length)select(VIEW.rows[0].s);if(S.a)openReader();return}
  if((k==='Home'||k==='End')&&document.activeElement===list){e.preventDefault();if(VIEW.rows.length)select(VIEW.rows[k==='Home'?0:VIEW.rows.length-1].s)}
},sig);
function openReader(){
  if(mqNarrow.matches){readingOpen=true;app.classList.add('reading');writeHash(true)}
  reader.focus({preventScroll:true});
}

/* ——— Events ——— */
var qTimer;
function onQuery(){S.q=qEl.value;clearTimeout(qTimer);
  /* Keep the current article if it still matches; otherwise drop to the summary. */
  compute();if(S.a&&(autoSel||VIEW.rows.indexOf(bySlug[S.a])<0)&&!readingOpen)S.a=null;
  /* Desktop previews the top match, which is what Enter opens, until the reader moves the cursor. */
  autoSel=false;
  if(!mqNarrow.matches&&S.q.trim()&&!S.a&&VIEW.rows.length){S.a=VIEW.rows[0].s;autoSel=true}
  update({scroll:false});list.scrollTop=0;scrollToSel()}
qEl.addEventListener('input',onQuery);
$('sform').addEventListener('submit',function(e){e.preventDefault()});
$('clear').addEventListener('click',function(){qEl.value='';onQuery();qEl.focus()});
list.addEventListener('click',function(e){
  var t=e.target.closest('[data-try]');if(t){tryQuery(t.dataset.try);return}
  var bk=e.target.closest('[data-book]');if(bk){S.f.b=[bookSlug[+bk.dataset.book]];update();return}
  if(e.target.closest('[data-clearall]')){FACETS.forEach(function(f){S.f[f.id]=[]});update();return}
  var r=e.target.closest('.row');if(!r)return;select(ARTS[+r.dataset.i].s,{open:true});if(!mqNarrow.matches)list.focus({preventScroll:true});
});
canonEl.addEventListener('click',function(e){var b=e.target.closest('.bk');if(!b)return;toggleBook(+b.dataset.b,e.shiftKey)});
function toggleBook(i,add){var k=bookSlug[i],sel=S.f.b,on=sel.indexOf(k)>-1;
  S.f.b=on?sel.filter(function(x){return x!==k}):(add?sel.concat(k):[k]);
  if(!on&&S.f.b.length===1){S.a=null;S.p=null}
  update();list.scrollTop=0}
fgrid.addEventListener('change',function(e){var c=e.target;if(!c.dataset.f)return;var f=c.dataset.f,k=c.dataset.k;
  S.f[f]=c.checked?S.f[f].concat(k):S.f[f].filter(function(x){return x!==k});
  if(f==='b'&&S.f.b.length===1&&c.checked){S.a=null;S.p=null}
  update();list.scrollTop=0});
fgrid.addEventListener('click',function(e){var c=e.target.closest('[data-clear]');if(c){S.f[c.dataset.clear]=[];update()}});
fgrid.addEventListener('toggle',function(e){var d=e.target;if(d.dataset&&d.dataset.g)openGroups[d.dataset.g]=d.open},true);
$('chips').addEventListener('click',function(e){var c=e.target.closest('.chip');if(!c)return;var f=c.dataset.f;S.f[f]=S.f[f].filter(function(x){return x!==c.dataset.k});update()});
document.getElementById('colhead').addEventListener('click',function(e){var b=e.target.closest('[data-sort]');if(!b)return;var k=b.dataset.sort;
  S.sort=(VIEW.sort===k)?'-'+k:k;if(S.sort==='canon'&&!S.q)S.sort='';update()});
reader.addEventListener('click',function(e){
  var t=e.target.closest('[data-try]');if(t){e.preventDefault();tryQuery(t.dataset.try);return}
  var s=e.target.closest('[data-step]');if(s){step(+s.dataset.step);return}
  if(e.target.closest('#back')){closeReader();return}
  if(e.target.closest('[data-allrefs]')){var a=bySlug[S.a];var ul=reader.querySelector('.refs');ul.innerHTML=a.r.map(function(r){return '<li><button type="button" data-try="'+esc(r)+'">'+esc(r)+'</button></li>'}).join('');return}
  var bk=e.target.closest('[data-book]');if(bk){S.f.b=[bookSlug[+bk.dataset.book]];S.a=null;update();return}
  var a=e.target.closest('a[href^="#a/"]');if(a){var slug=a.getAttribute('href').slice(3).split('?')[0];if(!bySlug[slug])return;e.preventDefault();
    if(VIEW.rows.indexOf(bySlug[slug])<0){S.q='';qEl.value='';FACETS.forEach(function(f){S.f[f.id]=[]})}
    S.a=slug;S.p=null;update({push:true});reader.scrollTop=0;return}
  var p=e.target.closest('a[href^="#p/"]');if(p){var ps=p.getAttribute('href').slice(3);if(!D.pages[ps])return;e.preventDefault();S.p=ps;S.a=null;if(mqNarrow.matches)readingOpen=true;update({push:true});return}
});
function tryQuery(q){qEl.value=q;S.q=q;S.a=null;S.p=null;if(mqNarrow.matches&&readingOpen){readingOpen=false;app.classList.remove('reading')}
  update({push:true});list.scrollTop=0;if(!mqNarrow.matches&&VIEW.rows.length===1)select(VIEW.rows[0].s)}
function fromURL(){readHash();qEl.value=S.q;readingOpen=!!(mqNarrow.matches&&(S.a||S.p)&&(!history.state||history.state.cbc!=='list'));lastReader='';update({hash:false})}
window.addEventListener('popstate',fromURL,sig);
mqNarrow.addEventListener('change',function(){readingOpen=!!(mqNarrow.matches&&(S.a||S.p));update({hash:false})},sig);

/* ——— Facet sheet ——— */
var scrim=$('scrim'),sheetReturn=null;
function syncSheetInert(){if(mqSheet.matches&&!facetsEl.classList.contains('open'))facetsEl.setAttribute('inert','');else facetsEl.removeAttribute('inert')}
function openSheet(){sheetReturn=document.activeElement;facetsEl.classList.remove('closing');facetsEl.removeAttribute('inert');facetsEl.classList.add('open');facetsEl.setAttribute('role','dialog');facetsEl.setAttribute('aria-modal','true');facetsEl.setAttribute('aria-labelledby','fh');scrim.classList.add('on');$('fopen').setAttribute('aria-expanded','true');setTimeout(function(){$('fdone').focus({preventScroll:true})},30)}
function closeSheet(){facetsEl.classList.add('closing');facetsEl.classList.remove('open');scrim.classList.remove('on');$('fopen').setAttribute('aria-expanded','false');facetsEl.removeAttribute('aria-modal');facetsEl.removeAttribute('role');syncSheetInert();if(sheetReturn&&sheetReturn.focus)sheetReturn.focus({preventScroll:true})}
$('fopen').addEventListener('click',openSheet);$('fdone').addEventListener('click',closeSheet);scrim.addEventListener('click',closeSheet);
facetsEl.addEventListener('keydown',function(e){if(e.key!=='Tab'||!facetsEl.classList.contains('open'))return;
  var f=facetsEl.querySelectorAll('button,input,summary,a[href]');f=Array.prototype.filter.call(f,function(x){return x.offsetParent!==null});if(!f.length)return;
  if(e.shiftKey&&document.activeElement===f[0]){e.preventDefault();f[f.length-1].focus()}else if(!e.shiftKey&&document.activeElement===f[f.length-1]){e.preventDefault();f[0].focus()}});
mqSheet.addEventListener('change',function(){if(!mqSheet.matches){facetsEl.classList.remove('open','closing');scrim.classList.remove('on')}syncSheetInert()},sig);
syncSheetInert();

/* ——— Swipe back on the phone reader: follows the finger, releases past a third or on a flick ——— */
(function(){
  var x0=0,y0=0,t0=0,dx=0,active=false,decided=false;
  reader.addEventListener('pointerdown',function(e){if(!mqNarrow.matches||!readingOpen||e.pointerType==='mouse')return;x0=e.clientX;y0=e.clientY;t0=performance.now();dx=0;active=true;decided=false});
  reader.addEventListener('pointermove',function(e){if(!active)return;var ddx=e.clientX-x0,ddy=e.clientY-y0;
    if(!decided){if(Math.abs(ddx)<8&&Math.abs(ddy)<8)return;decided=true;if(Math.abs(ddy)>Math.abs(ddx)||ddx<0){active=false;return}reader.classList.add('dragging');try{reader.setPointerCapture(e.pointerId)}catch(_){}}
    dx=Math.max(0,ddx);reader.style.translate=dx+'px 0'});
  function end(){if(!active)return;active=false;if(!decided)return;reader.classList.remove('dragging');var v=dx/Math.max(1,performance.now()-t0);
    reader.style.translate='';if(dx>reader.clientWidth/3||v>0.5)closeReader()}
  reader.addEventListener('pointerup',end);reader.addEventListener('pointercancel',end);
})();

/* ——— Boot ——— */
function placeholder(){qEl.placeholder=mqNarrow.matches?'Mark 15, SAB 264, Josiah':'Mark 15, 2 Kings 22:20, SAB 264, Josiah'}
placeholder();mqNarrow.addEventListener('change',placeholder,sig);
readHash();qEl.value=S.q;
if(mqNarrow.matches&&(S.a||S.p))readingOpen=true;
update({hash:false});
if(!('ontouchstart' in window)&&!S.a&&matchMedia('(pointer:fine)').matches)qEl.focus({preventScroll:true});
(window.requestIdleCallback||function(f){setTimeout(f,400)})(ensureText);
window.__cbcIndex={S:S,VIEW:function(){return VIEW},select:select,tryQuery:tryQuery};
return{fromURL:fromURL,destroy:function(){ac.abort();window.__cbcIndex=null}};
}
