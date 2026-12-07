import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildFloorMap, findPath } from '../../src/sim/map.ts';
import { STAGES, STAGE_FLOOR } from '../../src/data/saga.ts';
import { ARENA_ATLASES } from '../../src/client/arena-atlas.ts';
import { ARENA_ART_SETTINGS } from '../../src/client/arena-art-data.ts';
const stage=Number(process.argv[2]);
const stageInfo=STAGES[stage];
const settings=ARENA_ART_SETTINGS[stage];
if(!stageInfo||!settings)throw Error('Unknown arena '+stage);
const place=stageInfo.place;
const measureArt=process.argv.includes('art-metrics');
const frontMode=process.argv.includes('front');
const atlas=ARENA_ATLASES[settings.kit];
const artSample=measureArt ? {kit:settings.kit,flat:Object.entries(atlas.ARENA_SPRITES).filter(([key,v])=>v[4]===0&&!key.startsWith('wall_')).map(([key])=>key)} : undefined;
const prefix=stage===7?'7편-공통-'+place:stage+'편-'+place;
const temp=mkdtempSync(join(tmpdir(),'legend-cave7-proof-')), dir=process.env.LEGEND_ARENA_PROOF_DIR??join(process.cwd(),'증거','화면');
mkdirSync(dir,{recursive:true});
writeFileSync(join(temp,'profiles.json'),JSON.stringify({'퇴마사/blade':{level:40,exp:0,statPoints:0,base:{might:90,vigor:190,mind:8,agility:65},gold:0,equip:{},bag:[],cleared:6,tree:{}}}));
const game=spawn(process.execPath,['--import', 'data:text/javascript,' + encodeURIComponent('const now=Date.now;Date.now=()=>new Error().stack.split(\'\\n\')[2]?.includes(\'play-main.ts:\')?440292:now()'), 'src/play-main.ts','--all-stages'],{env:{...process.env,PORT:'8082',LEGEND_SAVES:join(temp,'profiles.json')},stdio:'inherit',windowsHide:true});
const exe=['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
const chrome=spawn(exe,['--headless=new','--remote-debugging-port=9382','--window-size=1600,900','--user-data-dir='+join(temp,'profile'),'--mute-audio','about:blank'],{stdio:'ignore',windowsHide:true});
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const poll=async(fn,sec=20)=>{const until=Date.now()+sec*1000;while(Date.now()<until){const val=await fn();if(val)return val;await delay(90);}throw Error('Timed out');};
let socket;
try {
  await poll(()=>fetch('http://127.0.0.1:8082/').then(x=>x.ok,()=>false));
  const tabs=await poll(()=>fetch('http://127.0.0.1:9382/json').then(x=>x.json(),()=>null));
  socket=new WebSocket(tabs.find(x=>x.type==='page').webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
  let id=0, world, seed, actor, pick=false, maxMonsters=0;
  const pending=new Map(), failures=[], assets=new Set(), points=[];
  socket.onmessage=({data})=>{
    const m=JSON.parse(data);
    if(m.id){pending.get(m.id)?.(m.result);pending.delete(m.id);}
    if(m.method==='Runtime.exceptionThrown')failures.push(m.params.exceptionDetails.exception?.description??m.params.exceptionDetails.text);
    if(m.method==='Network.responseReceived'&&m.params.response.url.includes('/'+settings.kit+'_')){
      if(m.params.response.status!==200)failures.push(m.params.response.url);
      assets.add(m.params.response.url.split('/').at(-1));
    }
    if(m.method==='Network.webSocketFrameReceived'){
      const v=JSON.parse(m.params.response.payloadData);
      if(v.t==='welcome'){seed=v.seed;actor=v.id;}
      if(v.t==='snap'){world=v.world;maxMonsters=Math.max(maxMonsters,world.monsters.length);}
    }
  };
  const send=(method,params={})=>new Promise(resolve=>{pending.set(++id,resolve);socket.send(JSON.stringify({id,method,params}));});
  const page=async(expression)=>(await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true})).result?.value;
  const get=()=>world?.players.find(x=>x.id===actor);
  const shot=async(name)=>{
    if (artSample) {
      const stats=await page('window.sampleArenaArt('+JSON.stringify(artSample)+')');
      console.log('ART_SAMPLE '+JSON.stringify({name,...stats}));
    }
    const result=await send('Page.captureScreenshot',{format:'png'});
    writeFileSync(join(dir,prefix+'-'+name+'.png'),Buffer.from(result.data,'base64'));
    const p=get();
    points.push({name,floor:world.floor,x:p.x,y:p.y,tick:world.tick});
    console.log(points.at(-1));
  };
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride',{width:1600,height:900,deviceScaleFactor:1,mobile:false});
  const driver=()=>{
    const request=window.requestAnimationFrame.bind(window);
    const clock=performance.now.bind(performance);
    performance.now=()=>window.frozenFront??clock();
    let last=0,fixed;
    window.samples=[];window.cpu=[];
    const draw=CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage=function(img,...args){
      if(window.noFront && img instanceof HTMLImageElement && /_wall_front_/.test(img.src))return;
      return draw.call(this,img,...args);
    };
    window.readFrontPixels=()=>new Promise(resolve=>request(()=>request(()=>{
      const c=document.querySelector('canvas');
      const w=260,h=195;
      const x=(c.width-w)/2,y=c.height/2-112;
      resolve(Array.from(c.getContext('2d').getImageData(x,y,w,h).data));
    })));

    window.sampleArenaArt=spec=>new Promise(resolve=>{
      const proto=CanvasRenderingContext2D.prototype;
      const raw=proto.drawImage;
      const sprites=[], landmarks=[];
      const keyRoot='/assets/env/'+spec.kit+'_';
      const flat=new Set(spec.flat);
      const gray=(array,i)=>.2126*array[i]+.7152*array[i+1]+.0722*array[i+2];
      proto.drawImage=function(img,...args){
        const src=img instanceof HTMLImageElement ? img.src : '';
        if(args.length!==4||!src.includes(keyRoot)||!src.endsWith('.png')||!this.canvas.isConnected)return raw.call(this,img,...args);
        const [x,y,w,h]=args;
        const key=src.split(keyRoot)[1].slice(0,-4);
        if(!flat.has(key)){
          if(!key.startsWith('wall_')&&x>=0&&y>=0&&x+w<=this.canvas.width&&y+h<=this.canvas.height)landmarks.push({key,x,y,width:w,height:h});
          return raw.call(this,img,...args);
        }
        const ax=Math.max(0,Math.floor(x)), ay=Math.max(0,Math.floor(y));
        const aw=Math.min(this.canvas.width-ax,Math.max(1,Math.ceil(w))), ah=Math.min(this.canvas.height-ay,Math.max(1,Math.ceil(h)));
        if(aw<4||ah<4)return raw.call(this,img,...args);
        const before=this.getImageData(ax,ay,aw,ah).data;
        raw.call(this,img,...args);
        const after=this.getImageData(ax,ay,aw,ah).data;
        let changed=0,strong=0,low=Infinity,high=-Infinity;
        for(let i=0;i<before.length;i+=4){
          const delta=Math.abs(gray(before,i)-gray(after,i));
          if(delta>=13)changed++;
          if(delta>=25){strong++;const u=(i>>>2)%aw;low=Math.min(low,u);high=Math.max(high,u);}
        }
        sprites.push({key,x,y,width:w,height:h,changed,strong,strongWidth:strong?high-low+1:0});
      };
      request(()=>{
        proto.drawImage=raw;
        resolve({sprites:sprites.filter(p=>p.strong>=10),candidateCount:sprites.length,landmarks});
      });
    });
    window.requestAnimationFrame=cb=>request(t=>{const start=performance.now();cb(window.frozenFront??t);if(window.bench&&last){samples.push(t-last);cpu.push(performance.now()-start)}last=t});
    const desc=Object.getOwnPropertyDescriptor(WebSocket.prototype,'onmessage');
    Object.defineProperty(WebSocket.prototype,'onmessage',{set(cb){desc.set.call(this,e=>{
      if(window.frontPoint){
        const msg=JSON.parse(e.data);
        if(msg.t==='snap' && (fixed||msg.world.monsters.length)){
          fixed??=structuredClone(msg.world.monsters[0]);
          if(window.frozenFront!==undefined)window.fixedWorld??=structuredClone(msg.world);
          else window.fixedWorld=undefined;
          if(window.fixedWorld)msg.world=structuredClone(window.fixedWorld);
          msg.events=[];
          msg.world.events=[];
          const p=msg.world.players[0];
          const [x,y,dir]=window.frontPoint;
          p.x=x;p.y=y;
          msg.world.monsters=Array.from({length:window.frontCount??9},(_,i)=>{
            const along=(i%7-3)*.73;
            const cross=.29+(i%3)*.15;
            const xx=dir===1?x+along:x-cross-(dir===2?(i%3)*.63:0);
            const yy=dir===0?y+along:dir===1?y-cross:y-.28-Math.floor(i/3)*.67;
            return {...fixed,id:10000+i,x:xx,y:yy};
          });
          return cb(new MessageEvent('message',{data:JSON.stringify(msg)}));
        }
      }
      if(window.bench){
        const msg=JSON.parse(e.data);
        if(msg.t==='snap' && msg.world.monsters.length){
          fixed??=structuredClone(msg.world.monsters[0]);
          const p=msg.world.players[0];[p.x,p.y]=window.benchPoint??[34.31,33.15];
          msg.world.monsters=Array.from({length:72},(_,i)=>({...fixed,id:10000+i,x:p.x+(i%12-5.5)*1.05,y:p.y+(Math.floor(i/12)-2.5)*1.35}));
          return cb(new MessageEvent('message',{data:JSON.stringify(msg)}));
        }
      }
      return cb(e);
    })}});
    const original=WebSocket.prototype.send;
    WebSocket.prototype.send=function(payload){
      if(typeof payload==='string'&&window.caveDrive){
        const msg=JSON.parse(payload);
        if(msg.t==='input'){
          [msg.mx,msg.my]=window.caveDrive;msg.skill=0;
          return original.call(this,JSON.stringify(msg));
        }
      }
      return original.call(this,payload);
    };
  };
  await send('Page.addScriptToEvaluateOnNewDocument',{source:'('+driver+')()'});
  await send('Page.navigate',{url:'http://localhost:8082/?auto=blade&demo&stage='+stage});
  await poll(()=>world?.floor===STAGE_FLOOR+stage&&assets.size>=6);
  await page('window.caveDrive=[0,0]');
  await delay(3900);
  if(frontMode){
    const map=buildFloorMap(seed,STAGE_FLOOR+stage);
    const n=map.w-.10-1,m=map.h-.10-1;
    const cases=[['남동벽',n,30.5,0],['남서벽',30.5,m,1],['아래모서리',n,m,2],['전경-페이드',31.5,map.h-2.08,1]];
    const base=''+stage+'편-';
    const write=async(name)=>{
      const r=await send('Page.captureScreenshot',{format:'png'});
      writeFileSync(join(dir,base+name+'.png'),Buffer.from(r.data,'base64'));
    };
    const compare=(a,b,i)=>Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]));
    await poll(()=>world.monsters.length>0);
    await delay(6900);
    for(const [name,x,y,dir] of cases){
      await page('window.frontPoint='+JSON.stringify([x,y,dir]));
      await delay(900);
      const stem=name==='전경-페이드'?place+'-'+name:'근접-'+name;
      await write(stem);
      await page('window.bench=true;window.samples=[];window.cpu=[]');
      await poll(async()=>await page('window.samples.length>=140'),55);
      const bench=await page("([samples,cpu].map(v=>{v.sort((a,b)=>a-b);return [v[v.length>>1],v[Math.floor(v.length*.95)]]}))");
      await page('window.bench=false;window.noFront=false;window.frontCount=9;window.frozenFront=performance.now()');
      const measure=async(walls,units)=>{
        await page('window.noFront='+(!walls)+';window.frontCount='+(units?9:0));
        await delay(200);
        return page('window.readFrontPixels()');
      };
      const lit=await measure(true,true), empty=await measure(true,false);
      const open=await measure(false,true), bare=await measure(false,false);
      let shown=0,total=0;
      for(let i=0;i<open.length;i+=4){
        const exposed=compare(open,bare,i);
        if(exposed<18)continue;
        total++;
        if(compare(lit,empty,i)>=exposed*.53)shown++;
      }
      console.log('FRONT_SAMPLE '+JSON.stringify({stage,name,x,y,units:9,visible:shown,total,share:total?shown/total:null,bench}));
      await page('window.noFront=false;window.frontCount=9;window.frozenFront=undefined');
    }
    if(failures.length)throw Error(failures.join('\n'));
  } else if(process.argv.includes('bench')){
    await poll(()=>world.monsters.length>0);
    await page('window.bench=true');
    await delay(3000);
    await page('window.samples=[];window.cpu=[]');
    await poll(async()=>await page('window.samples.length>=360'),60);
    console.log('BENCH '+stage+' '+await page("JSON.stringify([samples,cpu].map(v=>{v.sort((a,b)=>a-b);return [v.length,v[v.length>>1],v[Math.floor(v.length*.95)],v.reduce((a,b)=>a+b,0)/v.length]}))"));
    process.exitCode=0;
  } else {
  const map=buildFloorMap(seed,STAGE_FLOOR+stage);
  const choose=async(destination,sec=28)=>{
    let p=get();
    const route=findPath(map,p,destination);
    if(!route.length)throw Error('No walk path');
    await poll(async()=>{
      p=get();
      if(world.floor!==STAGE_FLOOR+stage||!p?.alive)throw Error('Left arena or died');
      const modal=await page("getComputedStyle(document.getElementById('levelup')).display!=='none'");
      if(modal&&!pick){await page("document.querySelector('#levelup .card')?.click()");pick=true;}
      if(!modal)pick=false;
      while(route.length&&Math.hypot(route[0].x-p.x,route[0].y-p.y)<(route.length===1?.16:.31))route.shift();
      if(!route.length){await page('window.caveDrive=[0,0]');return true;}
      const q=route[0];
      const dx=q.x-p.x,dy=q.y-p.y,d=Math.max(route.length===1?.83:.43,Math.hypot(dx,dy));
      await page('window.caveDrive='+JSON.stringify([dx/d,dy/d]));
      return false;
    },sec);
  };
  const claimed=new Set();
  const blockedTiles=Array.from({length:map.tiles.length},(_,i)=>({x:i%map.w+.5,y:Math.floor(i/map.w)+.5,i})).filter(q=>q.x>1&&q.y>1&&q.x<map.w-1&&q.y<map.h-1&&!map.tiles[q.i]);
  const markers=settings.clusters.filter(c=>c[3].some(([k])=>k!=='brazier'));
  const anchor=markers[0];
  let mark;
  if(anchor){
    let [mode,x,y]=anchor;
    if(mode==='spawn'){x+=map.spawn.x;y+=map.spawn.y;}
    if(mode!=='fixed'){
      const p=blockedTiles.filter(q=>!claimed.has(q.i)).sort((a,b)=>Math.hypot(a.x-x,a.y-y)-Math.hypot(b.x-x,b.y-y))[0];
      if(p) {claimed.add(p.i);x=p.x;y=p.y;}
    }
    const targets=[[Math.min(map.w-1.7,Math.max(1.7,x+1.4)),Math.min(map.h-1.7,Math.max(1.7,y+1.95))],[x-1.2,y+2],[x+1.2,y-2]];
    mark=targets.find(([px,py])=>map.tiles[Math.floor(py)*map.w+Math.floor(px)]===1);
  }
  const cuts=stage===7?[
    ['진입',34.31,33.15],['중앙-화로',34.31,33.15],['종유석과-균열',32.5,24.55],['북쪽-암벽',31.5,1.84],['전경-페이드',31.5,61.92]
  ]:[
    ['진입',34.31,33.15],['중앙',30.5,30.75],['원경',31.5,2.15],['전경-페이드',31.5,61.92],['랜드마크',...(mark??[28.5,2.6])]
  ];
  for(const [name,x,y] of cuts){
    const p=map.tiles[Math.floor(y)*map.w+Math.floor(x)]===1?{x,y}:{x:Math.floor(x)+.5,y:Math.floor(y)+1.5};
    await choose(p,90);
    await delay(name==='중앙'?2900:380);
    await shot(name);
  }
  if(failures.length)throw Error(failures.join('\n'));
  console.log(JSON.stringify({seed,points,assets:[...assets],maxMonsters,errors:failures},null,2));
  }
} finally {
  socket?.close();
  game.kill();
  chrome.kill();
}
