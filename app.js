'use strict';
let game=null,period=5,inds=[parseIndicator('EMA 5 20')],blind=false,playing=false,timer=null;
let tab='position',orderType='market',noticeTimer,saveTimer,loading=false;
const icons={
  plus:'M5 12h14M12 5v14',minus:'M5 12h14',down:'M6 9l6 6 6-6',help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 2.8q-1 .5-1 2M12 17v.1',
  info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5M12 7v.1',indicator:'M3 19h18M4 15l5-7 4 5 7-9',flash:'M14 2L4 14h7l-1 8 10-12h-7z',
  target:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 2v5m0 10v5M2 12h5m10 0h5',expand:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  play:'M6 4l13 8L6 20z',pause:'M8 5v14M16 5v14',next:'M5 5l10 7-10 7zM19 5v14',date:'M4 5h16v16H4zM4 10h16M8 3v4m8-4v4',
  long:'M3 17l7-7 4 4 7-9m-6 0h6v6',short:'M3 7l7 7 4-4 7 9m-6 0h6v-6',flag:'M5 22V3m0 1q4-3 8 0t7 0v10q-3 3-7 0t-8 0'
};
function icon(k){return '<svg viewBox="0 0 24 24" fill="'+(k==='play'?'currentColor':'none')+'" stroke="currentColor" stroke-width="'+(k==='pause'?4:1.8)+'" stroke-linejoin="round" stroke-linecap="round"><path d="'+icons[k]+'"/></svg>'}
document.querySelectorAll('[data-ico]').forEach(i=>i.innerHTML=icon(i.dataset.ico));
const esc=t=>String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cls=v=>v>0?'green':v<0?'red':'';
const pnlText=v=>'<span class="'+cls(v)+'">'+signed(v)+'</span>';
const sideText=q=>q>0?'多':'空';
const tf=p=>p==1440?'日线':p>=60?p/60+'小时':p+'分钟';
const unit=()=>game.m.currency==='CNY'?'¥':'$';
const symbol=(m,id)=>m.code+(m.src==='cn'&&id?String(id).padStart(4,'0'):'');
const cash=(x)=>unit()+num(x);
const storeName=Object.keys(book).length===1?'kedu.demo.':'kedu.v1.';
function read(k,alt){try{return JSON.parse(localStorage.getItem(storeName+k))??alt}catch{return alt}}
function write(k,v){try{localStorage.setItem(storeName+k,JSON.stringify(v))}catch{toast('浏览器本地存储受限，请在离开前导出成交记录')}}
function save(){
 clearTimeout(saveTimer);saveTimer=null;
 if(!game)return;
 write('active',{cfg:game.cfg,state:game.s,inds,period,blind,speed:$('speed').value,qty:$('qty').value});
}
function scheduleSave(){if(!saveTimer)saveTimer=setTimeout(save,900)}
function toast(msg){
 const el=$('toast');clearTimeout(noticeTimer);
 if($('modal').open)$('modal').append(el);else document.body.append(el);
 el.textContent=msg;el.hidden=false;noticeTimer=setTimeout(()=>el.hidden=true,4100)
}
function safe(fn){return function(...args){try{return fn.apply(this,args)}catch(e){toast(e.message)}}}
function dialog(title,html,wide=false){
 pause();hideTicket();$('modalContent').onclick=null;$('modalTitle').textContent=title;$('modalContent').innerHTML=html;
 $('modal').className=wide?'wide':'';$('toast').hidden=true;
 if(!$('modal').open)$('modal').showModal();$('modal').scrollTop=0;
}
function dismiss(){$('modal').close();$('toast').hidden=true;document.body.append($('toast'))}
$('dismiss').onclick=dismiss;
$('modal').onclick=e=>{if(e.target===$('modal')){const b=e.target.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dismiss()}};
function fillOptions(id,items,v){
 $(id).innerHTML=items.map(([k,s])=>'<option value="'+esc(k)+'">'+esc(s)+'</option>').join('');
 if(items.some(([k])=>String(k)===String(v)))$(id).value=v;
}
function field(id,caption,value,min,max,step='any'){
 return '<label>'+caption+'<input id="'+id+'" type="number" min="'+min+'" max="'+max+'" step="'+step+'" value="'+value+'"></label>';
}
function number(id,label,min,max,whole=false){
 const el=$(id),x=+el.value;
 if(!el.value||!Number.isFinite(x)||x<min||x>max||whole&&!Number.isInteger(x))throw Error(label+'范围为 '+min+' 至 '+max+(whole?' 的整数':''));
 return x;
}
function stats(g){
 const s=g.s,profit=g.equity()-g.cfg.cash,c=s.events.filter(e=>e.type==='平仓'),wins=c.filter(e=>e.net>0),loss=c.filter(e=>e.net<0);
 const sum=a=>a.reduce((v,e)=>v+e.net,0);
 return {profit,ret:profit/g.cfg.cash*100,dd:s.dd*100,count:c.length,win:c.length?num(wins.length*100/c.length,1)+'%':'—',factor:loss.length?num(-sum(wins)/sum(loss)):wins.length?'∞':'—',fees:s.fees,avg:c.length?sum(c)/c.length:0};
}
function archive(){
 if(!game||game.s.i<game.s.start&&!game.s.events.length)return;
 const a=read('history',[]).filter(h=>h.cfg.uid!==game.cfg.uid);
 const s=game.s;
 a.unshift({cfg:game.cfg,end:iso(game.b.d),status:s.reason||'中途切换',...stats(game),curve:s.curve.filter((v,i)=>i%Math.ceil(s.curve.length/120)===0||i===s.curve.length-1),strategy:s.strategy||'手动'});
 write('history',a.slice(0,100));
}
const speedChoices=iv=>iv===1440?[['1:2000','2秒 / 1日'],['1:1000','1秒 / 1日'],['5:1000','1秒 / 5日'],['20:1000','1秒 / 20日'],['100:1000','1秒 / 100日']]:[['1:3000','3秒 / 5分钟'],['1:2000','2秒 / 5分钟'],['1:1000','1秒 / 5分钟'],['3:1000','1秒 / 15分钟'],['6:1000','1秒 / 30分钟'],['12:1000','1秒 / 1小时'],['day:1000','1秒 / 1日'],['week:1000','1秒 / 5日']];
async function begin(cfg,old=null){
 if(loading)return;
 pause();loading=true;$('busy').hidden=false;
 try{
  const m=book[cfg.key],tape=game&&game.cfg.key===cfg.key&&game.cfg.iv===cfg.iv?game.tape:await loadTape(m,cfg.iv);
  const next=new Game(tape,cfg,old?.state);
  if(!old){archive();cfg.uid=Date.now()}
  game=next;blind=old?.blind??cfg.blind;period=old?.period||cfg.iv;
  inds=old?.inds||inds;tab='position';orderType='market';
  $('qty').value=old?.qty||1;$('sl').value=$('tp').value=$('limit').value='';$('riskmode').value='price';
  speedMenu(old?.speed||cfg.speed||'1:1000');
  view.offset=0;view.pointer=null;
  document.body.classList.remove('focus');dismiss();render();save();
  const actual=iso(tape.day(game.s.start));
  if(!old&&!blind&&actual!==cfg.date)toast('所选日期无行情，起点顺延至 '+actual);
  else if(!old)toast('已就绪 · 按空格播放，按 → 单步');
 }catch(e){if(!game){dismiss();$('assetname').textContent='选择品种';$('ordernote').textContent=e.message}toast('载入失败 · '+e.message)}
 finally{loading=false;$('busy').hidden=true}
}
function pause(){
 clearTimeout(timer);timer=null;playing=false;
 if(game){refreshPlay();save()}
}
function refreshPlay(){
 const s=game.s;
 $('play').innerHTML='<i>'+icon(playing?'pause':'play')+'</i>'+(playing?'暂停':'播放');
 $('status').textContent=s.ended?'已结束':playing?'回放中':s.i<s.start?'待开始':'已暂停';
 $('status').className=playing?'green':'';
 for(const id of ['step','play','toClose','bot','end'])$(id).disabled=s.ended;
}
function schedule(){
 if(!playing)return;
 const [n,ms]=$('speed').value.split(':');
 timer=setTimeout(()=>{if(playing){move(n);schedule()}},+ms)
}
function toggle(){
 if(!game||game.s.ended||loading||$('modal').open)return;
 if(playing)return pause();
 playing=true;refreshPlay();schedule()
}
function move(n){
 if(!game||game.s.ended||loading)return;
 game.halt=false;view.offset=0;view.pointer=null;
 const s=game.s,t=game.tape,hadOrder=!!s.order;
 let remain=n==='day'?1:n==='week'?5:0;
 let left=remain?2500:+n;
 while(left-->0&&!game.halt&&!s.ended){
  if(!game.advance())break;
  if(remain&&t.dayEnd(s.i)&&!--remain)break;
 }
 if(game.halt)pause();
 if(hadOrder&&!s.order&&tab==='orders')tab=s.pos?'position':'fills';
 render();scheduleSave();
 if(game.messages.length){toast(game.messages.at(-1));game.messages=[]}
 if(s.ended){archive();save();review()}
}
function setPeriod(p){period=p;view.offset=0;view.pointer=null;render();save()}
function render(){
 if(!game)return;
 const s=game.s,b=game.b,m=game.m,p=s.pos,t=game.tape,eq=game.equity(),profit=eq-game.cfg.cash;
 $('ccy').textContent=m.currency;
 for(const [id,v,sign] of [['equity',eq],['total',profit,true],['floating',game.pnl(),true],['available',game.funds],['margin',game.margin()]]){
   $(id).textContent=sign?signed(v):num(v);$(id).className=sign?cls(v):v<0?'red':'';
 }
 $('drawdown').textContent=num(s.dd*100)+'%';graph($('spark'),s.curve.map(v=>v[1]));
 const initial=s.i<s.start;
 const day=initial?t.day(s.start):b.d;
 const prev=b?t.get(t.find(b.d)-1):null,diff=prev?b.c-prev.c:0;
 $('assetname').textContent=blind?'盲练品种':m.name;
 $('ticker').textContent=blind?m.currency:symbol(m,t.contract(initial?s.start:s.i));
 $('price').textContent=priceText(b?.c);$('price').className=cls(diff);
 $('delta').textContent=prev&&prev.c?signed(diff*100/Math.abs(prev.c))+'%':'';
 $('delta').className=cls(diff);
 $('series').textContent=(blind?'隐藏日期':m.ex)+' · '+tf(t.iv)+'回放';
 $('clock').textContent=blind?'第 '+(Math.max(0,upper(t.days,s.i)-upper(t.days,s.start)+1))+' 日'+(b&&t.iv!==1440?' '+shortTime(b.t+t.iv):''):iso(day)+(t.iv===1440?'':initial?' 开盘前':' '+shortTime(b.t+t.iv));
 $('pickdate').title=b&&!blind&&!initial&&t.iv!==1440?'当地时间 '+minuteDate(b.t+t.iv)+' '+shortTime(b.t+t.iv)+' · 上方日期为交易日':'选择起始日';
 $('periods').innerHTML=(t.iv===1440?[1440]:[5,15,30,60,1440]).map(n=>'<button data-p="'+n+'" class="'+(period===n?'selected':'')+'">'+(n===1440?'日线':n===60?'1h':n+'m')+'</button>').join('');
 $('botTitle').textContent=s.auto?'策略运行中':'策略';$('bot').classList.toggle('running',!!s.auto);
 $('foot').textContent=(blind?'盲练':(m.src==='cn'?'北京时间':m.src==='csv'?'导入时间':'纽约时间'))+' · '+(initial?'图中为起点前行情':'按交易日显示')+' · '+(t.iv===1440?'日线':'基础周期 5 分钟')+' · 本地存档';
 refreshPlay();ticket();blotter();invalidate();
}
$('periods').onclick=e=>{if(e.target.dataset.p)setPeriod(+e.target.dataset.p)};
function speedMenu(value){
 const list=speedChoices(game.cfg.iv);
 if(!list.some(([k])=>k===value)){
  const [count,ms]=value.split(':').map(Number);
  list.push([value,(ms/1000)+'秒 / '+(game.cfg.iv===5?count*5+'分钟':count+'日')]);
 }
 fillOptions('speed',[...list,['custom','自定义速度…']],value);
 $('speed').dataset.last=value;
}
$('play').onclick=toggle;
$('speed').onchange=()=>{
 const el=$('speed');
 if(el.value==='custom'){
  el.value=el.dataset.last;
  dialog('自定义回放速度','<div class="stack"><div class="pair">'+field('seconds','现实时间（秒）',1,.1,60)+field('bars','推进根数',1,1,500,1)+'</div><p>每根为 '+tf(game.cfg.iv)+'。每次推进仍会逐根处理成交、保护单和保证金。</p><button class="primary" id="applySpeed">设置速度</button></div>');
  $('applySpeed').onclick=safe(()=>{
   const ms=Math.round(number('seconds','秒数',.1,60)*1000),count=number('bars','根数',1,500,true);
   speedMenu(count+':'+ms);dismiss();save();
  });return;
 }
 el.dataset.last=el.value;clearTimeout(timer);schedule();save();el.blur();
};
$('step').onclick=()=>{pause();move(1)};$('toClose').onclick=()=>{pause();move('day')};
window.addEventListener('keydown',e=>{
 if(e.key==='Escape')document.body.classList.remove('focus','trading');
 if(!game||$('modal').open||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)||e.ctrlKey||e.metaKey||e.altKey)return;
 if(e.code==='Space'){e.preventDefault();if(!e.repeat)toggle()}
 if(e.key==='ArrowRight'){e.preventDefault();pause();move(1)}
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});window.addEventListener('pagehide',pause);

function bracket(){
 const mode=$('riskmode').value;
 const get=id=>{
  if($(id).value==='')return null;
  const x=number(id,id==='tp'?'止盈':'止损',mode==='ticks'?1:-1e8,1e8,mode==='ticks');
  if(mode==='price'&&Math.abs(game.tick(x)-x)>1e-7)throw Error('价格需要符合最小变动价位 '+game.m.tick);
  return x;
 };
 return {mode,tp:get('tp'),sl:get('sl')};
}
function checkRisk(o,ref){
 const {sl,tp}=game.levels(o,ref);
 if(sl!=null&&o.side*(ref-sl)<=0||tp!=null&&o.side*(tp-ref)<=0)throw Error(o.side>0?'多单止盈须高于参考价，止损须低于参考价':'空单止盈须低于参考价，止损须高于参考价');
 return {sl,tp};
}
function send(side,close=false,flip=false,all=false){
 const p=game.s.pos;
 if(game.s.auto)throw Error('请先停止自动策略');
 const qty=all||flip?p.qty:number('qty','手数',1,100000,true);
 const o={side,qty,close,flip,why:flip?'反手':'手动'};
 if(!close){
  Object.assign(o,bracket());
  if(orderType==='limit'){
   const price=number('limit','限价',-1e8,1e8);
   if(Math.abs(game.tick(price)-price)>1e-7||!price)throw Error('请按最小变动价位 '+game.m.tick+' 输入有效限价');
   o.limit=price;
  }
  if(game.b||o.limit!=null)checkRisk(o,o.limit??game.price);
 }
 game.submit(o);tab='orders';hideTicket();render();save();toast(playing?'已提交，等待下一根行情':'已提交 · 单步或播放后撮合');
}
function cancelOrder(){game.s.order=null;tab='position';render();save();toast('已撤单')}
function actionName(o){return o.flip?'反手':o.close?'平'+sideText(-o.side):'开'+sideText(o.side)}
function hideTicket(){document.body.classList.remove('trading')}
$('veil').onclick=$('hideTrade').onclick=hideTicket;
$('quickTrade').onclick=()=>{pause();document.body.classList.add('trading')};
function ticket(){
 if(!game)return;
 const s=game.s,p=s.pos,o=s.order,m=game.m,cfg=game.cfg;
 const n=clamp(Math.trunc(+$('qty').value)||1,1,100000);
 const px=orderType==='limit'&&$('limit').value?+$('limit').value:game.price;
 const cap=game.margin(px,1)+cfg.fee;
 const max=px&&cap?clamp(Math.floor(game.funds/cap),0,100000):0;
 for(const button of $('lots').children){
  const lots=Number(button.textContent);
  button.disabled=lots>max||s.ended||!!o||!!s.auto;
  button.setAttribute('aria-pressed',String(lots===Number($('qty').value)));
  button.title=en?lots+(lots===1?' lot':' lots'):lots+' 手';
 }
 $('posBadge').textContent=p?sideText(p.side)+(en?' ':'仓 ')+p.qty+' 手':'空仓';
 $('quickTrade').textContent=o?'委托':p?sideText(p.side)+p.qty+'手':'下单';
 $('quickTrade').className='primary '+cls(p?.side||0);
 $('posBadge').className='pill '+cls(p?.side||0);
 $('ordertype').querySelectorAll('button').forEach(x=>x.classList.toggle('selected',x.dataset.type===orderType));
 $('limitline').hidden=orderType!=='limit';
 $('maxQty').textContent=px?'可开 '+max+' 手':'暂无报价';$('maxQty').disabled=!max;
 $('maxQty').onclick=()=>{$('qty').value=max;ticket()};
 $('estimate').textContent=px?cash(game.margin(px,n)):'—';$('estimate').className=px&&n>max?'red':'';
 $('tickval').textContent=cash(n*m.mul*m.tick);$('cost').textContent=cash(n*cfg.fee);
 $('specText').textContent='乘数 '+m.mul+'   ·   最小跳动 '+m.tick+'   ·   保证金 '+cfg.rate+'%';
 const lock=!!o||s.ended||!!s.auto;
 $('long').disabled=lock||p?.side===-1;$('short').disabled=lock||p?.side===1;
 $('close').disabled=$('flip').disabled=lock||!p;
 $('applyRisk').hidden=!p||lock;
 $('cancel').hidden=!o||!!s.auto;
 $('ordernote').className=o?'alert':'';
 $('ordernote').textContent=s.ended?'训练已结束，可查看复盘或开始新一局':o?actionName(o)+' '+o.qty+' 手 · '+(o.limit!=null?'限价 '+priceText(o.limit):'下一根开盘')+' 待成交':s.auto?'自动策略接管下单 · 可在策略面板停止':orderType==='market'?'下一根开盘成交 · 滑点 '+cfg.slip+' 跳'+(p?' · 反手按全部持仓':''):'从下一根起触价成交 · 平仓与反手按市价';
}
$('ordertype').onclick=e=>{if(e.target.dataset.type){orderType=e.target.dataset.type;ticket()}};
$('lots').onclick=e=>{
 if(e.target.tagName!=='BUTTON')return;
 $('qty').value=e.target.textContent;
 ticket();
};
$('less').onclick=()=>{$('qty').value=Math.max(1,Math.trunc(+$('qty').value)-1);ticket()};
$('more').onclick=()=>{$('qty').value=Math.min(100000,Math.trunc(+$('qty').value)+1);ticket()};
$('qty').oninput=$('limit').oninput=ticket;
$('riskmode').onchange=()=>{$('sl').value=$('tp').value=''};
$('applyRisk').onclick=safe(()=>{
 const p=game.s.pos;
 const o={...bracket(),side:p.side};
 Object.assign(p,checkRisk(o,game.price));hideTicket();render();save();toast('保护单已更新 · 跳数按当前报价计算，留空项取消')
});
$('long').onclick=safe(()=>send(1));$('short').onclick=safe(()=>send(-1));
$('close').onclick=safe(()=>send(-game.s.pos.side,true));$('flip').onclick=safe(()=>send(-game.s.pos.side,true,true));$('cancel').onclick=cancelOrder;
function table(head,rows){
 return '<table><thead><tr>'+head.map(v=>'<th>'+v+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
}
function empty(txt){return '<div class="empty">'+txt+'</div>'}
function fills(s,show=false){
 if(!s.events.length)return empty('还没有成交记录');
 return table(['交易日','合约','操作','手数','成交价','手续费','平仓净收益','原因'],s.events.slice(-300).reverse().map(e=>[
  blind&&!show?'第 '+(e.i-s.start+1)+' 根':iso(e.d)+(game.tape.iv!==1440?' '+shortTime(e.t):''),
  blind&&!show?'—':esc(symbol(game.m,e.id)),'<span class="'+cls(e.side)+'">'+e.type[0]+sideText(e.side)+'</span>',e.qty,priceText(e.px),num(e.fee),e.net==null?'—':pnlText(e.net),e.why]));
}
function blotter(){
 const s=game.s,p=s.pos,o=s.order;
 $('nTrades').textContent=s.events.length;$('pendingCount').textContent=o?1:0;
 $('tabs').querySelectorAll('button').forEach(b=>b.classList.toggle('selected',b.dataset.tab===tab));
 const root=$('blot');
 if(tab==='position'){
  root.innerHTML=p?table(['合约','方向','手数','开仓均价','最新价','浮动盈亏','止盈','止损','保证金','操作'],[[
   $('ticker').textContent,'<span class="'+cls(p.side)+'">'+sideText(p.side)+'</span>',p.qty,num(p.avg,Math.max(2,precision(game.m.tick))),priceText(game.price),pnlText(game.pnl()),priceText(p.tp),priceText(p.sl),cash(game.margin()),o||s.auto?'—':'<button class="textlink" id="allout">全部平仓</button>']]):empty('当前空仓　·　'+(o?'已有委托等待成交':s.ended?'本局已结束':'选择买入开多或卖出开空，再推进行情'));
  if($('allout'))$('allout').onclick=safe(()=>send(-p.side,true,false,true));
 }else if(tab==='orders'){
  root.innerHTML=o?table(['方向','手数','类型','限价','止盈','止损','状态','操作'],[[actionName(o),o.qty,o.limit==null?'市价':'限价',priceText(o.limit),o.tp==null?'—':o.tp+(o.mode==='ticks'?' 跳':''),o.sl==null?'—':o.sl+(o.mode==='ticks'?' 跳':''),'待成交',s.auto?'策略委托':'<button class="textlink" id="revoke">撤单</button>']]):empty('没有待成交委托');
  if($('revoke'))$('revoke').onclick=cancelOrder;
 }else root.innerHTML=fills(s);
}
$('tabs').onclick=e=>{const k=e.target.closest('button')?.dataset.tab;if(k){tab=k;blotter()}};
function defaultCfg(key='CFFEX_IF',iv=5){
 const m=book[key];return {key,iv,cash:m.currency==='USD'?100000:500000,fee:m.fee,slip:1,rate:m.rate,maint:80,blind:false,date:'2021-03-01',speed:'1:1000'}
}
function setup(pref=game?.cfg||defaultCfg()){
 let key=pref.key,region='all',iv=+pref.iv;
 dialog('新建训练', '<div class="setup"><div class="picker"><div class="seg" id="region"><button data-filter="all" class="selected">全部 '+Object.keys(book).length+'</button><button data-filter="CNY">国内</button><button data-filter="USD">海外</button></div>'+
 '<input type="search" placeholder="搜索品种、代码、交易所或板块" id="search"><div id="choices"></div><button id="csv" class="outline">导入自己的 CSV 行情</button></div>'+
 '<div class="stack"><h3 id="chosen"></h3><div class="pair"><label>回放基础周期<select id="iv"></select></label><label>播放速度<select id="newSpeed"></select></label></div>'+
 '<div class="notice" id="range"></div><div class="pair"><label>起始交易日<input id="start" type="date" value="'+pref.date+'"></label><label><span id="moneyLabel">初始本金</span><input type="number" id="cash" value="'+pref.cash+'"></label></div>'+
 '<label>结束日可选<input type="date" id="until" value="'+(pref.until||'')+'"></label><div class="row"><button class="outline" id="random" >随机日期</button><label class="check"><input type="checkbox" id="blind" '+(pref.blind?'checked':'')+'>盲练，隐藏名称和日期</label></div>'+
 '<details><summary>手续费、滑点和保证金</summary><div class="pair">'+field('fee','每手单边手续费',pref.fee,0,100000)+field('slip','单边滑点（跳）',pref.slip,0,100,1)+field('rate','保证金率 %',pref.rate,.1,100)+field('maint','维持保证金 / 初始保证金 %',pref.maint,0,100)+'</div></details>'+
 '<p class="hint">非交易日顺延到下一条可用行情。新局会替换当前进度，旧局保留成绩摘要。交易参数为可调的模拟值。</p><button id="startGame" class="primary">开始训练</button></div></div>',true);
 function list(){
  const query=$('search').value.toLowerCase().trim();
  const items=Object.entries(book).filter(([k,m])=>(region==='all'||m.currency===region)&&[m.code,m.name,m.group,m.ex,k].join(' ').toLowerCase().includes(query)).sort(([a,x],[b,y])=>Number(b===key)-Number(a===key)||x.currency.localeCompare(y.currency)||x.ex.localeCompare(y.ex));
  $('choices').innerHTML=items.map(([k,m])=>'<button data-key="'+esc(k)+'" class="'+(key===k?'selected':'')+'"><b>'+esc(m.code)+'</b>'+esc(m.name)+'<small>'+esc(m.ex)+'</small></button>').join('')||empty('没有匹配项');
 }
 function range(){
  const m=book[key],a=m.series[iv],date=$('start');
  date.min=a.first;date.max=a.last;
  if(date.value<a.first||date.value>a.last)date.value=a.first<'2021-03-01'&&a.last>='2021-03-01'?'2021-03-01':a.first;
  $('range').innerHTML=tf(iv)+'　'+a.first+' 至 '+a.last+'<br>'+num(a.days,0)+' 个交易日 · '+num(a.count,0)+' 根 K 线'+(m.src==='es'?'<br>部分月份缺失，长缺口自动暂停。':'')+(m.src==='yahoo'&&iv===5&&m.series[1440]?'<br>更早日期可选日线，从 '+m.series[1440].first+' 开始。':'');
  fillOptions('newSpeed',speedChoices(iv),$('newSpeed').value||pref.speed||'1:1000');
 }
 function choose(reset){
  const m=book[key];
  $('chosen').textContent=m.name+'  ·  '+m.code+'  /  '+m.ex;
  $('moneyLabel').textContent='初始本金 '+m.currency;
  if(!m.series[iv])iv=+Object.keys(m.series)[0];
  if(reset){
    const val=$('start').value;
    const avail=Object.keys(m.series).find(v=>m.series[v].first<=val&&val<=m.series[v].last);
    if(avail&&(m.series[iv].first>val||m.series[iv].last<val))iv=+avail;
    $('fee').value=m.fee;$('rate').value=m.rate;
  }
  fillOptions('iv',Object.keys(m.series).map(v=>[v,tf(+v)]),iv);
  range();list();$('choices').scrollTop=0;
 }
 $('choices').onclick=e=>{const k=e.target.closest('button')?.dataset.key;if(k){if(book[k].currency!==book[key].currency)$('cash').value=defaultCfg(k).cash;key=k;choose(true)}};
 $('search').oninput=list;
 $('region').onclick=e=>{if(e.target.dataset.filter){region=e.target.dataset.filter;for(const b of $('region').children)b.classList.toggle('selected',b===e.target);list()}};
 $('iv').onchange=()=>{iv=+$('iv').value;range()};
 $('random').onclick=()=>{
  const a=book[key].series[iv],lo=Date.parse(a.first),hi=Date.parse(a.last);
  $('start').value=new Date(lo+(hi-lo)*(.08+Math.random()*.79)).toISOString().slice(0,10);
 };
 $('csv').onclick=csvSetup;
 $('startGame').onclick=safe(()=>{
  const d=$('start');
  if(!d.value||!d.checkValidity())throw Error('请在所选数据区间内选择日期');
  const cfg={key,iv,until:$('until').value,date:d.value,blind:$('blind').checked,cash:number('cash','初始本金',1,1e12),fee:number('fee','手续费',0,100000),slip:number('slip','滑点',0,100,true),rate:number('rate','保证金率',.1,100),maint:number('maint','维持比例',0,100),speed:$('newSpeed').value};
  dismiss();begin(cfg);
 });
 choose(false)
}
$('choose').onclick=$('new').onclick=$('pickdate').onclick=()=>setup();

function studies(k=-1){
 const current=inds[k];
 dialog('图表指标','<div class="stack"><div class="field"><input id="formula" placeholder="Donchian channel entry 50 exit 25"><button id="add" class="primary">'+(current?'更新':'添加')+'</button></div><div class="row" id="examples">'+['Donchian 50 25','Bolling band 20 days','EMA 5/20','MA 60','ATR 14','RSI 14'].map(v=>'<button class="outline">'+v+'</button>').join('')+'</div><p>默认按图表 K 线计算。加 days、日或天可指定交易日。唐奇安上下轨取前 N 根高低点，虚线为退出通道。布林带默认 2 倍标准差，ATR 和 RSI 使用简单移动平均。</p><div id="activeIndicators" class="stack">'+inds.map((x,i)=>'<div class="row"><button data-edit="'+i+'" class="textlink">'+indicatorName(x)+'</button><div class="spacer"></div><button data-remove="'+i+'" class="outline">移除</button></div>').join('')+'</div><small>图表可叠加 5 组指标。ATR 和 RSI 显示在图例，历史不足时显示横线。日线指标在当日结束后更新。</small></div>');
 if(current)$('formula').value=current.kind+' '+current.a.join(' ')+(current.daily?' days':'');
 $('formula').focus();$('formula').select();
 $('examples').onclick=e=>{if(e.target.tagName==='BUTTON'){$('formula').value=e.target.textContent;$('formula').focus()}};
 $('add').onclick=safe(()=>{
  const q=parseIndicator($('formula').value);
  if(inds.some((v,j)=>j!==k&&indicatorName(v)===indicatorName(q)))throw Error('该指标已添加');
  if(current)inds[k]=q;else{if(inds.length>=5)throw Error('请先移除一组指标');inds.push(q)}
  dismiss();invalidate();save();
 });
 $('formula').onkeydown=e=>{if(e.key==='Enter')$('add').click()};
 $('activeIndicators').onclick=e=>{
  if(e.target.dataset.edit!=null)studies(+e.target.dataset.edit);
  if(e.target.dataset.remove!=null){inds.splice(+e.target.dataset.remove,1);save();invalidate();studies()}
 };
}
$('studies').onclick=()=>studies();
$('lines').onclick=e=>{const k=e.target.closest('button')?.dataset.study;if(k!=null)studies(+k)};
function strategy(){
 const s=game.s;
 if(s.auto){
  dialog('自动执行中','<div class="stack"><h3>'+esc(s.strategy)+'</h3><p>按已完成的信号 K 线判断，下一根基础 K 线开盘成交。停止会撤销策略委托，已有仓位及其保护单交给你管理。</p><button class="danger" id="stopBot">停止并转为手动</button></div>');
  $('stopBot').onclick=()=>{s.order=null;s.auto=null;dismiss();tab='position';render();save()};return;
 }
 if(s.pos||s.order){toast('自动策略从空仓启动，请先平仓和撤单');return}
 const templates=[
  ['唐奇安突破','DC',[50,25],'收盘突破前 N 根高点做多、跌破低点做空。反向突破退出通道时平仓。'],
  ['反向唐奇安','DC',[50,25],'收盘上破入场通道做空，下破做多。空单跌至退出通道下轨或多单涨至上轨时平仓。'],
  ['EMA 交叉','EMA',[5,20],'快线上穿慢线做多，下穿做空。持仓遇反向交叉时反手。'],
  ['布林带回归','BOLL',[20,2],'收盘触及上轨做空、下轨做多。回到中轨时平仓。']
 ];
 dialog('自动策略练习','<div class="stack"><div class="pair"><label>交易规则<select id="template"></select></label><label>信号周期<select id="signal"></select></label></div><div class="pair" id="params"></div><div class="notice" id="logic"></div><div class="pair">'+field('botqty','交易手数',+$('qty').value||1,1,100000,1)+'<label>额外止损<select id="stopMode"><option value="adr">前 20 日 ADR 倍数</option><option value="ticks">固定跳数</option><option value="none">无</option></select></label></div><div class="pair">'+field('botstop','止损倍数或跳数',3,0,1e6)+field('bottp','止盈跳数，0 表示关闭',0,0,1e7,1)+'</div><p class="hint">信号在收盘确认，下一根基础 K 线开盘成交。ADR 取下单时最近 20 个已完成交易日的最高价减最低价均值，开仓后固定。历史不足时等待。启动后按播放推进。</p><button id="enable" class="primary">启用策略</button></div>');
 fillOptions('template',templates.map((v,i)=>[i,v[0]]),1);
 fillOptions('signal',(game.cfg.iv===1440?[1440]:[5,15,30,60,1440]).map(v=>[v,tf(v)]),period);
 function select(){
  let [name,kind,params,desc]=templates[+$('template').value];
  const active=inds.find(x=>x.kind===kind&&x.a.length===2);
  if(active){params=active.a;if(active.daily)$('signal').value='1440'}
  const labs=kind==='DC'?['入场周期','退出周期']:kind==='EMA'?['快线周期','慢线周期']:['均线周期','标准差倍数'];
  $('params').innerHTML=field('fast',labs[0],params[0],2,500,1)+field('slow',labs[1],params[1],.1,500);
  $('logic').textContent=desc;
 }
 $('template').onchange=select;select();
 $('stopMode').onchange=()=>{$('botstop').disabled=$('stopMode').value==='none';$('botstop').value=$('stopMode').value==='ticks'?30:3};
 $('enable').onclick=safe(()=>{
  const [name,kind]=templates[+$('template').value],n=number('fast','第一周期',2,500,true),v=kind==='BOLL'?number('slow','标准差倍数',.1,10):number('slow','第二周期',2,500,true);
  if(kind==='EMA'&&n>=v||kind==='DC'&&n<v)throw Error('请检查长短周期顺序');
  const qty=number('botqty','手数',1,100000,true),mode=$('stopMode').value,stop=mode==='none'?null:number('botstop','止损',mode==='ticks'?1:.01,1e6,mode==='ticks'),tp=number('bottp','止盈',0,1e7,true)||null;
  const ind={kind,a:[n,v],daily:false},per=+$('signal').value;
  s.auto={ind,rev:+$('template').value===1,period:per,qty,risk:{mode:'ticks',sl:mode==='ticks'?stop:null,tp},adr:mode==='adr'?stop:0};
  s.strategy=name+' '+n+'/'+v+' · '+tf(per)+' · '+qty+' 手'+(stop?' · 止损 '+stop+(mode==='ticks'?' 跳':'×ADR'):'')+(tp?' · 止盈 '+tp+' 跳':'');
  inds=[ind,...inds.filter(x=>x.kind!==kind)].slice(0,5);
  dismiss();setPeriod(per);toast('已启用 '+name+'，按播放开始');
 });
}
$('bot').onclick=strategy;
function exportCsv(){
 const s=game.s;
 const rows=[['交易日','K线起始时间','交易所','合约','动作','方向','手数','成交价格','单边费用','平仓净收益','账户余额','原因','合约乘数','初始资金','基础周期','训练策略']];
 for(const e of s.events)rows.push([iso(e.d),game.cfg.iv===1440?iso(e.d):minuteDate(e.t)+' '+shortTime(e.t),game.m.ex,symbol(game.m,e.id),e.type,sideText(e.side),e.qty,e.px,e.fee,e.net??'',e.balance,e.why,game.m.mul,game.cfg.cash,tf(game.cfg.iv),s.strategy||'手动']);
 const blob=new Blob(['\uFEFF'+rows.map(row=>row.map(v=>'"'+tr(String(v)).replaceAll('"','""')+'"').join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
 const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=game.m.code+'_'+game.cfg.date+'_成交.csv';a.click();setTimeout(()=>URL.revokeObjectURL(u),3000);
}
function review(){
 if(!game)return;
 const m=game.m,s=game.s,q=stats(game),reveal=!blind||s.ended;
 dialog(s.ended?'训练结束 · '+s.reason:'本局复盘','<div class="stack"><div class="row"><h3>'+(reveal?esc(m.name)+' · '+iso(game.tape.day(s.start))+' 至 '+iso(game.tape.day(Math.max(s.i,s.start))):'盲练中')+'</h3><div class="spacer"></div><span class="dim">'+m.currency+' · 起始 '+num(game.cfg.cash,0)+'</span></div><div class="miniStats">'+
 [['净盈亏',signed(q.profit),cls(q.profit)],['收益率',signed(q.ret)+'%',cls(q.ret)],['最大回撤',num(q.dd)+'%'],['已平仓',q.count+' 笔'],['胜率',q.win],['盈利因子',q.factor],['平均每笔',signed(q.avg)],['手续费',num(q.fees)]].map(([a,b,c])=>'<div>'+a+'<strong class="'+(c||'')+'">'+b+'</strong></div>').join('')+
 '</div><h3>权益曲线</h3><canvas id="curve"></canvas><p class="hint">'+esc(s.strategy||'手动交易')+' · 横轴按权益采样点排列。净盈亏含浮盈，回撤取基础 K 线收盘权益。胜率和平仓盈亏按每次平仓扣除双边费用计算。</p><div class="row"><h3>最近成交</h3><div class="spacer"></div><button id="export" class="outline">导出全部成交 CSV</button></div><div class="tablewrap">'+fills(s,reveal)+'</div><div class="row right"><button class="outline" id="retry">同日起点重练</button><button class="primary" id="continue">'+(s.ended?'新训练':'返回训练台')+'</button></div></div>',true);
 $('export').onclick=exportCsv;$('export').disabled=!s.events.length||!reveal;
 $('retry').onclick=()=>{dismiss();begin({...game.cfg,speed:$('speed').value})};
 $('continue').onclick=s.ended?()=>setup():dismiss;
 graph($('curve'),s.curve.map(v=>v[1]),true);
}
function endTraining(){
 dialog('结束本局训练','<div class="stack"><p>将撤销待成交委托，按最新可见收盘价计入滑点和手续费后平仓，保存本局成绩并进入复盘。</p><div class="row right"><button class="outline" id="back">继续练习</button><button class="primary" id="finish">结束并复盘</button></div></div>');
 $('back').onclick=dismiss;$('finish').onclick=()=>{game.finish('主动结束');game.messages=[];render();archive();save();review()};
}
function historyPage(){
 const h=read('history',[]);
 dialog('训练记录','<div class="stack"><p class="hint">本机保留最近 100 局的成绩。按相同的品种、起点和交易参数重练，便于比较不同决策。</p><div class="tablewrap" style="max-height:60vh">'+(h.length?table(['品种','起点','交易方式','净盈亏','收益率','最大回撤','胜率','操作'],h.map((x,i)=>[
 esc(book[x.cfg.key]?.name||x.cfg.key),x.cfg.date,esc(x.strategy),pnlText(x.profit),signed(x.ret)+'%',num(x.dd)+'%',x.win,'<button class="textlink" data-replay="'+i+'">重练</button>'])):empty('完成一局训练后，成绩将显示在这里'))+'</div></div>',true);
 $('modalContent').onclick=e=>{if(e.target.dataset.replay!=null){let cfg=h[+e.target.dataset.replay].cfg;if(!book[cfg.key])return toast('原行情已不可用');dismiss();begin({...cfg})}};
}
$('desk').onclick=()=>document.body.classList.remove('focus');$('review').onclick=review;$('history').onclick=historyPage;$('end').onclick=endTraining;

function localTape(key,value){
 return new Promise((resolve,reject)=>{
  const request=indexedDB.open('kedu-market',1);
  request.onupgradeneeded=()=>request.result.createObjectStore('bars');
  request.onerror=()=>reject(Error('本地行情库不可用'));
  request.onsuccess=()=>{
   const db=request.result,tr=db.transaction('bars',value?'readwrite':'readonly'),store=tr.objectStore('bars');
   const op=value?store.put(value,key):store.get(key);
   tr.oncomplete=()=>{db.close();if(op.result==null)reject(Error('找不到导入的行情'));else resolve(op.result)};
   tr.onabort=()=>{db.close();reject(Error('行情读取失败，请检查浏览器存储空间'))};
  };
 });
}
function csvSetup(){
 dialog('导入本地行情','<div class="stack"><label>CSV 文件<input type="file" id="csvFile" accept=".csv,.txt"></label><p>首行使用 Date,Open,High,Low,Close,Volume 或对应中文列名。5 分钟线请用 Datetime，格式为 2021-03-01 09:30，时间为 K 线起点。跨夜品种可加 TradingDay 列指定交易日，默认用自然日。价格请去掉千位逗号。</p><div class="pair"><label>品种名称<input id="csvName" maxlength="20" placeholder="例如 WTI 近月"></label><label>代码<input id="csvCode" maxlength="10" placeholder="例如 CL"></label><label>基础周期<select id="csvPeriod"><option value="5">5 分钟</option><option value="1440">日线</option></select></label><label>币种<select id="csvCcy"><option>CNY</option><option>USD</option></select></label>'+field('csvMul','合约乘数',10,.000001,1e8)+field('csvTick','最小变动价位',1,.000001,1e6)+'</div><p class="hint">文件只保存在此浏览器。重复时间戳、价格不符合最小跳动或高低价异常时会提示行号。</p><button class="primary" id="loadCsv">保存并选择</button></div>');
 $('loadCsv').onclick=async()=>{
 try{
  const file=$('csvFile').files[0],name=$('csvName').value.trim(),code=$('csvCode').value.toUpperCase().trim(),iv=+$('csvPeriod').value,currency=$('csvCcy').value;
  if(!file||!name||!/^[A-Z0-9]{1,10}$/.test(code))throw Error('请选择文件并填写名称和英文或数字代码');
  if(file.size>100*1024*1024)throw Error('单次导入文件上限为 100 MB');
  const mul=number('csvMul','乘数',.000001,1e8),tick=number('csvTick','最小跳动',.000001,1e6);
  const lines=(await file.text()).trim().split(/\r?\n/),split=x=>x.replaceAll('"','').split(/[,\t]/).map(v=>v.trim());
  const header=split(lines.shift().toLowerCase());
  const col=(...keys)=>header.findIndex(s=>keys.includes(s));
  const dt=col('datetime','date','时间','日期','日期时间','timestamp'),day=col('tradingday','trading_day','交易日');
  const indices=[col('open','开盘','开盘价'),col('high','最高','最高价'),col('low','最低','最低价'),col('close','收盘','收盘价'),col('volume','vol','成交量')];
  if(dt<0||indices.includes(-1))throw Error('缺少时间或 OHLCV 列');
  function parseDate(v){
   const a=v?.replaceAll('/','-').match(/^(\d{4})-?(\d{2})-?(\d{2})(?:[T ](\d\d):(\d\d)(?::00)?)?$/);
   if(!a)return null;
   const d=a[1]+'-'+a[2]+'-'+a[3],hm=(a[4]||'00')+':'+(a[5]||'00'),t=Date.parse(d+'T'+hm+':00Z')/60000;
   return Number.isFinite(t)&&minuteDate(t)===d?{d:dnum(d),t,hasTime:a[4]!=null}:null;
  }
  let rows=[];
  lines.forEach((line,i)=>{
   if(!line.trim())return;
   const f=split(line),d=parseDate(f[dt]),td=day<0?d:parseDate(f[day]),[o,h,l,c,v]=indices.map(k=>f[k]?Number(f[k]):NaN);
   if(!d||!td||iv===5&&(!d.hasTime||d.t%5!==0)||![o,h,l,c,v].every(Number.isFinite)||h<Math.max(o,c)||l>Math.min(o,c)||v<0||v>2147483647||[o,h,l,c].some(x=>Math.abs(x/tick)>2147483647||Math.abs(x/tick-Math.round(x/tick))>1e-5))throw Error('第 '+(i+2)+' 行的时间、OHLCV 或价格步长有误');
   rows.push([td.d,d.t,Math.round(o/tick),Math.round(h/tick),Math.round(l/tick),Math.round(c/tick),v,0,i+2]);
  });
  rows.sort((a,b)=>a[1]-b[1]);const count=rows.length;if(count<2)throw Error('至少需要两根行情');
  const z=new Int32Array(count*8);let days=1;
  rows.forEach((r,i)=>{
   if(i&&(r[1]===rows[i-1][1]||r[0]<rows[i-1][0]||iv===1440&&r[0]===rows[i-1][0]))throw Error('第 '+r[8]+' 行时间重复或交易日倒序');
   if(i&&r[0]!==rows[i-1][0])days++;
   for(let j=0;j<8;j++)z[j*count+i]=r[j];
  });
  const key='csv_'+Date.now(),first=iso(rows[0][0]),last=iso(rows.at(-1)[0]);
  const m={code,name,ex:'CSV',src:'csv',group:'自选',mul,tick,rate:12,fee:2,currency,series:{[iv]:{key,first,last,count,days}}};
  await localTape(key,z.buffer);book[key]=m;write('custom',{...read('custom',{}),[key]:m});
  setup({...defaultCfg(key,iv),date:first});toast('已导入 '+num(count,0)+' 根行情');
 }catch(e){toast(e.message)}
 };
}
function help(){
 if(en){
 dialog('Rules & sources','<div class="stack"><h3>Replay</h3><p>Space plays or pauses. Right Arrow advances one base bar. The chart interval only changes the display. Session dates include overnight trading. Gaps are skipped and extended gaps stop the simulation.</p><h3>Execution</h3><p>Market orders fill at the next bar open with adverse slippage. Limits fill on touch or better. Stops gap to the open. If both brackets are touched within a bar, the stop takes priority after opening checks. Intrabar limit entries can only stop out on their first bar.</p><h3>Risk</h3><p>One net position per session. Brackets cover the full position. Reversing closes all contracts and reopens the opposite side. Maintenance is checked at each base close. No queue, order book or daily settlement model.</p><h3>Data</h3><p>China uses the previous session’s volume leader. Identifiable rolls close positions at the old contract’s last close. Unmarked continuous series can include roll gaps. Data may be incomplete.</p><a href="https://github.com/Freddy-Hexas/china-futures-5min-2015-2025">China futures data</a><p>Other supported sources include Yahoo Finance and Hugging Face datasets by mdelcristo and Khanhpham1992.</p></div>');return
 }
 const m=game?.m;
 const links={
  cn:['国内分合约 5 分钟行情 · Freddy-Hexas','https://github.com/Freddy-Hexas/china-futures-5min-2015-2025'],
  es:['标普 500 分钟数据 · Khanhpham1992','https://huggingface.co/datasets/Khanhpham1992/es-futures-1m'],
  nq:['纳指 100 分钟数据 · mdelcristo','https://huggingface.co/datasets/mdelcristo/NQ-F_1min_OHLCV_Parquet'],
  yahoo:['Yahoo Finance 期货行情','https://finance.yahoo.com/markets/commodities/']};
 dialog('交易规则与行情来源','<div class="stack">'+(m?'<div class="notice">'+(blind?'盲练':esc(m.name)+' · '+m.ex)+'　'+m.currency+'　每手乘数 '+m.mul+'　每跳 '+cash(m.tick*m.mul)+'<br>本金 '+cash(game.cfg.cash)+'　保证金率 '+game.cfg.rate+'%　维持比例 '+game.cfg.maint+'%<br>单边每手费用 '+cash(game.cfg.fee)+'　单边滑点 '+game.cfg.slip+' 跳</div>':'')+
 '<h3>先观察，再推进</h3><p>开局只显示所选交易日之前的行情。空格播放或暂停，右方向键走一根基础 K 线。上方 5m 至日线仅切换显示粒度。快进也逐根撮合，休市和缺失的 K 线会跳过。图中时间标记为 K 线起点，播放时钟为完成时刻。夜盘日期按交易日显示，悬停时间按钮可看当地日期。</p>'+
 '<h3>成交与风险</h3><p>市价从下一根开盘加不利滑点成交。限价从下一根起触价成交，跳空时可获更优价格。止损越价按开盘加滑点，止盈按限价或更好价格，同根先看开盘，盘中双触按止损优先。盘中限价入场当根只检查止损。按跳数设保护单以成交价计算，持仓中更新按最新价计算。</p>'+
 '<p>采用单品种净持仓。同向加仓按手数加权，保护单作用于全部持仓。平仓用输入手数，反手平掉全部再开相同手数的反向仓位，旧保护单随平仓撤销。每根收盘按最新价计算名义价值和保证金，权益低于所需保证金乘维持比例时强平。结束训练按最后可见收盘价扣滑点和费用结算。</p>'+
 '<h3>合约与数据边界</h3><p>国内按上一交易日总成交量最高的合约拼接，剔除无成交的 5 分钟线。国内和 ES 在可识别的切换点按旧合约末根收盘模拟平仓并撤单。图表保留原始跳变。NQ、Yahoo 连续序列缺少合约标记，跨月持仓可能包含换月价差。费用和保证金是练习参数，未模拟盘口深度、排队、涨跌停封单及逐日结算。</p>'+
 '<p>国内使用北京时间，海外使用纽约时间。美股指以美东 18 点后划入下一交易日。海外日线与日内线可能来自不同时间切分。ES 有月份缺口，间隔超过 6 个自然日（国内 12 日）会按上一收盘结算并暂停。短缺口直接跳过。公开历史数据未经交易所逐根校验。</p>'+
 '<div class="stack">'+Object.values(links).map(([name,url])=>'<a target="_blank" rel="noopener noreferrer" href="'+url+'">'+name+' ↗</a>').join('')+'</div></div>');
}
$('help').onclick=$('source').onclick=$('specs').onclick=help;
async function boot(){
 Object.assign(book,read('custom',{}));
 initChart();
 const old=read('active',null);
 if(old&&book[old.cfg.key])await begin(old.cfg,old);
 if(!game)await begin(defaultCfg());
}
boot().catch(e=>{$('busy').hidden=true;toast(e.message);console.error(e)});

