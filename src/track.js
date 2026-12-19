/* ---------- Counting ----------
   track(name, details) tells Google Analytics that something happened. Never pass a name, a boat name, contact details
   or anything a player typed. Off in previews, in automated tests, for browsers that ask not to be tracked,
   and for anyone who turns it off in "How the game was made". */
const GA='';
const FROM={wa:['whatsapp','message'],em:['email','email'],mc:['mailchimp','email'],sh:['player','share'],im:['card','image'],li:['linkedin','share'],ar:['linkedin','article']};
const counter={sync(){},frame:null,ready:false,queue:[],
  allowed(){return !!GA&&/^https?:$/.test(location.protocol)&&!navigator.webdriver&&!navigator.globalPrivacyControl&&navigator.doNotTrack!=='1'&&store.get('count')!=='off'},
  /* view: true sends a page view. Otherwise later events are just filed under the part the player is in. */
  page(p,view){track('virtual_page',{view,page:location.origin+location.pathname.replace(/[^/]*$/,'')+p,title:'Hold the light: '+PAGES[p]})},
  /* From here on, this browser's events carry the player code. Null takes it off again. */
  player(c){track('player',{code:c})},
  send(m){this.frame.contentWindow.postMessage(['htl',...m],location.origin)},
  start(){
    if(!this.allowed())return;
    const q=new URLSearchParams(location.search),u=new URLSearchParams(),f=FROM[q.get('s')||q.get('utm_source')];
    if(f){u.set('utm_source',f[0]);u.set('utm_medium',f[1]);u.set('utm_campaign','holiday_2026')}
    else for(const k of['utm_source','utm_medium','utm_campaign'])if(/^[\w-]{1,40}$/.test(q.get(k)||''))u.set(k,q.get(k));
    /* The address goes without its #to=Name part, and the referring page without its query. */
    const page=location.origin+location.pathname+(u.size||u.toString()?'?'+u:'');let from='';try{const r=new URL(document.referrer);from=r.origin+r.pathname}catch{}
    addEventListener('message',e=>{if(!this.frame||e.source!==this.frame.contentWindow||e.origin!==location.origin||!Array.isArray(e.data)||e.data[1]!=='ready')return;
      this.send(['start',{page,from,path:location.pathname.replace(/[^/]*$/,'')}]);this.ready=true;this.queue.splice(0).forEach(m=>this.send(m))});
    const el=document.createElement('iframe');el.className='sr';el.title='Visit counter';el.tabIndex=-1;el.setAttribute('aria-hidden','true');el.referrerPolicy='no-referrer';el.src='count.html'+(u.toString()?'?'+u:'');this.frame=el;document.body.append(el);
  },
  stop(){store.set('count','off');if(this.frame){this.frame.remove();this.frame=null;this.ready=false}
    const path=location.pathname.replace(/[^/]*$/,'');for(const c of document.cookie.split(';')){const n=c.split('=')[0].trim();if(/^_ga/.test(n))for(const d of['',`;domain=${location.hostname}`])document.cookie=`${n}=;max-age=0;path=${path}${d}`}}
};
function track(name,details={}){if(!counter.frame)return;if(!['virtual_page','player'].includes(name)&&name!=='section_time')counter.sync();const m=[name,details];counter.ready?counter.send(m):counter.queue.push(m)}
/* ---------- What people read ----------
   The page is one long scroll, so each part counts as a page of its own the first time someone stays on it for a second.
   section_time adds up the seconds each part was in the middle of the screen. The clock stops when the tab is hidden
   or nobody has touched, scrolled or typed for 30 seconds. */
const PAGES={start:'Start screen',crossing:'The crossing',result:'Result',leaderboard:'Leaderboard','where-the-metres-went':'Where the metres went',dashboards:'Dashboards',
  customers:'A message worth opening','one-thing-for-2027':'One thing for 2027',otters:'Something else was out there',feedback:'What did you think?','thank-you':'Thank you','how-it-was-made':'How the game was made',contact:'Contact us'};
const PARTS={board:'leaderboard',log:'where-the-metres-went',work:'dashboards',biz:'customers',one:'one-thing-for-2027',after2:'otters',voice:'feedback',thanks:'thank-you',making:'how-it-was-made',contact:'contact'};
function part(){
  if(mode==='intro')return'start';if(mode==='play')return'crossing';
  const y=innerHeight/2;if(res&&$('stage').getBoundingClientRect().bottom>=y)return'result';
  for(const id in PARTS){const r=$(id).getBoundingClientRect();if(r.top<y&&r.bottom>=y)return PARTS[id]}
  return $('stage').getBoundingClientRect().bottom>=y?'leaderboard':null;
}
function reading(){
  if(!counter.frame)return;
  const TICK=500,seen=new Set(['start']);let now=null,stay=0,secs=0,moved=performance.now(),last=moved;
  const send=()=>{const s=Math.round(secs);if(now&&s>=1)track('section_time',{section:now,seconds:s});secs=0};
  counter.sync=()=>{const p=part();if(p!==now){send();now=p;stay=0;if(p)counter.page(p,false)}};
  for(const n of['scroll','pointerdown','pointermove','keydown','touchmove'])addEventListener(n,()=>{moved=performance.now()},{passive:true,capture:true});
  setInterval(()=>{
    const at=performance.now(),dt=Math.min(1,(at-last)/1000);last=at;if(!counter.frame||document.hidden||at-moved>30000)return;
    counter.sync();const p=now;
    if(!p)return;stay+=dt;secs+=dt;
    if(stay>=1&&!seen.has(p)){seen.add(p);counter.page(p,true)}
    if(secs>=15)send();
  },TICK);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)send()});addEventListener('pagehide',send);
}
let attempt=0;
/* The same scrambled browser ID the board keeps beside a boat's name, cut to 8 characters. Google sees the code, only we can look up the name. */
const code=async()=>{try{return[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token)))].slice(0,4).map(b=>b.toString(16).padStart(2,'0')).join('')}catch{return'unknown'}};
