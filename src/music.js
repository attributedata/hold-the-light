/* ---------- Music ----------
   Written for this game and played from code, so there is no recording to load or license.
   Sixteen bars last exactly one crossing. The beat leaves for the quiet stretch (bars 9 to 11), and the chord that
   resolves the tune is saved for the finish. Out of the light, the whole mix goes under water. */
const BAR=END/16, BEAT=BAR/4;
const CH={D:[38,57,61,64,66],B:[35,57,61,62,66],G:[43,59,62,66,69],E:[40,55,59,62,66],A:[45,57,59,62,64]};
const SONG='DGDBGABGEEADBGEA';
const TUNE={3:[0,78,1.5,76,2.5,74],4:[0,73,1.5,74,3,69],5:[0,74,1.5,76,2.5,78],6:[0,76,2,71],7:[0,78,1.5,81,2.5,78],8:[0,74,1.5,76],
  9:[0,71,2,78],10:[1,74],11:[0,76,2,71],12:[0,78,1.5,76,2.5,74],13:[0,73,1.5,74,3,78],14:[0,81,1.5,78,2.5,76],15:[0,78,2,74],16:[0,69,1,71,2,74,3,76]};
function score(){
  const n=[],add=(t,k,m,v,d)=>n.push({t,k,m,v,d});
  [...SONG].forEach((c,i)=>{
    const bar=i+1,t=i*BAR,[low,...ch]=CH[c],quiet=bar>8&&bar<12,late=bar>11,beat=bar>2&&!quiet;
    for(const m of ch)add(t,'pad',m,quiet?.8:1,BAR);
    if(bar>1&&!quiet)add(t,'bass',low,1,BEAT*1.6);
    if(beat)add(t+BEAT*2.5,'bass',low,.7,BEAT*1.2);
    if(bar===9)add(t,'bass',low,.6,BAR*1.8);
    const arp=quiet?[0,-1,-1,2,-1,-1,1,-1]:bar<3?[0,-1,2,-1,1,-1,3,-1]:[0,2,1,3,-1,2,3,1];
    arp.forEach((a,j)=>{if(a>=0)add(t+j*BEAT/2+(j%2?.018:0),'pluck',ch[a]+12,(j%4?.42:.6)*(quiet?.8:1),1)});
    const line=TUNE[bar]||[];
    for(let j=0;j<line.length;j+=2){add(t+line[j]*BEAT,'bell',line[j+1],quiet?.75:1,1);if(late)add(t+line[j]*BEAT,'bell',line[j+1]-12,.45,1)}
    if(beat){add(t,'kick',0,1,0);add(t+BEAT*2.5,'kick',0,.6,0);for(const j of[1,3])add(t+j*BEAT,'snap',0,late?.8:.55,0);
      for(let j=0;j<8;j++)add(t+j*BEAT/2+(j%2?.018:0),'shake',0,(j%2?.9:.45)*(late?1:.7),0)}
  });
  return n.sort((a,b)=>a.t-b.t);
}
function band(A,out){
  const hz=m=>440*2**((m-69)/12), N=A.createBuffer(1,A.sampleRate*2,A.sampleRate), nd=N.getChannelData(0);for(let i=0;i<nd.length;i++)nd[i]=Math.random()*2-1;
  const G=(v,to)=>{const g=A.createGain();g.gain.value=v;g.connect(to);return g}, F=(type,f,q,to)=>{const b=A.createBiquadFilter();b.type=type;b.frequency.value=f;b.Q.value=q;b.connect(to);return b};
  const master=G(1,out),squeeze=A.createDynamicsCompressor();squeeze.threshold.value=-16;squeeze.ratio.value=3;squeeze.attack.value=.01;squeeze.release.value=.25;squeeze.connect(G(.95,master));
  const water=F('lowpass',12000,.4,squeeze),dry=G(1,water);
  const ir=A.createBuffer(2,A.sampleRate*2.4,A.sampleRate);for(let c=0;c<2;c++){const d=ir.getChannelData(c);let y=0;for(let i=0;i<d.length;i++){y+=.45*(Math.random()*2-1-y);d[i]=y*(1-i/d.length)**3}}
  const room=A.createConvolver();room.buffer=ir;room.connect(G(.5,water));
  const bus=(v,wet,tone)=>{const g=G(v,dry);g.connect(G(wet,room));return tone?F(...tone,g):g};
  const B={pad:bus(.06,.6,['lowpass',1500,.3]),bass:bus(.1,.02),pluck:bus(.125,.5),bell:bus(.17,.7),kick:bus(.17,.02),snap:bus(.16,.4,['bandpass',1900,1.1]),shake:bus(.07,.12,['highpass',6000,.5]),ping:bus(.1,.4)};
  const osc=(type,f,at,end,to,cents=0)=>{const o=A.createOscillator();o.type=type;o.frequency.value=f;o.detune.value=cents;o.connect(to);o.start(at);o.stop(end);return o};
  const hit=(to,at,v,dec)=>{const g=G(0,to);g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(v,at+.005);g.gain.setTargetAtTime(0,at+.005,dec);return g};
  const hiss=(at,len,to)=>{const s=A.createBufferSource();s.buffer=N;s.connect(to);s.start(at,Math.random()*1.5,len)};
  const K={
    pad(at,m,v,d){const g=G(0,B.pad);g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(v,at+.7);g.gain.setValueAtTime(v,at+Math.max(.7,d-.1));g.gain.setTargetAtTime(0,at+d,.45);
      osc('sawtooth',hz(m),at,at+d+1.8,G(.5,g),-6);osc('triangle',hz(m),at,at+d+1.8,g,5)},
    bass(at,m,v,d){const g=G(0,B.bass);g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(v,at+.03);g.gain.setTargetAtTime(0,at+d,.12);
      osc('sine',hz(m),at,at+d+.8,g);osc('triangle',hz(m+12),at,at+d+.8,G(.45,g))},
    pluck(at,m,v){const g=hit(B.pluck,at,v,.28);osc('triangle',hz(m),at,at+1.4,g);osc('sine',hz(m)*3,at,at+.4,hit(g,at,.4,.06))},
    bell(at,m,v){const g=hit(B.bell,at,v,.5);osc('sine',hz(m),at,at+2.5,g);osc('sine',hz(m)*2,at,at+1.4,hit(g,at,.35,.25));osc('sine',hz(m)*4,at,at+.5,hit(g,at,.2,.07))},
    kick(at,m,v){const g=hit(B.kick,at,v,.09),o=osc('sine',110,at,at+.6,g);o.frequency.setValueAtTime(110,at);o.frequency.exponentialRampToValueAtTime(48,at+.09)},
    snap(at,m,v){hiss(at,.3,hit(B.snap,at,v,.045))},
    shake(at,m,v){hiss(at,.15,hit(B.shake,at,v,.028))},
    ping(at,m,v){for(const [i,x] of[[0,86],[.11,93]]){const g=hit(B.ping,at+i,v*(i?.8:1),.12);osc('sine',hz(x),at+i,at+i+1,g)}}
  };
  return{play:(k,at,m,v,d)=>K[k](at,m,v,d),water,master,
    last(at){[38,50].forEach(m=>K.bass(at,m,.8,2.4));[57,61,64,66].forEach(m=>K.pad(at,m,1,3.2));[62,66,69,73,76,81,85].forEach((m,i)=>K.bell(at+i*.085,m,.55))}};
}
const label=()=>{for(const i of['snd','snd0'])$(i).setAttribute('aria-pressed',music.on)};
const under=l=>340*Math.pow(12000/340,clamp(l,0,1));
const music={on:store.get('music')!=='off',A:null,b:null,S:score(),i:0,zero:0,depth:1,
  /* iPhones in silent mode mute web music unless the page says it is playback. Handed back after the tune, so other apps can carry on. */
  session(v){try{if(navigator.audioSession)navigator.audioSession.type=v}catch{}},
  wake(){this.session('playback');clearTimeout(this.rest);try{if(!this.A){const C=window.AudioContext||window.webkitAudioContext;if(!C)return;this.A=new C();this.b=band(this.A,this.A.destination)}
    if(this.A.state!=='running'&&!document.hidden)this.A.resume().catch(()=>{})}catch{this.A=null}},
  live(){return this.on&&this.A&&this.A.state==='running'},
  fade(v,k){const g=this.b.master.gain,now=this.A.currentTime;g.cancelScheduledValues(now);g.setTargetAtTime(v,now,k)},
  /* Starts, or joins the tune where the crossing is. */
  start(){if(!this.on)return;this.wake();if(!this.A)return;this.fade(1,.05);this.zero=this.A.currentTime-t;this.i=this.S.findIndex(n=>n.t>=t);if(this.i<0)this.i=this.S.length;this.depth=-1},
  step(){if(!this.live())return;const now=this.A.currentTime;
    if(Math.abs(now-t-this.zero)>.08)this.zero=now-t;
    while(this.i<this.S.length&&this.S[this.i].t<t+.25){const n=this.S[this.i++];if(n.t<t-.3&&n.k!=='pad')continue;
      this.b.play(n.k,Math.max(now,this.zero+n.t),n.m,n.v*(calm>.5&&n.k==='bell'?1.25:1),n.d)}
    if(Math.abs(lit-this.depth)>.04){this.depth=lit;this.b.water.frequency.setTargetAtTime(under(lit),now,.09)}},
  ping(){if(this.live())this.b.play('ping',this.A.currentTime+.01,0,1)},
  finish(){if(!this.live())return;const now=this.A.currentTime;this.b.water.frequency.setTargetAtTime(12000,now,.1);this.b.last(now+.03);this.rest=setTimeout(()=>{if(mode!=='play')this.session('auto')},9000)},
  set(v){this.on=v;store.set('music',v?'on':'off');label();if(!v){if(this.A)this.fade(0,.08);this.session('auto')}else if(mode==='play')this.start();else{this.wake();if(this.A)this.fade(1,.05)}}
};
$('snd0').innerHTML=$('snd').innerHTML;label();
for(const i of['snd','snd0'])$(i).addEventListener('click',()=>{music.set(!music.on);if(mode==='play')$(i).blur()});
document.addEventListener('visibilitychange',()=>{if(music.A)document.hidden?music.A.suspend():music.A.resume().catch(()=>{})});
