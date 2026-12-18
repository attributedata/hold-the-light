/* ---------- Counting ----------
   track(name, details) tells Google Analytics that something happened. Never pass a name, a boat name, contact details
   or anything a player typed. Off in previews, in automated tests, for browsers that ask not to be tracked,
   and for anyone who turns it off in "How the game was made". */
const GA='';
const FROM={wa:['whatsapp','message'],em:['email','email'],mc:['mailchimp','email'],sh:['player','share']};
const counter={frame:null,ready:false,queue:[],
  allowed(){return !!GA&&/^https?:$/.test(location.protocol)&&!navigator.webdriver&&!navigator.globalPrivacyControl&&navigator.doNotTrack!=='1'&&store.get('count')!=='off'},
  send(m){this.frame.contentWindow.postMessage(['htl',...m],location.origin)},
  start(){
    if(!this.allowed())return;
    const q=new URLSearchParams(location.search),u=new URLSearchParams(),f=FROM[q.get('s')];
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
function track(name,details={}){if(!counter.frame)return;const m=[name,details];counter.ready?counter.send(m):counter.queue.push(m)}
let attempt=0;
/* The same scrambled browser ID the board keeps beside a boat's name, cut to 8 characters. Google sees the code, only we can look up the name. */
const code=async()=>{try{return[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token)))].slice(0,4).map(b=>b.toString(16).padStart(2,'0')).join('')}catch{return'unknown'}};
