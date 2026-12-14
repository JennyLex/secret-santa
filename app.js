{
const C=window.SANTA_CONFIG||{},DOMAIN=C.domain||'appstero.com';
const qs=new URLSearchParams(location.search);
const DEMO=qs.has('demo')||!C.supabaseUrl;
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const DEFAULT_RULES=[
 'Играют сотрудники Appstero, которые живут в Варшаве или приезжают в Варшаву.',
 'Подарки приносим на общую встречу и тайком кладём под ёлку. На подарке пишем только имя получателя — кто даритель, остаётся секретом.',
 'Уезжаешь на праздники? Участвуй всё равно: незаметно передай подарок организатору заранее, а свой заберёшь, когда вернёшься.',
 'Записаться можно до дедлайна включительно. После него список закрывается, и организатор проводит жеребьёвку.',
 'Каждый дарит одному человеку и получает подарок от одного. Самому себе выпасть нельзя.',
 'Кому ты даришь — секрет. Даже после праздника признаваться не обязательно.',
 'Укладываемся в бюджет: важнее внимание, чем цена.',
 'Подписываем подарок именем получателя, а не своим.'
];
const AV=['#ffd36e','#ffb3c1','#bfe3f6','#c8ecd9','#e3d3fb','#ffd2b0'];
const SKEY='santa-session',AKEY='santa-admin';

let config={deadline:'2026-12-17',drawDate:'2026-12-18',open:true,drawn:false},people=[],pairsCount=0;
let asked=[],inbox=[];
let session=null,mine=null,target=null,loaded=false,view='join',editing=false,revealed=false;
let admPass=null,admPeople=[],cfgFilled=false;
try{session=JSON.parse(localStorage.getItem(SKEY)||'null')}catch(e){}
try{admPass=sessionStorage.getItem(AKEY)}catch(e){}
const showAdmin=()=>location.hash==='#admin'||!!admPass;

/* ---------- helpers ---------- */
const toast=t=>{const e=$('#toast');e.textContent=t;e.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>e.classList.remove('on'),3600)};
const reduce=matchMedia('(prefers-reduced-motion:reduce)').matches;
const confetti=()=>{if(reduce)return;for(let i=0;i<80;i++){const c=document.createElement('i');c.className='conf';c.style.left=Math.random()*100+'vw';c.style.top='-20px';c.style.background=['#e23b4a','#ffc94a','#2f8f6b','#7cc4ea','#fff'][i%5];c.style.setProperty('--dx',(Math.random()*200-100)+'px');c.style.animationDelay=Math.random()*.5+'s';document.body.appendChild(c);setTimeout(()=>c.remove(),3400)}};
const ask=(t,x,ok='Да')=>new Promise(res=>{$('#mTitle').textContent=t;$('#mText').textContent=x;$('#mOk').textContent=ok;$('#modal').hidden=false;const done=v=>{$('#modal').hidden=true;res(v)};$('#mOk').onclick=()=>done(true);$('#mNo').onclick=()=>done(false)});
const plural=(n,a,b,c)=>{const x=n%10,y=n%100;return x==1&&y!=11?a:x>=2&&x<=4&&(y<12||y>14)?b:c};
const dParse=s=>{const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const dFmt=s=>s?dParse(s).toLocaleDateString('ru-RU',{weekday:'short',day:'numeric',month:'long'}):'';
const today=()=>{const n=new Date();return new Date(n.getFullYear(),n.getMonth(),n.getDate())};
const daysTo=s=>Math.round((dParse(s)-today())/864e5);
const saveSession=s=>{session=s;try{s?localStorage.setItem(SKEY,JSON.stringify(s)):localStorage.removeItem(SKEY)}catch(e){}};

/* ---------- snow ---------- */
{const cv=$('#snow'),cx=cv.getContext('2d');let W,H,f=[];const size=()=>{W=cv.width=cv.offsetWidth;H=cv.height=cv.offsetHeight;f=Array.from({length:Math.min(90,W/12|0)},()=>({x:Math.random()*W,y:Math.random()*H,r:Math.random()*2.4+1,s:Math.random()*.6+.3,d:Math.random()*6}))};
 size();addEventListener('resize',size);const tick=()=>{cx.clearRect(0,0,W,H);cx.fillStyle='#fff';for(const p of f){p.y+=p.s;p.d+=.01;p.x+=Math.sin(p.d)*.4;if(p.y>H){p.y=-4;p.x=Math.random()*W}cx.beginPath();cx.arc(p.x,p.y,p.r,0,7);cx.fill()}requestAnimationFrame(tick)};if(!reduce)tick()}

/* ---------- music: on by default, starts at the first tap (browsers forbid autoplay) ---------- */
let muted=false;try{muted=localStorage.getItem('santa-muted')==='1'}catch(e){}
let ac=null,master=null,loopT=null,playing=false;
const ctx=()=>{if(!ac){ac=new (window.AudioContext||window.webkitAudioContext)();master=ac.createGain();master.gain.value=muted?0:1;master.connect(ac.destination)}return ac};
const tone=(f,t,d,type='sine',v=.07)=>{const a=ctx(),o=a.createOscillator(),g=a.createGain();o.type=type;o.frequency.value=f;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+.02);g.gain.exponentialRampToValueAtTime(.0005,t+d);o.connect(g).connect(master);o.start(t);o.stop(t+d+.05)};
const bell=t=>{const a=ctx(),n=a.sampleRate*.07|0,b=a.createBuffer(1,n,a.sampleRate),d=b.getChannelData(0);for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*(1-i/n);const s=a.createBufferSource(),h=a.createBiquadFilter(),g=a.createGain();h.type='highpass';h.frequency.value=7000;g.gain.value=.03;s.buffer=b;s.connect(h).connect(g).connect(master);s.start(t)};
const NOTE={C:523.25,D:587.33,E:659.25,F:698.46,G:783.99};
const SONG='E1 E1 E2 E1 E1 E2 E1 G1 C1.5 D.5 E4 F1 F1 F1.5 F.5 F1 E1 E1 E.5 E.5 E1 D1 D1 E1 D2 G2 E1 E1 E2 E1 E1 E2 E1 G1 C1.5 D.5 E4 F1 F1 F1.5 F.5 F1 E1 E1 E.5 E.5 G1 G1 F1 D1 C4'.split(' ').map(s=>[s[0],+s.slice(1)]);
const song=()=>{const a=ctx(),q=.26,t0=a.currentTime+.1;let t=t0;for(const [n,d] of SONG){tone(NOTE[n],t,d*q*1.1,'sine',.06);tone(NOTE[n]*2,t,d*q*.5,'triangle',.012);t+=d*q}
 const tot=SONG.reduce((s,x)=>s+x[1],0);for(let i=0;i<tot;i++){const tt=t0+i*q;tone(i%2?196:130.81,tt,q*.8,'triangle',.035);bell(tt);bell(tt+q/2)}
 loopT=setTimeout(()=>{if(playing)song()},(tot*q+2)*1000)};
const startMusic=()=>{if(playing)return;try{ctx().resume();playing=true;song()}catch(e){}};
const jingle=()=>{try{const a=ctx();a.resume();const t=a.currentTime;[784,988,1175,1568].forEach((f,i)=>tone(f,t+i*.09,.6,'sine',.08));[0,.3,.6].forEach((d,i)=>tone(220-i*20,t+.8+d,.25,'triangle',.06))}catch(e){}};
const ICON_ON='<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16 8.5a5 5 0 010 7M18.5 6a8.5 8.5 0 010 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const ICON_OFF='<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16.5 9.5l5 5M21.5 9.5l-5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const paintSound=()=>{const b=$('#soundBtn');b.innerHTML=muted?ICON_OFF:ICON_ON;b.setAttribute('aria-label',muted?'Включить музыку':'Выключить музыку');b.title=b.getAttribute('aria-label')};
paintSound();
$('#soundBtn').onclick=e=>{e.stopPropagation();muted=!muted;try{localStorage.setItem('santa-muted',muted?'1':'0')}catch(x){}if(master)master.gain.value=muted?0:1;if(!muted)startMusic();paintSound()};
const firstTap=()=>{if(!muted)startMusic();removeEventListener('pointerdown',firstTap);removeEventListener('keydown',firstTap)};
addEventListener('pointerdown',firstTap);addEventListener('keydown',firstTap);

/* ---------- backend ---------- */
let api;
if(DEMO){
 const mode=qs.get('demo')||'form';
 let P=[{id:'a',name:'Аня Новак',away:false,email:'anya@'+DOMAIN},{id:'b',name:'Максим',away:true,email:'max@'+DOMAIN},{id:'c',name:'Катя',away:false,email:'katya@'+DOMAIN},{id:'d',name:'Дима',away:false,email:'dima@'+DOMAIN},{id:'e',name:'Оля',away:false,email:'olya@'+DOMAIN}];
 let C2={deadline:'2026-12-17',drawDate:'2026-12-18',eventDate:null,eventTime:'',budget:'',place:'',rules:'',drawn:mode==='drawn',open:mode!=='drawn'};
 let ME=null;const DQ=[{id:1,q:'Какой твой любимый цвет?',a:'Тёмно-зелёный'}];
 if(mode==='in'||mode==='drawn'){ME={id:'me',email:'jenny@'+DOMAIN,name:'Женя',away:false,wish:'Настолки, чай, всё с котиками',avoid:'Орехи',contact:'@jenny'};P.push({id:'me',name:'Женя',away:false,email:ME.email});session={id:'me',token:'t'}}
 if(mode==='admin'){admPass='demo'}
 api={
  state:async()=>({config:C2,people:P.map(({id,name,away})=>({id,name,away})),pairs:C2.drawn?P.length:0}),
  register:async d=>{ME={id:'me',...d};P.push({id:'me',name:d.name,away:d.away,email:d.email});return{id:'me',token:'t'}},
  login:async()=>({error:'В демо-режиме вход не работает'}),
  me:async()=>({me:ME,target:C2.drawn&&ME?{name:'Катя',away:false,wish:'Книги по дизайну, вкусный кофе',avoid:'Сладкое'}:null,asked:C2.drawn?DQ:[],inbox:C2.drawn?[{id:9,q:'Какой у тебя размер перчаток?',a:null}]:[]}),
  ask:async q=>{DQ.push({id:DQ.length+1,q,a:null})},answer:async(id,a)=>{},
  update:async d=>{Object.assign(ME,d);Object.assign(P.find(p=>p.id==='me'),{name:d.name,away:d.away})},
  withdraw:async()=>{P=P.filter(p=>p.id!=='me');ME=null},
  adminLogin:async()=>P,adminConfig:async c=>{Object.assign(C2,c)},adminRemove:async id=>{P=P.filter(p=>p.id!==id)},adminUnlock:async()=>{},
  adminDraw:async()=>{C2.drawn=true;C2.open=false;return P.length},adminReset:async()=>{C2.drawn=false;C2.open=true}
 };
}else{
 const sb=window.supabase.createClient(C.supabaseUrl,C.supabaseKey);
 const rpc=async(fn,args)=>{const {data,error}=await sb.rpc(fn,args||{});if(error){const m=error.message||'';if(error.code==='PGRST202'||error.code==='42883'||error.code==='PGRST205')throw new Error('База ещё не настроена — организатор должен выполнить santa.sql');if(/fetch|network/i.test(m))throw new Error('Нет связи с сервером, проверь интернет');throw new Error(m)}return data};
 const au=()=>({p_id:session.id,p_token:session.token});
 api={
  state:()=>rpc('santa_state'),
  register:d=>rpc('santa_register',{p_email:d.email,p_name:d.name,p_away:d.away,p_wish:d.wish,p_avoid:d.avoid,p_contact:d.contact,p_pin:d.pin}),
  login:(e,p)=>rpc('santa_login',{p_email:e,p_pin:p}),
  me:()=>rpc('santa_me',au()),
  ask:q=>rpc('santa_ask',{...au(),p_text:q}),
  answer:(id,a)=>rpc('santa_answer',{...au(),p_msg:id,p_text:a}),
  update:d=>rpc('santa_update',{...au(),p_name:d.name,p_away:d.away,p_wish:d.wish,p_avoid:d.avoid,p_contact:d.contact}),
  withdraw:()=>rpc('santa_withdraw',au()),
  adminLogin:p=>rpc('santa_admin_login',{p_pass:p}),
  adminConfig:c=>rpc('santa_admin_config',{p_pass:admPass,p_deadline:c.deadline,p_draw:c.drawDate||null,p_event:c.eventDate||null,p_time:c.eventTime,p_budget:c.budget,p_place:c.place,p_rules:c.rules}),
  adminRemove:id=>rpc('santa_admin_remove',{p_pass:admPass,p_id:id}),
  adminUnlock:id=>rpc('santa_admin_unlock',{p_pass:admPass,p_id:id}),
  adminDraw:()=>rpc('santa_admin_draw',{p_pass:admPass}),
  adminReset:()=>rpc('santa_admin_reset',{p_pass:admPass})
 };
}

async function refresh(){
 try{const s=await api.state();config={...config,...s.config};people=s.people||[];pairsCount=s.pairs||0}catch(e){toast(e.message)}
 if(session){try{const r=await api.me();mine=r.me;target=r.target;asked=r.asked||[];inbox=r.inbox||[]}catch(e){if(/Сессия/.test(e.message)){saveSession(null);mine=null;target=null}else toast(e.message)}}
 if(admPass){try{admPeople=await api.adminLogin(admPass)}catch(e){admPass=null;try{sessionStorage.removeItem(AKEY)}catch(x){}}}
 loaded=true;render();
}

/* ---------- render ---------- */
function render(){
 const c=config,open=!!c.open;
 $('#meBox').innerHTML=mine?'<span class="me"><span class="ini">'+esc(mine.name.trim().charAt(0).toUpperCase())+'</span><span class="em">'+esc(mine.name)+'</span><button type="button" data-act="logout">Выйти</button></span>':'';
 let cta;
 if(inbox.some(m=>!m.a))cta='<a class="btn" href="#inbox">Тебе вопрос от Санты!</a>';
 else if(target)cta='<a class="btn" href="#mine">Узнать, кому дарю</a>';
 else if(mine)cta='<span class="ok" style="padding:10px 14px"><span class="tick"><svg><use href="#ico-check"/></svg></span>Ты в игре!</span>';
 else if(open)cta='<a class="btn" href="#mine" data-act="tojoin">Записаться</a><span class="ctaNote">До '+esc(dFmt(c.deadline))+' включительно</span>';
 else if(c.drawn)cta='<a class="btn" href="#mine" data-act="tologin">Узнать, кому дарю</a>';
 else cta='<span class="ctaNote" style="font-size:16px;font-weight:700">Запись закрыта, скоро жеребьёвка</span>';
 $('#heroCta').innerHTML=cta;
 renderSteps(c,open);renderMine(c,open);renderPeople();renderRules(c);renderOrg(c);
}
function renderSteps(c,open){
 const dl=daysTo(c.deadline);
 const s1=c.drawn||!open?'done':'now',s2=c.drawn?'done':open?'':'now',s3=c.drawn?'now':'';
 const left=open?(dl>0?'Осталось '+dl+' '+plural(dl,'день','дня','дней'):'Сегодня последний день!'):'Запись закрыта';
 const st=(cls,peng,label,title,when,hint)=>'<div class="step '+cls+'"><svg viewBox="0 -10 120 160" aria-hidden="true">'+peng+'</svg><div><small>'+label+'</small><b>'+title+'</b><span class="when">'+esc(when)+'</span><div class="hint">'+esc(hint)+'</div></div></div>';
 $('#steps').innerHTML=
  st(s1,'<use href="#peng"/><use href="#hat"/>',s1=='done'?'Шаг 1 · готово':'Шаг 1 · сейчас','Записаться','до '+dFmt(c.deadline)+' включительно',left)+
  st(s2,'<use href="#peng"/><use href="#elfhat"/>',s2=='done'?'Шаг 2 · готово':s2?'Шаг 2 · сейчас':'Шаг 2','Жеребьёвка',c.drawDate?dFmt(c.drawDate):'скоро',c.drawn?'Пары готовы — открой свой подарок':'Рандомайзер распределит пары')+
  st(s3,'<use href="#peng"/><use href="#gift" x="66" y="80" width="54" height="54"/>',s3?'Шаг 3 · скоро':'Шаг 3','Обмен подарками',c.eventDate?dFmt(c.eventDate)+(c.eventTime?' · '+c.eventTime:''):'дату объявим',[c.place,c.budget?'бюджет '+c.budget:''].filter(Boolean).join(' · ')||'Место и бюджет — скоро');
}
const formFields=(m)=>{const v=m||{};return ''+
 '<label>Как тебя зовут<input id="jName" required maxlength="40" value="'+esc(v.name||'')+'" placeholder="Имя и фамилия" autocomplete="name"></label>'+
 '<label>Что хочется получить<small>Хобби, любимые вещи, размеры — чем подробнее, тем проще Санте</small><textarea id="jWish" maxlength="600" placeholder="Люблю настолки и хороший чай. Размер носков — 38.">'+esc(v.wish||'')+'</textarea></label>'+
 '<label>Что точно не дарить<small>Аллергии, «уже есть», табу</small><input id="jAvoid" maxlength="300" value="'+esc(v.avoid||'')+'" placeholder="Шоколад с орехами"></label>'+
 '<fieldset><legend>Будешь на обмене подарками?</legend>'+
  '<label class="opt"><input type="radio" name="pr" id="jHere" required'+(m&&!m.away?' checked':'')+'><b>Да, буду на встрече</b><span>Принесу подарок и тайком положу под ёлку</span></label>'+
  '<label class="opt"><input type="radio" name="pr" id="jAway"'+(m&&m.away?' checked':'')+'><b>Уезжаю на праздники</b><span>Оставлю подарок организатору заранее, свой заберу, когда вернусь</span></label></fieldset>'};
const loginForm=(title,sub)=>'<h2>'+title+'</h2><p class="sub">'+sub+'</p><form id="loginForm"><label>Рабочая почта<input id="lEmail" type="email" required placeholder="имя@'+esc(DOMAIN)+'" autocomplete="email"></label><label>PIN<small>4 цифры, которые ты придумал(а) при записи</small><input id="lPin" inputmode="numeric" pattern="\\d{4}" maxlength="4" required autocomplete="off"></label><div class="row"><button type="submit">Войти</button>'+(config.open?'<button type="button" class="link" data-act="tojoin">Я ещё не записан(а)</button>':'')+'</div></form>';
const qa=m=>'<div class="qa"><p class="q">'+esc(m.q)+'</p>'+(m.a?'<p class="a">'+esc(m.a)+'</p>':'');
function askBlock(){return '<div class="qbox"><h3>Спросить анонимно</h3><p class="sub" style="font-size:14px">'+esc(target.name)+' увидит вопрос «от Тайного Санты» и ответит здесь же. Кто спрашивает — не узнает.</p>'+asked.map(m=>qa(m)+(m.a?'':'<p class="wait">Ждём ответа…</p>')+'</div>').join('')+'<form class="askForm row" style="margin-top:12px"><input name="q" maxlength="300" required placeholder="Например: какой у тебя размер?" style="flex:1 1 220px"><button type="submit">Спросить</button></form></div>'}
function inboxBlock(){return '<div class="qbox" id="inbox"><h3>Вопросы от твоего Тайного Санты</h3><p class="sub" style="font-size:14px">Кто спрашивает — секрет. Ответь, чтобы подарок точно попал в цель!</p>'+inbox.map(m=>qa(m)+(m.a?'':'<form class="ansForm row" data-id="'+esc(m.id)+'"><input name="a" maxlength="300" required placeholder="Твой ответ" style="flex:1 1 200px"><button type="submit">Ответить</button></form>')+'</div>').join('')+'</div>'}
let mineKey='';
function renderMine(c,open){
 const key=JSON.stringify([loaded,mine,target,editing,view,open,c.drawn,c.drawDate,c.deadline,revealed,asked,inbox]);if(key===mineKey)return;mineKey=key;
 const el=$('#mine');let h='';
 if(!loaded)h='<p class="sub">Загружаем…</p>';
 else if(mine&&target){
  if(!revealed)h='<div class="center"><h2>Жеребьёвка прошла!</h2><p class="sub">Твой подопечный спрятан в коробке. Открой, когда рядом никого нет.</p><button type="button" class="giftBtn" data-act="reveal" aria-label="Открыть подарок"><svg viewBox="0 0 60 60"><use href="#gift"/></svg></button><button type="button" data-act="reveal" style="margin-top:6px">Открыть</button></div>';
  else{const notes=[];if(target.away)notes.push(target.name+' уезжает на праздники — незаметно передай подарок организатору, его заберут после возвращения.');if(mine.away)notes.push('Ты уезжаешь — не забудь заранее и незаметно передать подарок организатору.');
   h='<small style="font-weight:800;color:var(--mute)">Ты — Тайный Санта для</small><div class="target">'+esc(target.name)+'</div><div class="summary"><div><small>Хочет получить</small><p>'+esc(target.wish||'Пожеланий нет — прояви фантазию!')+'</p></div><div><small>Точно не дарить</small><p>'+esc(target.avoid||'Ограничений нет')+'</p></div>'+notes.map(n=>'<div class="warn">'+esc(n)+'</div>').join('')+'</div>'+askBlock()+'<div class="row"><button type="button" class="soft" data-act="hide">Спрятать</button><span class="sub" style="margin:0;font-size:14px">Тсс! Никому не рассказывай.</span></div>'}
 }else if(mine&&c.drawn)h='<h2>Жеребьёвка прошла</h2><p class="sub">Пара для тебя не найдена — напиши организатору.</p>';
 else if(mine&&!editing)h='<div class="ok"><span class="tick"><svg><use href="#ico-check"/></svg></span><span>Ты в игре! Жеребьёвка — '+esc(c.drawDate?dFmt(c.drawDate):'скоро')+'. Подопечный появится прямо здесь.</span></div><div class="summary"><div><small>Имя</small><p>'+esc(mine.name)+'</p></div><div><small>Хочу получить</small><p>'+esc(mine.wish||'—')+'</p></div><div><small>Точно не дарить</small><p>'+esc(mine.avoid||'—')+'</p></div><div><small>На обмене</small><p>'+(mine.away?'Уезжаю — оставлю подарок организатору заранее':'Буду на встрече')+'</p></div></div>'+(open?'<div class="row"><button type="button" class="soft" data-act="edit">Изменить</button><button type="button" class="link" data-act="leave">Выйти из игры</button></div>':'<p class="sub">Запись закрыта, анкету уже не изменить.</p>');
 else if(mine&&editing)h='<h2>Изменить анкету</h2><form id="editForm">'+formFields(mine)+'<div class="row"><button type="submit">Сохранить</button><button type="button" class="link" data-act="cancel">Отмена</button></div></form>';
 else if(view==='login'||!open)h=loginForm(c.drawn?'Узнать, кому даришь':'Уже в игре?',c.drawn?'Войди по рабочей почте и PIN, который придумал(а) при записи.':(open?'Войди по рабочей почте и PIN.':'Запись закрыта. Если ты записан(а) — войди, чтобы увидеть свою анкету.'));
 else h='<h2>Записаться в игру</h2><p class="sub">Пожелания увидит только твой Тайный Санта. Уже записан(а)? <button type="button" class="link" data-act="tologin" style="padding:0;min-height:0">Войти</button></p><form id="joinForm">'+
  '<label>Рабочая почта<small>Только @'+esc(DOMAIN)+'</small><input id="jEmail" type="email" required placeholder="имя@'+esc(DOMAIN)+'" autocomplete="email"></label>'+formFields(null)+
  '<label>Придумай PIN из 4 цифр<small>По нему откроешь подопечного с любого устройства. Запомни его!</small><input id="jPin" inputmode="numeric" pattern="\\d{4}" maxlength="4" required autocomplete="off" placeholder="например, 2512" style="max-width:220px"></label>'+
  '<label class="agree"><input type="checkbox" required>Я прочитал(а) правила и сохраню секрет</label><div class="row"><button type="submit" id="jSubmit">Записаться</button></div></form>';
 if(mine&&inbox.length)h+=inboxBlock();
 el.innerHTML=h;
 const f=$('#joinForm');if(f)f.onsubmit=onJoin;
 const g=$('#editForm');if(g)g.onsubmit=onEdit;
 const l=$('#loginForm');if(l)l.onsubmit=onLogin;
}
function renderPeople(){
 const n=people.length;$('#pCount').textContent=n;$('#pWord').textContent=plural(n,'участник','участника','участников')+' уже в игре';
 $('#ppl').innerHTML=n?people.map((p,i)=>'<span class="chip"><span class="av" style="background:'+AV[i%AV.length]+'">'+esc((p.name||'?').trim().charAt(0).toUpperCase())+'</span>'+esc(p.name)+(p.away?'<em>передаст заранее</em>':'')+(mine&&p.id===mine.id?'<em style="background:#eaf6f0;color:#1d6b4e">это ты</em>':'')+'</span>').join(''):'<div class="empty">Пока никого — стань первым!</div>';
}
function renderRules(c){const r=c.rules&&c.rules.trim()?c.rules.split('\n').map(s=>s.trim()).filter(Boolean):DEFAULT_RULES;$('#rulesList').innerHTML=r.map(x=>'<li><span>'+esc(x)+'</span></li>').join('')}
function renderOrg(c){
 $('#orgSec').hidden=!showAdmin();if(!showAdmin())return;
 $('#admLogin').hidden=!!admPass;$('#admPanel').hidden=!admPass;if(!admPass)return;
 const n=admPeople.length,away=admPeople.filter(p=>p.away).length;
 $('#drawBtn').hidden=!!c.drawn;$('#resetBtn').hidden=!c.drawn;$('#drawBtn').disabled=n<3;
 $('#drawInfo').textContent=c.drawn?'Готово! Пар: '+pairsCount+'. Каждый видит своего подопечного на сайте.':'Записались: '+n+(away?' (уезжают: '+away+')':'')+'. '+(n<3?'Нужно минимум 3 человека.':c.open?'Запись открыта до '+dFmt(c.deadline)+'. Жеребьёвка закроет список.':'Запись закрыта — можно тянуть жребий!');
 $('#admList').innerHTML=admPeople.map((p,i)=>'<span class="chip"><span class="av" style="background:'+AV[i%AV.length]+'">'+esc(p.name.trim().charAt(0).toUpperCase())+'</span>'+esc(p.name)+' <span style="color:var(--mute);font-weight:600;font-size:13px">'+esc(p.email)+'</span>'+(c.drawn?'':'<button type="button" class="x" data-del="'+esc(p.id)+'" data-name="'+esc(p.name)+'" aria-label="Удалить">×</button>')+'</span>').join('')||'<div class="empty">Пока никого</div>';
 if(!cfgFilled){$('#cDeadline').value=c.deadline||'';$('#cDraw').value=c.drawDate||'';$('#cEvent').value=c.eventDate||'';$('#cTime').value=c.eventTime||'';$('#cBudget').value=c.budget||'';$('#cPlace').value=c.place||'';$('#cRules').value=c.rules||DEFAULT_RULES.join('\n');cfgFilled=true}
}

/* ---------- actions ---------- */
const act=async(fn,ok)=>{try{const r=await fn();if(ok)toast(ok);await refresh();return r??true}catch(e){console.error(e);toast(e.message||'Что-то пошло не так');return false}};
const formData=()=>({name:$('#jName').value.trim(),away:$('#jAway').checked,wish:$('#jWish').value.trim(),avoid:$('#jAvoid').value.trim(),contact:''});
async function onJoin(e){e.preventDefault();const b=$('#jSubmit');b.disabled=true;
 const email=$('#jEmail').value.trim().toLowerCase();
 if(!email.endsWith('@'+DOMAIN)){toast('Нужна рабочая почта @'+DOMAIN);b.disabled=false;return}
 try{const s=await api.register({...formData(),email,pin:$('#jPin').value.trim()});saveSession(s);await refresh();toast('Ура, ты в игре! Хо-хо-хо!');confetti();jingle();if(!muted)startMusic();$('#mine').scrollIntoView({block:'start'})}
 catch(err){toast(err.message);b.disabled=false}}
async function onEdit(e){e.preventDefault();if(await act(()=>api.update(formData()),'Анкета обновлена')){editing=false;render()}}
async function onLogin(e){e.preventDefault();try{const r=await api.login($('#lEmail').value.trim(),$('#lPin').value.trim());if(r&&r.error){toast(r.error);return}saveSession(r);await refresh();toast(target?'Привет! Подопечный ждёт в коробке':'С возвращением!')}catch(err){toast(err.message)}}
document.addEventListener('click',async e=>{
 const t=e.target.closest('[data-act],[data-del]');if(!t)return;
 if(t.dataset.del){if(await ask('Удалить участника?',t.dataset.name+' исчезнет из списка.','Удалить'))act(()=>api.adminRemove(t.dataset.del),'Удалено');return}
 const a=t.dataset.act;
 if(a==='tojoin'){view='join';render()}
 else if(a==='tologin'){view='login';render()}
 else if(a==='logout'){if(await ask('Выйти на этом устройстве?','Вернуться можно по почте и PIN.','Выйти')){saveSession(null);mine=null;target=null;revealed=false;render()}}
 else if(a==='edit'){editing=true;render()}
 else if(a==='cancel'){editing=false;render()}
 else if(a==='leave'){if(await ask('Выйти из игры?','Твоя анкета удалится.','Выйти из игры')){if(await act(()=>api.withdraw(),'Ты вышел(ла) из игры')){saveSession(null);mine=null;render()}}}
 else if(a==='reveal'){revealed=true;render();confetti();jingle()}
 else if(a==='hide'){revealed=false;render()}
});
$('#admLogin').onsubmit=async e=>{e.preventDefault();const p=$('#admPass').value;try{admPeople=await api.adminLogin(p);admPass=p;try{sessionStorage.setItem(AKEY,p)}catch(x){}cfgFilled=false;render();toast('Привет, организатор!')}catch(err){toast(err.message)}};
$('#cfgForm').onsubmit=e=>{e.preventDefault();act(()=>api.adminConfig({deadline:$('#cDeadline').value,drawDate:$('#cDraw').value,eventDate:$('#cEvent').value,eventTime:$('#cTime').value.trim(),budget:$('#cBudget').value.trim(),place:$('#cPlace').value.trim(),rules:$('#cRules').value}),'Сохранено')};
$('#cDefault').onclick=()=>{$('#cRules').value=DEFAULT_RULES.join('\n')};
$('#drawBtn').onclick=async()=>{if(!await ask('Тянем жребий?','Участников: '+admPeople.length+'. После жеребьёвки список закроется.','Поехали!'))return;const b=$('#drawBtn');b.disabled=true;b.textContent='Колдуем…';if(await act(()=>api.adminDraw(),'Готово! Пары распределены')){confetti();jingle()}b.textContent='Провести жеребьёвку';render()};
$('#resetBtn').onclick=async()=>{if(await ask('Сбросить жеребьёвку?','Все пары исчезнут. Запись снова откроется, если дедлайн не прошёл.','Сбросить'))act(()=>api.adminReset(),'Сброшено')};
document.addEventListener('submit',async e=>{
 const f=e.target;if(f.classList.contains('askForm')){e.preventDefault();const v=f.q.value.trim();if(v)await act(()=>api.ask(v),'Вопрос отправлен анонимно')}
 else if(f.classList.contains('ansForm')){e.preventDefault();const v=f.a.value.trim();if(v)await act(()=>api.answer(+f.dataset.id,v),'Ответ отправлен Санте')}});
addEventListener('hashchange',render);

render();refresh();
setInterval(()=>{if(!document.hidden)refresh()},30000);
}
