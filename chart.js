'use strict';
const UP='#2dd3a3',DOWN='#ff6b81',FAINT='#8797ae',GRID='#202937';
const colors={DC:['#7c97ff','#7c97ff','#ffe34c','#ffe34c'],BOLL:['#b992ff','#cfb6ff','#b992ff'],EMA:['#f9b85b','#75b3ff','#c692f5','#ee8495'],MA:['#83d5ff','#e3a0fb','#ecad5c','#5cc6c4'],ATR:['#f7bd74'],RSI:['#c39bff']};
const mono='ui-monospace, "SFMono-Regular", Menlo, monospace';
const smallVol=n=>n>=1e6?(n/1e6).toFixed(2)+'M':n>=1e3?(n/1e3).toFixed(1)+'K':String(n);
const precision=x=>(String(x).split('.')[1]||'').length;
const priceText=x=>x==null?'—':num(x,precision(game.m.tick));
const view={limit:108,offset:0,pointer:null,drag:null,raf:0};
function surface(el){
  const w=el.clientWidth,h=el.clientHeight,dpr=window.devicePixelRatio||1;
  if(!w||!h)return [];
  if(el.width!==Math.round(w*dpr)||el.height!==Math.round(h*dpr)){el.width=Math.round(w*dpr);el.height=Math.round(h*dpr)}
  let ctx=el.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
  return [ctx,w,h];
}
function graph(el,values,large=false){
  const [ctx,w,h]=surface(el);if(!ctx)return;
  let lo=Math.min(...values),hi=Math.max(...values),q=values.at(-1)>=values[0]?UP:DOWN;
  if(hi===lo){hi++;lo--;q='#8099ff'}
  const left=large?83:0,right=large?10:0,top=large?14:4,
    xx=j=>left+(w-left-right)*j/(values.length-1||1),yy=v=>top+(hi-v)/(hi-lo)*(h-2*top);
  if(large){
    ctx.fillStyle=FAINT;ctx.font='11px '+mono;
    for(let i=0;i<3;i++){const v=lo+(hi-lo)*i/2;ctx.fillText(num(v,0),3,yy(v)+4);ctx.fillStyle=GRID;ctx.fillRect(left,yy(v),w-left,1);ctx.fillStyle=FAINT}
  }
  const gr=ctx.createLinearGradient(0,0,0,h);gr.addColorStop(0,q+'40');gr.addColorStop(1,q+'02');
  ctx.beginPath();values.forEach((v,i)=>ctx.lineTo(xx(i),yy(v)));
  if(values.length===1)ctx.lineTo(w-right,yy(values[0]));
  ctx.lineWidth=large?1.8:1.3;ctx.strokeStyle=q;ctx.stroke();
  ctx.lineTo(w-right,h);ctx.lineTo(left,h);ctx.closePath();ctx.fillStyle=gr;ctx.fill();
}
function studyValues(s,f,start,end){
  const out=[],daily=s.daily&&f.period!==1440?game.frame(1440):null;
  let j=daily?daily.rows.length-1:0,old=null,v;
  if(daily)while(j>=0&&daily.rows[j].i>f.rows[start].i)j--;
  for(let i=start;i<=end;i++){
    if(daily){
      while(j+1<daily.rows.length&&daily.rows[j+1].i<=f.rows[i].i)j++;
      let ix=j>=0&&!daily.closed(j)?j-1:j;
      if(ix!==old){v=study(s,daily.rows,ix);old=ix}
      out.push(v);
    }else out.push(study(s,f.rows,i));
  }
  return out;
}
function invalidate(){
  if(!view.raf)view.raf=requestAnimationFrame(()=>{view.raf=0;draw()});
}
function draw(){
  if(!game)return;
  const [g,W,H]=surface($('chart'));if(!g)return;
  const s=game.s,f=game.frame(period),r=f.rows;
  const axis=W<530?68:85,L=12,R=W-axis,T=12,B=H-28,priceBottom=Math.round(B*.785),vtop=priceBottom+19;
  const rightSpace=W<500?2:5,n=Math.max(15,Math.min(view.limit,Math.floor((R-L)/2)));
  view.offset=clamp(view.offset,0,Math.max(0,r.length-n));
  $('jump').hidden=!view.offset;
  const end=r.length-1-view.offset,first=Math.max(0,end-n+1),a=r.slice(first,end+1);
  g.font='11px '+mono;g.textBaseline='middle';
  const text=(t,x,y,color=FAINT,align='left')=>{g.fillStyle=color;g.textAlign=align;g.fillText(tr(t),x,y)};
  const line=(x,y,x2,y2,col=GRID,width=1,dash=[])=>{
    g.beginPath();g.setLineDash(dash);g.moveTo(x,y);g.lineTo(x2,y2);g.lineWidth=width;g.strokeStyle=col;g.stroke();g.setLineDash([]);
  };
  if(!a.length){
    text('第一根行情尚未出现，按播放或单步开始',W/2,H/2,FAINT,'center');
    $('ohlc').textContent='尚无历史报价';$('lines').innerHTML='';return;
  }
  const dx=(R-L)/(n+rightSpace),x=i=>R-(a.length-i+rightSpace-.5)*dx;
  view.dx=dx;
  const out=inds.map(k=>studyValues(k,f,first,end));
  let low=Math.min(...a.map(b=>b.l)),high=Math.max(...a.map(b=>b.h)),vmax=Math.max(...a.map(b=>b.v),1);
  for(let k=0;k<inds.length;k++)if(!['ATR','RSI'].includes(inds[k].kind)){
    for(const vals of out[k])for(let val of vals)if(val!=null){low=Math.min(low,val);high=Math.max(high,val)}
  }
  let span=Math.max(game.m.tick*6,high-low);
  high+=span*.1;low-=span*.09;span=high-low;
  const y=v=>T+(high-v)/span*(priceBottom-T);
  const tick=game.m.tick,raw=span/Math.max(3,Math.floor((priceBottom-T)/47))/tick,pow=10**Math.floor(Math.log10(raw)),interval=Math.max(tick,([1,2,2.5,5,10].find(v=>v*pow>=raw)||10)*pow*tick);
  for(let val=Math.ceil(low/interval)*interval;val<=high;val+=interval){
    const h=Math.round(y(val))+.5;
    line(L,h,R,h);text(priceText(val),W-10,h,FAINT,'right');
  }
  const stamp=(b,full=false)=>{
    if(blind)return f.period===1440?'#'+(b.i-s.start+1):shortTime(b.t);
    return f.period===1440?iso(b.d).slice(full?0:2):minuteDate(b.t).slice(5)+' '+shortTime(b.t);
  };
  let lastLabel=-200;
  for(let i=0;i<a.length;i++){
    const b=a[i],day=i>0&&b.d!==a[i-1].d,xx=x(i);
    if(day&&period!==1440)line(xx-dx/2,T,xx-dx/2,B,'#465166',1,[3,5]);
    if(xx-lastLabel>(W<520?78:105)&&xx>=38&&xx<=R-20){
      line(xx,T,xx,B,'#1a2330');
      const lab=period===1440?stamp(b):(!blind&&(!i||a[Math.max(0,i-Math.floor(90/dx))].d!==b.d)?minuteDate(b.t).slice(5):shortTime(b.t));
      text(lab,xx,B+15,FAINT,'center');lastLabel=xx;
    }
  }
  line(L,priceBottom+8,R,priceBottom+8);text('VOL',L+2,vtop+3);text(smallVol(vmax),W-10,vtop+5,FAINT,'right');
  g.save();g.beginPath();g.rect(L,T-7,R-L,priceBottom-T+12);g.clip();
  inds.forEach((ind,k)=>{
    if(['ATR','RSI'].includes(ind.kind))return;
    const vals=out[k],palette=colors[ind.kind];
    const count=ind.kind==='DC'?4:ind.kind==='BOLL'?3:ind.a.length;
    if(['BOLL','DC'].includes(ind.kind)){
      const idx=ind.kind==='DC'?1:2;
      const path=vals.map((v,i)=>[x(i),v]).filter(v=>v[1][0]!=null&&v[1][idx]!=null);
      if(path.length){
        g.fillStyle=palette[0]+'11';g.beginPath();
        path.forEach(([xx,v])=>g.lineTo(xx,y(v[0])));
        path.reverse().forEach(([xx,v])=>g.lineTo(xx,y(v[idx])));
        g.closePath();g.fill();
      }
    }
    for(let v=0;v<count;v++){
      g.beginPath();g.lineWidth=1.35;g.strokeStyle=palette[v];if(ind.kind==='DC'&&v>=2){g.lineWidth=2.8;g.setLineDash([10,5]);g.shadowColor="#000";g.shadowBlur=3}
      let prev=null;
      vals.forEach((val,i)=>{if(val[v]!=null){
        if(prev!=null&&ind.kind==='DC')g.lineTo(x(i),y(prev));
        g.lineTo(x(i),y(val[v]));prev=val[v];
      }});
      g.stroke();g.shadowBlur=0;g.setLineDash([]);
    }
  });
  g.restore();
  const body=Math.max(1,Math.floor(dx*.7));
  for(let i=0;i<a.length;i++){
    const b=a[i],col=b.c>=b.o?UP:DOWN,xx=x(i);
    line(xx,y(b.h),xx,y(b.l),col,1.05);
    g.fillStyle=col;g.fillRect(xx-body/2,y(Math.max(b.o,b.c)),body,Math.max(1,Math.abs(y(b.o)-y(b.c))));
    g.fillStyle=col+'66';g.fillRect(xx-body/2,B,body,-Math.max(1,b.v/vmax*(B-vtop-2)));
    if(b.start===s.start||b.start<s.start&&b.i>=s.start){line(xx-dx/2,T,xx-dx/2,B,'#7185db',1,[4,4]);if(xx<R-30)text('起点',xx+3,T+2,'#97aaff')}
    if(game.tape.roll(b.start)&&i>0){line(xx-dx/2,T,xx-dx/2,B,'#b08a56',1,[2,3]);text('换',xx,T+3,'#efb568','center')}
  }
  const p=s.pos;
  function level(v,lab,col){
    if(v==null||v<low||v>high)return;
    let h=y(v);
    line(L,h,R,h,col,1,[4,4]);
    g.fillStyle=col;g.fillRect(R+2,h-9,axis-4,18);
    text(priceText(v),W-8,h+1,'#07101b','right');
    if(lab){g.fillStyle='#111722';g.fillRect(L,h-9,39,18);text(lab,L+4,h,col)}
  }
  if(!view.offset){
    if(p){level(p.avg,'成本','#91abff');level(p.sl,'止损',DOWN);level(p.tp,'止盈',UP)}
    if(s.order?.limit!=null)level(s.order.limit,'委托','#e7b975');
    let last=a.at(-1);level(last.c,'',last.c>=last.o?UP:DOWN);
  }
  for(let j=s.events.length-1;j>=0;j--){
    const e=s.events[j];if(e.i<a[0].start)break;
    const i=a.findIndex(b=>b.start<=e.i&&b.i>=e.i);if(i<0)continue;
    const up=(e.type==='平仓'?-1:1)*e.side>0,xx=x(i),yy=up?y(a[i].l)+5:y(a[i].h)-5,d=up?1:-1;
    g.fillStyle=e.type==='平仓'?'#f5c364':up?UP:DOWN;g.beginPath();g.moveTo(xx,yy);g.lineTo(xx-5,yy+8*d);g.lineTo(xx+5,yy+8*d);g.fill();
  }
  let idx=a.length-1;
  if(view.pointer&&!view.drag){
    const {px,py}=view.pointer;idx=clamp(Math.round((px-x(0))/dx),0,a.length-1);
    const xx=x(idx),v=game.tick(high-(py-T)/(priceBottom-T)*span);
    line(xx,T,xx,B,'#78899f',1,[3,3]);let tx=clamp(xx,67,R-63);
    g.fillStyle='#344059';g.fillRect(tx-57,B+3,114,22);text(stamp(a[idx],true),tx,B+15,'white','center');
    if(py<=priceBottom){line(L,py,R,py,'#7787a1',1,[4,4]);g.fillStyle='#344059';g.fillRect(R,py-10,axis,20);text(priceText(v),W-7,py,'white','right')}
  }
  const b=a[idx],val=b.c>=b.o?UP:DOWN;
  $('ohlc').innerHTML='<span>'+stamp(b,true)+'</span>'+[['开',b.o],['高',b.h],['低',b.l],['收',b.c],['量',b.v]].map(([k,v])=>'<span>'+k+' <b style="color:'+val+'">'+(k==='量'?smallVol(v):priceText(v))+'</b></span>').join('');
  $('lines').innerHTML=inds.map((ind,k)=>'<button class="'+(ind.kind==='DC'?'channel':'')+'" data-study="'+k+'" title="编辑指标"><span style="color:'+colors[ind.kind][0]+'">'+indicatorName(ind)+'</span> '+out[k][idx].map((v,j)=>'<span style="color:'+colors[ind.kind][j]+'">'+(ind.kind==='DC'?(j===0?'入场 ↑ ':j===2?'退出 ↑ ':'↓ '):'')+(v==null?'—':ind.kind==='RSI'?num(v,1):priceText(v))+'</span>').join(' ')+'</button>').join('');
}
function zoom(factor){
  view.limit=clamp(Math.round(view.limit*factor),20,420);invalidate();
}
function initChart(){
  const el=$('chart');view.limit=innerWidth<620?49:108;
  new ResizeObserver(()=>{invalidate();if(game)graph($('spark'),game.s.curve.map(x=>x[1]))}).observe(el);
  el.onwheel=e=>{e.preventDefault();zoom(e.deltaY>0?1.15:.87)};
  el.onpointerdown=e=>{view.drag={start:e.clientX,offset:view.offset};el.setPointerCapture(e.pointerId)};
  el.onpointermove=e=>{
    const box=el.getBoundingClientRect();view.pointer={px:e.clientX-box.left,py:e.clientY-box.top};
    if(view.drag&&view.dx)view.offset=Math.max(0,view.drag.offset+Math.round((e.clientX-view.drag.start)/view.dx));
    invalidate();
  };
  el.onpointerup=el.onpointercancel=()=>{view.drag=null;invalidate()};
  el.onpointerleave=()=>{view.pointer=null;invalidate()};
  el.ondblclick=$('home').onclick=$('jump').onclick=()=>{view.offset=0;view.pointer=null;invalidate()};
  $('zoomIn').onclick=()=>zoom(.8);$('zoomOut').onclick=()=>zoom(1.25);
  $('expand').onclick=()=>document.body.classList.toggle('focus');
}
