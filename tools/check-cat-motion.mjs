// Проверка каждого кадра движений кота: стол, рывки, скрутка, отрыв лап. node tools/check-cat-motion.mjs [сцена...]
import { chromium } from 'playwright-core'; import { pathToFileURL } from 'url'; import path from 'path'; import { execFileSync } from 'child_process'; import fs from 'fs';
const SC={
 walk:["c.cat.place(-6,0,0,1.57);c.cat.pose('stand');run(1);c.cat.walkTo(9,0);",3.2],
 turn:["c.cat.place(0,0,-3,3);c.cat.pose('stand');run(1);c.cat.walkTo(4,4);",4],
 back:["c.cat.place(0,0,3,0);c.cat.pose('stand');run(1);c.cat.walkTo(0,-4);",4.5],
 sit:["c.cat.place(0,0,0,1.57);c.cat.pose('stand');run(1);c.cat.pose('sit');",3],
 lie:["c.cat.place(0,0,0,1.57);c.cat.pose('stand');run(1);c.cat.pose('lie');",3],
 getup:["c.cat.place(0,0,0,1.57);c.cat.pose('lie');run(4);c.cat.walkTo(7,0);",3],
 situp:["c.cat.place(0,0,0,1.57);c.cat.pose('sit');run(4);c.cat.walkTo(7,0);",3],
 jump:["c.cat.place(-4,-9,-14,.2);c.cat.pose('stand');run(1);c.cat.jumpTo(-1.6,0,-5.2);",2.2],
 pet:["c.cat.place(0,0,0,.5);c.cat.pose('sit');run(4);c.cat.pet();",3],
 idle:["c.cat.place(0,0,0,.6);c.cat.pose('sit');run(5);",6],
 rest:["c.cat.place(0,0,0,.5);c.cat.pose('lie');run(12);c.cat.walkTo(6,2);",5],
 tap:["c.cat.place(0,0,0,1.57);c.cat.pose('stand');run(1);c.cat.tap(c.V(4.2,1,.4));",1.3],
};
const want=process.argv.slice(2);const names=want.length?want:Object.keys(SC);
const b=await chromium.launch({channel:'chrome',args:['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist']});
await Promise.all([0,1,2].map(async g=>{
 const p=await b.newPage({viewport:{width:640,height:420}});p.on('pageerror',e=>console.log('ERR',e.message));
 await p.goto(pathToFileURL(path.resolve('mockups/cat.html')).href+'?debug');await p.waitForSelector('.ready');await p.evaluate(()=>document.querySelector('nav').style.display='none');
 for(let i=g;i<names.length;i+=3){const n=names[i],[init,dur]=SC[n],K=0;
  const r=await p.evaluate(([init,dur,K,n])=>{const c=catPage,run=t=>{for(let i=0;i<t*60;i++)c.cat.update(1/60)};new Function('c','run',init)(c,run);
   const sk=c.cat.skin,bs=sk.skeleton.bones,A=sk.geometry.attributes,dom=[];for(let i=0;i<A.position.count;i++){let q=0;for(let k=1;k<4;k++)if(A.skinWeight.getComponent(i,k)>A.skinWeight.getComponent(i,q))q=k;dom.push(A.skinIndex.getComponent(i,q))}
   const LEG=[[23,24,25,26],[19,20,21,22],[11,12,13,14],[15,16,17,18]].map(l=>l.map(k=>bs.find(b=>b.name==='Bone.'+String(k).padStart(3,'0'))));
   const sink={},jerk={},when={};let hq=null,hv=null,acc=0;const hangs=[[],[],[],[]];let side=0,flip=0,prev=null,twist=0,air=0;window.shots=[];const N=Math.round(dur*60);
   for(let f=0;f<N;f++){if(n==='pet'&&f%18===9&&f<100)c.cat.pet();c.cat.update(1/60);c.cat.root.updateMatrixWorld(true);const S=c.cat.state;{const h=bs.find(b=>b.name==='Bone.004'),q=h.getWorldQuaternion(h.quaternion.clone());if(hq){const v=q.angleTo(hq)*60;if(hv!==null)acc=Math.max(acc,Math.abs(v-hv)*60);hv=v}hq=q}
    if(f%2===0){for(let i=0;i<dom.length;i++){const v=c.V(0,0,0).fromBufferAttribute(A.position,i);sk.applyBoneTransform(i,v);v.applyMatrix4(sk.matrixWorld);if(!S.jump&&v.y<-.03){const nm=bs[dom[i]].name;sink[nm]=Math.min(sink[nm]??0,v.y)}}}
    const q=bs.map(b=>b.quaternion.clone());if(prev)q.forEach((x,i)=>{const d=x.angleTo(prev[i])*60;if(d>(jerk[bs[i].name]??0)){jerk[bs[i].name]=d;when[bs[i].name]=f}});prev=q;
    for(const [li,l] of LEG.entries()){const w=l.map(b=>c.V(0,0,0).setFromMatrixPosition(b.matrixWorld)),inv=c.cat.root.matrixWorld.clone().invert(),L=w.map(v=>v.clone().applyMatrix4(inv));
      if(!S.jump&&!S.paw&&f>30&&L[3].y<.9){const y=L[3].y-[.33,.33,.27,.27][[0,1,0,1][li]?1:0];hangs[li].push(y)}const mid=li%2?2:1,t=(L[mid].y-L[0].y)/((L[3].y-L[0].y)||1);side=Math.max(side,Math.abs(L[mid].x-(L[0].x+(L[3].x-L[0].x)*t)));
      for(const b of l){const x=c.V(1,0,0).applyQuaternion(b.getWorldQuaternion(b.quaternion.clone())),rx=c.V(1,0,0).applyQuaternion(c.cat.root.quaternion);twist=Math.max(twist,x.angleTo(rx))}}
   }
   const top=(o,k)=>Object.entries(o).sort((a,b)=>Math.abs(b[1])-Math.abs(a[1])).slice(0,k).map(([a,b])=>a.replace('Bone','')+':'+b.toFixed(2)).join(' ');
   return {acc:acc.toFixed(0),sink:top(sink,5),jerk:top(jerk,4)+' кадр '+when[Object.entries(jerk).sort((a,b)=>b[1]-a[1])[0][0]],hang:hangs.map(a=>a.length?Math.min(...a).toFixed(2)+'/'+a.at(-1).toFixed(2):'-').join(' '),tail:[5,6,7,8,9,10].map(k=>{const b=bs.find(b=>b.name==='Bone.'+String(k).padStart(3,'0'));return c.V(0,0,0).setFromMatrixPosition(b.matrixWorld).y.toFixed(2)}).join(' '),side:side.toFixed(2),twist:(twist*57.3).toFixed(0)}},[init,dur,K,n]);
  const sink=Math.max(0,...[...r.sink.matchAll(/:-([\d.]+)/g)].map(m=>+m[1])),jerk=Math.max(0,...[...r.jerk.matchAll(/:([\d.]+)/g)].map(m=>+m[1])),end=Math.max(...r.hang.split(' ').map(x=>Math.abs(+x.split('/')[1]||0)));
  // сетка тела чуть мягче стола и прижимается шейдером, поэтому допуск 0,3 при росте кота 5
  for(const [what,v,max] of [['под столом',sink,.3],['рывок, рад/с',jerk,27],['скрутка, °',+r.twist,30],['колено вбок',+r.side,.25],['рывок головы, рад/с²',+r.acc,90],...(['sit','lie','tap','jump'].includes(n)?[['лапы на столе в конце',end,.08]]:[])]){const ok=v<=max;if(!ok)process.exitCode=1;console.log(ok?'ok  ':'FAIL',n+':',what,v,'не больше',max)}
 }}));
await b.close();
