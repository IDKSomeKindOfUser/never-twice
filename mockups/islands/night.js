import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { T, pi, v, frame, mat, felt, wood, oak, walnut, brass, ivory, group, put, shade,
  mesh, box, ball, cyl, disk, ring, cord, cut, sew, word, doll, reach } from './common.js';

const butter = felt('#ffcb54'), cream = felt('#fff5d5'), plum = felt('#753e66');
const sky = felt('#7baee7'), blue = felt('#31528f'), navy = felt('#1a2149');
const coral = felt('#e95442'), sea = felt('#36aeaa'), berry = felt('#ac3356');
const maple = wood('#fff0cf'), keycap = wood('#6b4632'), table = wood('#8f5a3c');
const slate = mat('#1f2a38',0.96), rust = felt('#c9614a'), moss = felt('#5f9a86');
const ink = mat('#201722'), dark = wood('#633837');

// Приглушённые строки кода: яркими остаются только жуки.
const chalk = ['#6fa79b','#8ba6c4','#b0707c','#5a7196','#c3b48f'].map(c=>felt(c));

function star(p,x,y,z,r,m) {
  const g = group(p,x,y,z);
  const a = Array.from({length:10},(_,i)=>{
    const t = i*pi/5, k = r*(i%2?0.469:1);
    return [k*Math.sin(t),k*Math.cos(t)];
  });
  cut(g,m,a,0.041,0.017);
  if (r>0.22) sew(g,ivory,a.map(([u,b])=>[u*0.733,b*0.733,0.058]),0.012,0.087,true);
  return g;
}
function skyWall(scene,phone) {
  const g = group(scene,phone?6.426:9.406,phone?10.73:6.822,-3.676);
  g.rotation.z=-0.242;
  const arc=[];
  for(let i=0;i<=46;i++) {
    const t=0.364*pi+1.272*pi*i/46;
    arc.push([Math.cos(t),Math.sin(t)]);
  }
  for(let i=1;i<40;i++) {
    const t=i/40;
    arc.push([0.414-0.779*Math.sin(t*pi),-0.91*Math.cos(t*pi)]);
  }
  cut(g,butter,arc,0.158,0.046);
  sew(g,ivory,arc.map(([x,y])=>[x,y,0.204]),0.014,0.118,true,0.064);
  const stars=phone?[[0.71,11.994,0.242],[4.92,9.76,0.163],[7.395,11.149,0.203],[0.538,8.398,0.247]]:
    [[0.639,6.081,0.3],[1.68,5.125,0.167],[6.58,5.451,0.214],[10.913,7.28,0.261],
      [10.456,5.867,0.133],[4.642,4.562,0.247],[7.988,7.743,0.139]];
  for(const [x,y,r] of stars) star(scene,x,y,-3.746,r,butter).rotation.z=x*0.475;
}
function bug(screen,x,y,angle,m) {
  const g=group(screen,x,y,0.27);
  g.scale.setScalar(0.94);
  g.rotation.z=angle;
  for (const s of [-1,1]) {
    for(let i=-1;i<=1;i++) {
      cord(g,brass,[[s*0.235,i*0.208,0.059],[s*0.413,i*0.302,0.117],
        [s*0.53,i*0.398,-0.006]],0.032);
      ball(g,dark,s*0.53,i*0.398,-0.009,0.059);
    }
    cord(g,brass,[[s*0.097,0.464,0.146],[s*0.199,0.67,0.168],[s*0.309,0.724,0.153]],0.022);
    ball(g,oak,s*0.309,0.724,0.153,0.059);
  }
  ball(g,walnut,0,-0.079,0.081,0.404,0.489,0.151);
  ball(g,dark,0,0.36,0.124,0.314,0.271,0.19);
  for (const s of [-1,1]) {
    const wing = group(g,0.205*s,-0.118,0.156);
    wing.rotation.z=s*0.107;
    ball(wing,m,0,0,0,0.184,0.407,0.139);
    for(const y of [-0.143,0.135]) {
      disk(wing,brass,0,y,0.131,0.077,0.041);
      for(const q of [-1,1]) disk(wing,ink,q*0.026,y,0.155,0.011,0.008);
    }
    disk(g,ivory,0.122*s,0.418,0.308,0.097,0.055);
    disk(g,ink,0.113*s,0.43,0.344,0.057,0.034);
    disk(g,ivory,0.113*s-0.014,0.451,0.364,0.016,0.008);
  }
}
// Набивная деталь: мягкие края и едва заметные вмятины ручной работы.
function pad(p,m,x,y,z,w,h,d,r,lump) {
  const o = box(p,m,x,y,z,w,h,d,r);
  if (!lump) return o;
  const geo = new RoundedBoxGeometry(w,h,d,10,r), {position:a,normal:n,uv} = geo.attributes;
  for(let i=0;i<a.count;i++) {
    const [q,t,c]=[a.getX(i),a.getY(i),a.getZ(i)], l=lump*(Math.sin(q*2.3+t*1.7)+Math.sin(t*3.1-c*2.2+q));
    a.setXYZ(i,q+n.getX(i)*l,t+n.getY(i)*l,c+n.getZ(i)*l);
    uv.setXY(i,q*0.6,(Math.abs(n.getY(i))>0.7?c:t)*0.6);
  }
  o.geometry = geo;
  return o;
}
// Набитая подушечка с круглыми углами: контур лежит в плоскости x, y.
function cushion(p,m,x,y,z,w,h,corner,puff,flat=0.06) {
  const s = new T.Shape(), a = w/2-puff, b = h/2-puff, c = corner;
  s.absarc(a-c,b-c,c,0,pi/2); s.absarc(c-a,b-c,c,pi/2,pi); s.absarc(c-a,c-b,c,pi,pi*1.5); s.absarc(a-c,c-b,c,pi*1.5,pi*2);
  const geo = new T.ExtrudeGeometry(s,{depth:flat,bevelSize:puff,bevelThickness:puff,bevelSegments:10,curveSegments:14});
  // Волокна идут вдоль длинной стороны, без стыков на видимой части.
  const {position:q,uv} = geo.attributes;
  for(let i=0;i<q.count;i++) uv.setXY(i,0.5+q.getY(i)*0.16,0.5+q.getX(i)*0.16);
  return mesh(p,geo,m,x,y,z-flat/2);
}
function laptop(world,phone) {
  // Ноутбук на столике, чуть шире изголовья кровати.
  const k = phone?0.74:0.68, top = phone?4.3:1.45, w = phone?5.3:4.75;
  const place = v(phone?4.391:7.55,top,phone?-1.944:-1.2);
  for(const a of [-1,1]) for(const b of [0.26,1.86])
    box(world,walnut,place.x+a*(w/2-0.33),top/2,place.z+b,0.218,top,0.235);
  box(world,table,place.x,top-0.14,place.z+0.96,w,0.28,2.35,0.12);
  box(world,walnut,place.x,top-0.37,place.z+1.9,w-0.9,0.24,0.15);
  if (!phone) shade(world,place.x,place.z+1.1,w*1.35,3.7,0.55);
  const base = group(world,place.x,place.y,place.z+0.62);
  base.scale.setScalar(k);
  // Деревянный игрушечный ноутбук: тонкие дощечки, экран — грифельная доска, латунные петли.
  const deck = group(base,0,0.27,0.62);
  deck.rotation.x = 0.26;
  cushion(deck,maple,0,0,0,5.7,2.7,0.3,0.05,0.2).rotation.x=-pi/2;
  for(let i=0;i<4;i++) {
    const row = i<3 ? Array(11-i%2).fill(0.4) : [0.4,0.4,0.4,1.95,0.4,0.4,0.4];
    let at = -(row.reduce((q,l)=>q+l+0.065,0)-0.065)/2;
    row.forEach((l,j)=>{
      const m = i===0&&j===0 ? rust : i===2&&j===10 ? moss : keycap;
      pad(deck,m,at+l/2,0.2,-0.72+i*0.36,l,0.15,0.27,0.06,0);
      at += l+0.065;
    });
  }
  pad(deck,walnut,0,0.145,0.98,1.35,0.04,0.42,0.019,0);
  const lid = group(base,0,0.74,-0.8);
  lid.rotation.x = -0.12;
  const screen = group(lid,0,2.1,0);
  cushion(screen,maple,0,0,0,5.7,4.1,0.36,0.05,0.16);
  cushion(screen,walnut,0,0.05,0.12,5.16,3.52,0.24,0.025,0.02);
  cushion(screen,slate,0,0.05,0.14,5.04,3.4,0.2,0.02,0.02);
  disk(screen,walnut,0,1.93,0.135,0.05,0.02);
  // Петля: две пластины с винтами и валик между ними.
  for(const s of [-1,1]) {
    const hinge = group(lid,s*1.75,0.02,0.15);
    box(hinge,brass,0,0.13,0,0.72,0.2,0.05,0.02);
    cyl(hinge,brass,0,0,0.03,0.062,0.76).rotation.z=pi/2;
    for(const q of [-1,1]) disk(hinge,walnut,q*0.22,0.14,0.03,0.03,0.012);
  }
  const rows = [
    [0,[0.65,0.88,0.44,0.57]],[0.32,[0.47,1.076,0.44]],
    [0.64,[0.687,0.416,1.09,0.303]],[0.32,[0.432,0.754]],
    [0,[0.702,0.916,0.572,0.77,0.721]],[0.32,[0.843,0.753,0.513,0.66]],
    [0.64,[0.795,0.461,1.463]],[0.32,[0.45,0.717,0.682]],
    [0,[0.51,0.766,1.005,0.47]],
  ];
  rows.forEach(([indent,lengths],i)=>{
    let a=-2.12+indent*0.8;
    lengths.forEach((l,j)=>{
      const b=1.4-i*0.345;
      const color=chalk[(i+j)%5];
      l*=0.83;
      pad(screen,color,a+l/2,b,0.2,l,0.13,0.07,0.044,0);
      sew(screen,cream,[[a+0.05,b,0.238],[a+l-0.05,b,0.238]],0.009,0.083);
      a+=l+0.13;
    });
  });
  bug(screen,1.6,0.86,-0.476,sea);
  bug(screen,1.05,-0.86,0.865,butter);
  const hit = phone?[-0.75,-0.25]:[-0.95,0.25];
  bug(screen,...hit,0.35,coral);
  world.updateMatrixWorld(true);
  return screen.localToWorld(v(...hit,0.27));
}

function quilt(bed) {
  const palette = [berry,butter,blue,coral,sea,sky,cream,plum];
  const pattern=[[2,6,3,1,7,5],[1,4,7,5,3,2],[3,5,1,4,6,7],[7,6,2,3,5,1]];
  // Сетка лоскутов огибает край матраса.
  const path = new T.CatmullRomCurve3([
    v(0,1.921,1.427),v(0,1.844,1.765),v(0,1.681,2.306),v(0,1.488,2.557),
    v(0,1.094,2.645),v(0,0.515,2.632),
  ]);
  const point = (a,b,lift=0)=>{
    const x=(a-3)*0.666, t=b/4, p=path.getPointAt(t), dir=path.getTangentAt(t);
    const l=lift+0.065*Math.cos(x*5+t*2)+0.089*Math.sin(pi*(a%1))*Math.sin(pi*(b%1));
    return v(x,p.y+dir.z*l-0.08*x*x*(1-t),p.z-dir.y*l+0.065*Math.cos(x*6));
  };
  const chain=(a,b,u,w,count=20)=>Array.from({length:count+1},(_,i)=>point(a+u*i/count,b+w*i/count,0.012).toArray());
  for(let j=0;j<4;j++) for(let i=0;i<6;i++) {
    const geo=new T.PlaneGeometry(1,1,14,14);
    for(let k=0;k<225;k++)
      geo.attributes.position.setXYZ(k,...point(i+k%15/14,j+Math.floor(k/15)/14).toArray());
    geo.computeVertexNormals();
    const m=palette[pattern[j][i]].clone();
    m.side=T.DoubleSide;
    mesh(bed,geo,m);
    const seam = [...chain(i+0.067,j+0.064,0.864,0),...chain(i+0.931,j+0.064,0,0.869),
      ...chain(i+0.931,j+0.933,-0.864,0),...chain(i+0.067,j+0.933,0,-0.869)];
    sew(bed,ivory,seam,0.008,0.078,true);
  }
  cord(bed,cream,chain(0,0,6,0,84),0.103);
  cord(bed,berry,chain(0,4,6,0,84),0.055);
  for(const i of [0,6]) cord(bed,berry,chain(i,0,0,4,48),0.057);
}

function bedstead(scene,phone) {
  const x=phone?2.846:2.748, z=phone?3.244:0.139;
  const g=group(scene,x,0,z);
  shade(g,0,0.651,6.602,5.981,0.501);
  for(const s of [-1,1]) for(const k of [-1,1]) {
    const h=k>0?1.574:3.37;
    const a=2.081*s,b=k>0?2.26:-1.187;
    cyl(g,walnut,a,h/2,b,0.135,h);
    ball(g,oak,a,h,b,0.209);
    for(const y of [0.297,h-0.241]) ring(g,brass,a,y,b,0.147,0.027,true);
  }
  box(g,oak,0,0.651,0.53,4.285,0.494,3.682,0.16);
  box(g,cream,0,1.041,0.555,4.038,0.291,3.73,0.144);
  box(g,walnut,0,1.943,-1.181,4.165,1.997,0.181);
  box(g,oak,0,2.965,-1.181,4.282,0.205,0.292,0.097);
  box(g,sky,0,2.214,-0.905,3.864,1.885,0.365,0.181);
  sew(g,cream,[[-1.73,1.469,-0.719],[-1.73,2.961,-0.719],[1.73,2.961,-0.719],[1.73,1.469,-0.719]],
    0.018,0.126,true);
  quilt(g);
  const hero=doll(scene,phone,x,1.175,z+(phone?1.022:0.823),1.624,0.262,phone?0.342:0.133);
  hero.stand.visible=false;
  hero.body.position.y=0;
  hero.blink().update(0.083);
  reach(hero.arms.right,x-1.355,1.956,z+1.665);
  const grip=v(x+1.805,2.368,z+1.616);
  reach(hero.arms.left,...grip.toArray());
  return grip;
}
function torch(scene,grip,target) {
  const axis=target.clone().sub(grip).normalize();
  const g=group(scene,...grip.toArray());
  g.quaternion.setFromUnitVectors(v(0,1,0),axis);
  cyl(g,coral,0,0.084,0,0.149,0.955);
  cyl(g,brass,0,-0.373,0,0.164,0.115);
  cyl(g,walnut,0,0.515,0,0.159,0.254,0.274);
  cyl(g,brass,0,0.728,0,0.284,0.178);
  cyl(g,mat('#fff5b8'),0,0.839,0,0.227,0.043);
  const length=grip.distanceTo(target)-0.861;
  const light=put(g,new T.SpotLight('#ffce72',length*length*6.6,0,Math.atan(1.038/length),0.583),0,0.861,0);
  put(scene,light.target,...target.toArray());
  put(g,new T.PointLight('#ffb655',1.45,2.474),0,0.887,0);
  // Полупрозрачные слои дают мягкий край светового конуса.
  for(let i=0;i<9;i++) {
    const haze=new T.MeshBasicMaterial({color:'#ffdc8a',opacity:0.037,transparent:true,
      depthWrite:false,side:T.FrontSide,toneMapped:false});
    cyl(g,haze,0,0.859+length/2,0,0.184,length,0.442+i*0.076).castShadow=false;
  }
}
frame('Night','#262a5e',(scene,phone)=>{
  skyWall(scene,phone);
  word(scene,'Night',cream,phone?2.783:4.372,phone?10.942:6.826,-3.616,phone?4.913:6.856,2.526,mat('#353377'));
  const target=laptop(scene,phone);
  torch(scene,bedstead(scene,phone),target);
});
