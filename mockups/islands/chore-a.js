import { T, pi, v, frame, mat, felt, oak, walnut, brass, ivory, group, mesh, box, ball,
  disk, ring, cord, cut, shade, sew, word, doll, reach } from './common.js';

const rust = felt('#a8492f'), honey = felt('#ffbf37'), marine = felt('#17546a');
const paper = mat('#fff1cf'), red = felt('#db4230'), sage = felt('#509772');

// Общие детали четырёх натюрмортов. Координаты рук у героя мировые.
export function hand(stage, arm, x, y, z) {
  reach(arm, ...stage.localToWorld(v(x,y,z)).toArray());
}

export function listener(...args) {
  const hero = doll(...args);
  const phones = group(hero.head,0,0.699,-0.032);
  const wool = felt('#25263a'), leather = mat('#713728',0.61);
  const arch = Array.from({length:27},(_,i)=>{
    const t = i*pi/26;
    return [1.01*Math.cos(t),0.917*Math.sin(t),0];
  });
  cord(phones,wool,arch,0.098);
  cord(phones,brass,arch.map(([x,y])=>[x,y,0.091]),0.022);
  sew(phones,ivory,arch.slice(4,-4).map(([x,y])=>[x*1.052,y*1.052,0.082]),0.009,0.072);
  for (const s of [-1,1]) {
    const ear = group(phones,0.945*s,-0.036,0.064);
    ear.rotation.y=s*1.378;
    ball(ear,wool,0,0,0,0.344,0.38,0.148);
    disk(ear,leather,0,0,0.126,0.304,0.148);
    ring(ear,brass,0,0,0.184,0.286,0.023);
    disk(ear,marine,0,0,0.201,0.251,0.04);
    disk(ear,brass,0,0,0.232,0.104,0.032);
    box(ear,brass,0,0.313,0.095,0.133,0.172,0.082);
  }
  return hero;
}
export function print(p, text, x, y, z, width, size, color = '#362136', serif = false) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(144 * width / size);
  canvas.height = 196;
  const ctx = canvas.getContext('2d');
  ctx.font = serif ? 'bold 144px Georgia, serif' : 'bold 144px "Trebuchet MS", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = color;
  ctx.fillText(text, canvas.width/2, 145, canvas.width - 4);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  const material = new T.MeshBasicMaterial({map, transparent:true, depthWrite:false, toneMapped:false});
  const label = mesh(p,new T.PlaneGeometry(width,196*size/144),material,x,y,z);
  label.castShadow = label.receiveShadow = false;
  label.name = text;
}
export function hem(p, m, w, h, z, r = 0.015, step = 0.12) {
  const points = [];
  for (let i=0;i<4;i++) {
    const x = (i===0||i===3?1:-1)*(w/2-0.09), y = (i<2?1:-1)*(h/2-0.09);
    for (let j=0;j<=4;j++) {
      const t = (i+j/4)*pi/2;
      points.push([x+0.09*Math.cos(t),y+0.09*Math.sin(t),z]);
    }
  }
  sew(p,m,points,r,step,true);
}

// У общего шрифта нет заглавных C и F. Выкраиваем их под высоту остальных букв.
export function title(scene, phone, name, thread) {
  const chore = name==='Chore', w = chore?3.623:3.595, k = (phone?6.83:7.44)/w;
  const patch = group(scene,phone?4:5.3,phone?12.42:7.13,-3.62);
  const outline = chore ? new T.Shape().moveTo(0.847,0.458)
    .bezierCurveTo(0.813,0.673,0.661,0.755,0.449,0.755)
    .bezierCurveTo(0.194,0.755,0.036,0.622,0.036,0.367)
    .bezierCurveTo(0.036,0.116,0.197,-0.01,0.448,-0.01)
    .bezierCurveTo(0.69,-0.01,0.818,0.094,0.85,0.289)
    .lineTo(0.589,0.316).bezierCurveTo(0.566,0.147,0.3,0.139,0.3,0.367)
    .bezierCurveTo(0.3,0.587,0.558,0.593,0.585,0.434).lineTo(0.847,0.458)
    .getPoints(15).slice(0,-1).map(a=>a.toArray()) :
    [[0.04,0],[0.04,0.737],[0.759,0.737],[0.759,0.543],[0.294,0.543],
      [0.294,0.442],[0.698,0.442],[0.698,0.251],[0.294,0.251],[0.294,0]];
  const first = outline.map(([x,y])=>[(x-w/2)*k,(y-(chore?0.385:0.41))*k]);
  const cream = felt('#fff5d9');
  cut(patch,cream,first,0.14);
  sew(patch,thread,first.map(([x,y])=>[x,y,0.165]),0.016,0.19,true,chore?0.09:-0.09);
  const rest = chore?2.733:2.795;
  word(patch,name.slice(1),cream,(w-rest)*k/2,0,0,rest*k,2.4,thread);
}

export function table(stage, w, d, z) {
  box(stage,walnut,0,-0.32,z,w,0.44,d,0.13);
  box(stage,oak,0,-0.094,z,w+0.04,0.188,d+0.04,0.084);
  for (const x of [-1,1]) {
    box(stage,brass,x*(w/2-0.47),-0.315,z+d/2,0.35,0.32,0.047);
    disk(stage,walnut,x*(w/2-0.47),-0.31,z+d/2+0.026,0.052,0.02);
  }
}

export function sock(p,x,y,z,scale) {
  const g = group(p,x,y,z);
  g.scale.setScalar(scale);
  const pts = new T.Shape().moveTo(-0.49,0.86).lineTo(0.27,0.86).lineTo(0.27,-0.17)
    .lineTo(0.66,-0.33).bezierCurveTo(1.11,-0.54,0.83,-1.23,0.34,-1.045)
    .lineTo(-0.25,-0.825).quadraticCurveTo(-0.49,-0.74,-0.49,-0.51)
    .getPoints(15).map(a=>a.toArray());
  cut(g,red,pts,0.105,0.052);
  sew(g,ivory,pts.map(([a,b])=>[a,b,0.16]),0.011,0.093,true,-0.047);
  box(g,honey,-0.11,0.762,0.064,0.942,0.326,0.296,0.086);
  for (let i=-5;i<=5;i++) cord(g,honey,[[-0.11+i*0.077,0.65,0.212],[-0.11+i*0.077,0.88,0.212]],0.024);
  for (let i=0;i<3;i++) {
    const a = -0.355+i*0.248;
    for (let j=0;j<5;j++) {
      const b = 0.48-j*0.105;
      cord(g,i===1?honey:ivory,[[a-0.069,b,0.161],[a,b-0.055,0.171],[a+0.069,b,0.161]],0.022);
    }
  }
  cut(g,marine,[[-0.5,-0.24],[-0.35,-0.264],[-0.19,-0.404],[-0.14,-0.602],
    [-0.219,-0.83],[-0.39,-0.748],[-0.481,-0.629]],0.018,0.02).position.z=0.16;
  ball(g,honey,0.651,-0.711,0.159,0.221,0.322,0.047).rotation.z=-0.42;
  return g;
}

function featured(stage) {
  const base = group(stage,-2.015,0.033,-0.41);
  base.rotation.x=-0.24;
  const g = group(base,0,3.54,0);
  box(g,rust,0,0,0,5.29,7.08,0.242,0.12);
  box(g,paper,0,0,0.122,5.15,6.94,0.076);
  hem(g,rust,4.87,6.64,0.163,0.022,0.17);
  box(g,rust,0,2.79,0.193,1.56,0.53,0.1);
  print(g,'Chore',0,2.79,0.25,1.29,0.354,'#fff2cd');
  sock(g,-0.41,1.077,0.217,1.063).rotation.z=-0.26;
  const missing = group(g,0.854,0.958,0.172);
  missing.rotation.z=0.22;
  sew(missing,rust,[[-0.28,0.707,0],[0.32,0.707,0],[0.32,-0.125,0],[0.558,-0.233,0],
    [0.685,-0.382,0],[0.647,-0.57,0],[0.509,-0.699,0],[0.367,-0.735,0],[-0.18,-0.54,0],
    [-0.28,-0.411,0]],0.019,0.11,true);
  for (const [x,y,r] of [[-1.6,1.35,0.18],[-1.385,0.517,0.092],[1.687,1.86,0.13],[1.74,0.637,0.106]]) {
    cut(g,honey,[[0,r],[0.24*r,0.24*r],[r,0],[0.24*r,-0.24*r],[0,-r],
      [-0.24*r,-0.24*r],[-r,0],[-0.24*r,r*0.24]],0.023,0.012).position.set(x,y,0.17);
  }
  print(g,'The other sock',0,-0.654,0.172,4.35,0.649,'#49202a',true);
  for (const x of [-1,1]) box(g,brass,x*0.965,-1.244,0.172,1.462,0.026,0.02);
  disk(g,brass,0,-1.244,0.176,0.074,0.031);
  ['One photo of a sock.', 'It finds the match,', 'or tells you to let go.'].forEach((line,i)=>
    print(g,line,0,-1.717-i*0.505,0.172,4.24,0.383));
  shade(stage,-2.03,-0.423,7.14,1.66,0.59);
}

function pair(stage,x,angle,gift) {
  const card = group(stage,x,0.077,2.556);
  card.rotation.y=angle;
  const g = group(card);
  g.rotation.x=-pi/2;
  shade(stage,x,2.45,2.69,3.41);
  box(g,rust,0,0,-0.025,1.872,2.35,0.104);
  box(g,paper,0,0,0.045,1.846,2.319,0.049);
  hem(g,rust,1.63,2.12,0.074);
  if (gift) {
    box(g,marine,0,-0.17,0.13,1.02,0.91,0.116);
    box(g,red,0,0.194,0.195,1.14,0.22,0.051);
    box(g,honey,0,-0.148,0.232,0.155,0.964,0.043);
    for (const s of [-1,1]) ring(g,honey,s*0.172,0.492,0.139,0.169,0.05);
  } else {
    for (const s of [-1,0,1]) {
      const leaf = group(g,0,-0.17,0.137+0.01*s);
      leaf.rotation.z=s*0.912;
      ball(leaf,s?sage:marine,0,0.448,0,0.185,0.429,0.067);
    }
    cut(g,rust,[[-0.396,-0.118],[0.396,-0.118],[0.302,-0.692],[-0.302,-0.692]],0.081).position.z=0.105;
    box(g,honey,0,-0.163,0.217,0.88,0.147,0.077);
  }
}

export default function cards() {
  return frame('Chore','#a8492f',(scene,phone)=>{
    const stage = group(scene,phone?4:5.31,phone?6.793:1.074,0);
    stage.scale.setScalar(phone?0.736:1);
    stage.rotation.x=0.14;
    table(stage,10.43,6.92,0.51);
    const board = group(stage,0,0.041,0.54);
    board.rotation.x=-pi/2;
    box(board,felt('#236265'),0,0,-0.021,10.065,6.518,0.079);
    hem(board,ivory,9.82,6.296,0.024,0.015,0.156);
    const play = group(stage,0,0.063,0);
    featured(play);
    shade(play,2.526,0.346,4.67,3.33,0.54);
    for (let i=0;i<13;i++) {
      const g = group(play,2.499+0.029*Math.sin(5*i),0.065+i*0.13,0.326);
      g.rotation.y=0.029*Math.cos(2*i);
      box(g,paper,0,-0.021,0,3.542,0.088,1.936);
      box(g,i%3?rust:red,0,0.043,0,3.577,0.044,1.971);
      if (i===12) {
        const back = group(g,0,0.066,0);
        back.rotation.x=-pi/2;
        hem(back,ivory,3.332,1.755,0);
        for (const r of [0.401,0.542]) ring(back,honey,0,0,0,r,0.022);
        disk(back,ivory,0,0,0.009,0.244,0.015);
      }
    }
    const hero = listener(play,phone,2.452,0,-1.945,1.756,-0.287,0.335);
    hero.stand.visible=false;
    for (const s of [-1,1]) hand(play,s>0?hero.arms.left:hero.arms.right,2.48+s*1.243,1.947,-0.445);
    pair(play,1.652,-0.066,false);
    pair(play,3.828,0.065,true);
  });
}
