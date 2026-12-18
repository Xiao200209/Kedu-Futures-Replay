'use strict';
const $ = id=>document.getElementById(id);
const num = (v,n=2)=>Number(v).toLocaleString('en-US',{maximumFractionDigits:n,minimumFractionDigits:n});
const signed = (v,n=2)=>(v>0?'+':'')+num(v,n);
const iso = d=>String(d).replace(/^(\d{4})(\d\d)(\d\d)$/,'$1-$2-$3');
const dnum = text=>Number(text.replaceAll('-',''));
const shortTime = t=>new Date(t*60000).toISOString().slice(11,16);
const minuteDate = t=>new Date(t*60000).toISOString().slice(0,10);
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
const round8=x=>Math.round(x*1e8)/1e8;
const dayDiff=(a,b)=>(Date.parse(iso(b))-Date.parse(iso(a)))/86400000;
const book=window.MARKETS;
const pendingPacks=new Map();
window.marketPack=(key,payload)=>pendingPacks.get(key)?.(payload);
async function loadTape(m,iv){
  const {key,count}=m.series[iv];
  let bytes;
  if(m.src==='csv')bytes=await localTape(key);
  else{
    const data=await new Promise((ok,fail)=>{
      const embedded=document.getElementById('data-'+key);
      if(embedded){ok(embedded.textContent);return}
      const node=document.createElement('script');
      pendingPacks.set(key,ok);
      node.src='data/'+key+'.js';
      node.onerror=()=>{pendingPacks.delete(key);node.remove();fail(Error('未找到行情文件 '+key+'，请保持 data 目录与游戏在一起'))};
      node.onload=()=>{node.remove();pendingPacks.delete(key)};
      document.head.append(node);
    });
    if(!window.DecompressionStream)throw Error('请用新版 Chrome、Edge 或 Safari 打开游戏');
    const raw=atob(data),u=new Uint8Array(raw.length);
    for(let i=0;i<u.length;i++)u[i]=raw.charCodeAt(i);
    bytes=await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  }
  const z=new Int32Array(bytes);
  if(z.length!==count*8)throw Error('数据长度异常，请重新载入此品种');
  if(m.src!=='csv')for(let c=0;c<8;c++)for(let j=c*count+1;j<(c+1)*count;j++)z[j]+=z[j-1];
  return new Tape(z,count,m,+iv);
}
class Tape{
  constructor(z,n,m,iv){
    this.n=n;this.iv=iv;this.m=m;this.tick=m.tick;this.z=z;
    this.days=[];
    for(let i=0;i<n;i++)if(!i||z[i]!==z[i-1])this.days.push(i);
  }
  day(i){return this.z[i]}
  contract(i){return this.z[i+7*this.n]}
  get(i){
    if(i<0||i>=this.n)return null;
    const z=this.z,n=this.n,q=this.tick;
    return {i,d:z[i],t:z[n+i],o:round8(z[2*n+i]*q),h:round8(z[3*n+i]*q),l:round8(z[4*n+i]*q),c:round8(z[5*n+i]*q),v:z[6*n+i],id:z[7*n+i]};
  }
  find(d){
    let a=0,b=this.n;
    while(a<b){const k=(a+b)>>1;if(this.day(k)<d)a=k+1;else b=k}
    return a;
  }
  dayEnd(i){return i===this.n-1||this.day(i)!==this.day(i+1)}
  gap(i){return i>0&&this.day(i)!==this.day(i-1)&&dayDiff(this.day(i-1),this.day(i))>(this.m.src==='cn'?12:6)}
  roll(i){return i>0&&i<this.n&&this.contract(i)!==this.contract(i-1)}
}
// Build candles incrementally. A larger candle contains only the rows that have been revealed.
class Frames{
  constructor(tape,end,period){
    this.period=period;this.rows=[];this.tape=tape;
    let first=Math.max(0,end+1-1700*Math.ceil(period/tape.iv));
    if(period===1440)first=tape.days[Math.max(0,upper(tape.days,end)-1700)]||0;
    while(first>0&&tape.day(first)===tape.day(first-1))first--;
    for(let i=first;i<=end;i++)this.push(tape.get(i));
  }
  push(b){
    const a=this.rows,last=a[a.length-1],p=this.period;
    const key=p===1440?b.d:Math.floor(b.t/p);
    if(!last||key!==last.key||last.d!==b.d||last.id!==b.id){
      a.push({...b,key,start:b.i});
    }else{
      last.i=b.i;last.h=Math.max(last.h,b.h);last.l=Math.min(last.l,b.l);last.c=b.c;last.v+=b.v;
    }
  }
  closed(j){
    if(j<0)return false;
    let b=this.rows[j];
    if(j<this.rows.length-1||this.tape.dayEnd(b.i))return true;
    if(this.period===1440)return false;
    return this.period===this.tape.iv||Math.floor(this.tape.get(b.i+1).t/this.period)!==b.key;
  }
}
function upper(a,x){let l=0,r=a.length;while(l<r){let m=(l+r)>>1;if(a[m]<=x)l=m+1;else r=m}return l}
function parseIndicator(input){
  const text=input.toLowerCase().trim().replaceAll('，',',');
  const daily=/日|天|days?|\d\s*d\b/.test(text);
  let kind=/donch|唐奇|唐安|海龟|^dc\b/.test(text)?'DC':/boll|布林|^bb\b/.test(text)?'BOLL':/ema|指数均/.test(text)?'EMA':/sma|^ma|均线/.test(text)?'MA':/atr|真实波幅/.test(text)?'ATR':/rsi|相对强/.test(text)?'RSI':'';
  if(!kind)throw Error('请输入 Donchian、BOLL、EMA、MA、ATR 或 RSI 和周期');
  let a=(text.match(/\d+(?:\.\d+)?/g)||[]).map(Number);
  if(!a.length)a=({DC:[50,25],BOLL:[20,2],EMA:[5,20],MA:[20],RSI:[14],ATR:[14]})[kind];
  if(kind==='DC'&&a.length===1)a.push(Math.max(2,Math.floor(a[0]/2)));
  if(kind==='BOLL'&&a.length===1)a.push(2);
  if(a.length>({MA:4,EMA:4,RSI:1,ATR:1,DC:2,BOLL:2})[kind]||a.some((x,i)=>kind==='BOLL'&&i===1?x<=0||x>10:!Number.isInteger(x)||x<2||x>500))throw Error('周期请用 2 至 500 的整数，布林倍数范围为 0 到 10');
  return {kind,a,daily};
}
const indicatorName=x=>({DC:'Donchian',BOLL:'BOLL',EMA:'EMA',MA:'MA',ATR:'ATR',RSI:'RSI'})[x.kind]+' '+x.a.join('/')+(x.daily?' 日':'');
function study(s,rows,j){
  if(j<0)return [];
  const {a,kind}=s;
  function calc(n){
    if(j+1<n)return null;
    let x=0,y=0;
    if(kind==='EMA'){
      const k=2/(n+1),from=Math.max(0,j-8*n);
      x=rows[from].c;
      for(let i=from+1;i<=j;i++)x+=(rows[i].c-x)*k;
      return x;
    }
    if(kind==='DC'){
      if(j<n)return [null,null];
      x=-Infinity;y=Infinity;
      for(let i=j-n;i<j;i++){x=Math.max(x,rows[i].h);y=Math.min(y,rows[i].l)}
      return [x,y];
    }
    if((kind==='RSI'||kind==='ATR')&&j<n)return null;
    for(let i=j-n+1;i<=j;i++){
      const b=rows[i];
      if(kind==='RSI'){const diff=b.c-rows[i-1].c;x+=Math.max(0,diff);y+=Math.max(0,-diff)}
      else if(kind==='ATR')x+=Math.max(b.h,rows[i-1].c)-Math.min(b.l,rows[i-1].c);
      else{x+=b.c;y+=b.c*b.c}
    }
    if(kind==='BOLL'){const mid=x/n,w=a[1]*Math.sqrt(Math.max(0,y/n-mid*mid));return [mid+w,mid,mid-w]}
    if(kind==='RSI')return x+y?100*x/(x+y):50;
    return x/n;
  }
  if(kind==='DC')return a.flatMap(n=>calc(n)??[null,null]);
  if(kind==='BOLL')return calc(a[0])??[null,null,null];
  return a.map(calc);
}
class Game{
  constructor(tape,cfg,saved){
    this.tape=tape;this.m=tape.m;this.cfg=cfg;
    const first=tape.find(dnum(cfg.date));
    if(first>=tape.n)throw Error('该日期之后没有行情');
    this.last=cfg.until?tape.find(dnum(cfg.until)+1)-1:tape.n-1;
    if(this.last<first)throw Error('所选时间段内没有交易，请扩大日期范围');
    this.s=saved||{start:first,i:first-1,balance:cfg.cash,pos:null,order:null,fees:0,peak:cfg.cash,dd:0,
      events:[],curve:[[first-1,cfg.cash]],auto:null,ended:false,reason:'',gapOK:-1};
    this.frames={};this.messages=[];this.halt=false;
  }
  frame(p){return this.frames[p]??=new Frames(this.tape,this.s.i,+p)}
  get b(){return this.tape.get(this.s.i)}
  get price(){return this.b?.c??0}
  get end(){return this.s.i>=this.last}
  pnl(px=this.price){let p=this.s.pos;return p?(px-p.avg)*p.side*p.qty*this.m.mul:0}
  equity(px=this.price){return this.s.balance+this.pnl(px)}
  margin(px=this.price,n=this.s.pos?.qty||0){return Math.abs(px)*this.m.mul*n*this.cfg.rate/100}
  get funds(){return this.equity()-this.margin()}
  tick(px){return round8(Math.round(px/this.m.tick)*this.m.tick)}
  slipped(px,dir){return this.tick(px+dir*this.cfg.slip*this.m.tick)}
  record(type,side,qty,px,net,why,fee){
    const b=this.b;
    this.s.events.push({type,side,qty,px,net,why,fee,i:this.s.i,t:b.t,d:b.d,id:b.id,balance:this.s.balance});
  }
  tell(msg,halt=false){this.messages.push(msg);if(halt)this.halt=true}
  submit(o){
    const s=this.s;
    if(s.ended||this.end)throw Error('本局已结束，请开始新一局');
    if(s.order)throw Error('已有待成交委托，请先撤单');
    if(!Number.isInteger(o.qty)||o.qty<=0||o.qty>100000)throw Error('手数须为 1 至 100000 的整数');
    if(o.close&&(!s.pos||o.qty>s.pos.qty))throw Error('可平手数不足');
    if(!o.close&&s.pos&&s.pos.side!==o.side)throw Error('已有反向持仓，请先平仓或使用反手');
    s.order=o;
  }
  levels(o,price){
    const side=o.side,tick=this.m.tick;
    const val=(k,sign)=>o[k]==null?null:this.tick(o.mode==='ticks'?price+sign*side*tick*o[k]:o[k]);
    return {sl:val('sl',-1),tp:val('tp',1)};
  }
  close(px,qty,why){
    const s=this.s,p=s.pos,fee=this.cfg.fee*qty;
    if(!p)return;
    const gross=(px-p.avg)*qty*p.side*this.m.mul;
    s.balance=round8(s.balance+gross-fee);s.fees+=fee;
    this.record('平仓',p.side,qty,px,round8(gross-2*fee),why,fee);
    p.qty-=qty;
    if(!p.qty){s.pos=null;s.order=null}
    if(!s.auto||why==='强平'||why==='换月'||why==='数据断档')this.tell(why+' · '+qty+' 手已平仓',true);
  }
  open(o,px){
    const s=this.s,p=s.pos,fee=o.qty*this.cfg.fee;
    if(this.equity(px)<this.margin(px,o.qty+(p?.qty||0))+fee){
      s.auto=null;this.tell('开仓被拒，成交价对应的保证金和手续费超过可用资金',true);return;
    }
    let {sl,tp}=this.levels(o,px);
    const add=p?.qty||0;
    if(p){sl??=p.sl;tp??=p.tp}
    s.pos={side:o.side,qty:o.qty+add,avg:round8(((p?.avg||0)*add+px*o.qty)/(o.qty+add)),sl,tp};
    s.balance=round8(s.balance-fee);s.fees+=fee;
    this.record(add?'加仓':'开仓',o.side,o.qty,px,null,o.why||'手动',fee);
    if(!s.auto)this.tell((o.side===1?'多':'空')+'单成交 · '+o.qty+' 手');
  }
  protect(b,onlyOpen=false,limitEntry=false){
    const s=this.s,p=s.pos;
    if(!p)return false;
    const {side:q,sl,tp}=p,lo=q===1?b.l:b.h,hi=q===1?b.h:b.l;
    let why='',px;
    if(sl!=null&&q*(b.o-sl)<=0&&!limitEntry){why='止损';px=this.slipped(b.o,-q)}
    else if(tp!=null&&q*(b.o-tp)>=0&&!limitEntry){why='止盈';px=b.o}
    else if(!onlyOpen&&sl!=null&&q*(lo-sl)<=0){why='止损';px=this.slipped(sl,-q)}
    else if(!onlyOpen&&!limitEntry&&tp!=null&&q*(hi-tp)>=0){why='止盈';px=tp}
    if(!why)return false;
    this.close(px,p.qty,why);return true;
  }
  fill(b){
    const s=this.s;
    if(this.protect(b,true))return;
    const o=s.order;
    let intrabar=false;
    if(o){
      const {side,limit,qty}=o;
      let px=this.slipped(b.o,side);
      if(limit!=null){
        if((side===1?b.l>limit:b.h<limit)){this.protect(b);return}
        intrabar=side*(b.o-limit)>0;
        px=side===1?Math.min(limit,px):Math.max(limit,px);
      }
      s.order=null;
      if(o.close&&s.pos){
        this.close(px,qty,o.why||'手动');
        if(o.flip)this.open({...o,close:false,why:'反手'},px);
      }else if(!o.close)this.open(o,px);
    }
    this.protect(b,false,intrabar);
  }
  mark(){
    const s=this.s,eq=this.equity();
    s.peak=Math.max(s.peak,eq);s.dd=Math.max(s.dd,1-eq/s.peak);
    const last=s.curve.at(-1);
    if(last[0]===s.i)last[1]=round8(eq);
    else if(last[1]!==round8(eq)||this.tape.dayEnd(s.i))s.curve.push([s.i,round8(eq)]);
    if(s.curve.length>3500)s.curve=s.curve.filter((_,j,a)=>j%2===0||j===a.length-1);
  }
  finish(reason='结束训练'){
    const s=this.s;
    if(s.pos)this.close(this.slipped(this.price,-s.pos.side),s.pos.qty,reason);
    s.order=null;s.auto=null;s.ended=true;s.reason=reason;this.halt=true;this.mark()
  }
  advance(){
    const s=this.s,t=this.tape;
    if(s.ended||this.end)return false;
    const i=s.i+1;
    if(i>s.start&&t.gap(i)&&s.gapOK!==i){
      s.gapOK=i;s.order=null;s.auto=null;
      if(s.pos)this.close(this.slipped(this.price,-s.pos.side),s.pos.qty,'数据断档');
      this.mark();this.tell('历史数据中断，已平仓撤单。再次播放将跳至 '+iso(t.day(i)),true);return false;
    }
    if(t.roll(i)&&s.pos){this.close(this.slipped(this.price,-s.pos.side),s.pos.qty,'换月');s.order=null;this.mark()}
    s.i=i;const b=t.get(i);
    for(const f of Object.values(this.frames))f.push(b);
    this.fill(b);
    if(s.pos&&this.equity()<this.margin()*this.cfg.maint/100){
      this.close(this.slipped(b.c,-s.pos.side),s.pos.qty,'强平');s.auto=null;
    }
    if(this.end||s.balance<=0&&!s.pos)this.finish(this.end?(this.cfg.until?'到达结束日':'行情结束'):'资金耗尽');
    else if(t.roll(i+1)){
      if(s.pos)this.close(this.slipped(b.c,-s.pos.side),s.pos.qty,'换月');
      if(s.order){s.order=null;this.tell('合约切换，未成交委托已撤销',true)}
    }else if(s.auto)this.decide();
    this.mark();return true;
  }
  decide(){
    const s=this.s,a=s.auto;
    if(!a||s.order||s.ended)return;
    const f=this.frame(a.period),r=f.rows,j=r.length-1;
    if(j<1||!f.closed(j)||a.last===s.i)return;
    a.last=s.i;
    const [x,y,z,w]=study(a.ind,r,j),c=r[j].c,q=s.pos?.side;
    if(x==null||y==null)return;
    let target=0,exit=false;
    if(a.ind.kind==='DC'){
      if(z==null||w==null)return;
      const dir=a.rev?-1:1;
      target=(c>x?1:c<y?-1:0)*dir;
      exit=q===1?(a.rev?c>=z:c<w):(a.rev?c<=w:c>z);
    }else if(a.ind.kind==='BOLL'){
      target=c<x&&c>z?0:c>=x?-1:1;exit=q===1?c>=y:c<=y;
    }else{
      const [u,v]=study(a.ind,r,j-1);
      if(u==null||v==null)return;
      target=x>y&&u<=v?1:x<y&&u>=v?-1:0;
      exit=target===-q;
    }
    if(!(q&&exit||!q&&target))return;
    const risk={...a.risk};
    if(a.adr&&(!q||a.ind.kind==='EMA')){
      const daily=this.frame(1440);
      let n=daily.rows.length;
      if(!daily.closed(n-1))n--;
      if(n<20)return;
      const adr=daily.rows.slice(n-20,n).reduce((sum,b)=>sum+b.h-b.l,0)/20;
      risk.sl=Math.max(1,Math.ceil(adr*a.adr/this.m.tick-1e-8));
    }
    if(q&&exit)this.submit({side:-q,close:true,qty:s.pos.qty,flip:a.ind.kind==='EMA',why:'策略离场',...risk});
    else if(!q&&target)this.submit({side:target,qty:a.qty,why:'策略入场',...risk});
  }
}

