import { frame, mat, felt, brass, ivory, oak, walnut, group, box, ball, disk,
  cord, shade, sew } from './common.js';
import { table, print, hand, title, hem, listener } from './chore-a.js';

const cherry = felt('#b32c20'), tomato = felt('#cf2f17'), binding = felt('#ffe2a5');
const lining = felt('#1a5259'), mint = felt('#88cdb0'), ink = mat('#59322c');

function patch(p,name,color,x,y,angle) {
  const g = group(p,x,y,0.253);
  g.rotation.z=angle;
  box(g,color,0,0,0,2.994,1.296,0.182,0.091);
  hem(g,ivory,2.768,1.078,0.098,0.016,0.119);
  print(g,name,0,0,0.106,2.431,0.517,'#fff6db');
  for (const s of [-1,1]) {
    const x = s*1.251;
    for (const t of [-1,1]) cord(g,ivory,[[x-0.052,0.394-t*0.052,0.094],
      [x+0.052,0.394+t*0.052,0.094]],0.016);
  }
}

function lid(p) {
  const hinge = group(p,0,1.406,-2.047);
  hinge.rotation.x=-0.368;
  hinge.scale.y=0.909;
  const g = group(hinge,0,2.013,0);
  box(g,cherry,0,0,0,9.256,4.039,0.26,0.126);
  box(g,binding,0,0,0.127,9.043,3.825,0.07);
  hem(g,cherry,8.751,3.55,0.167,0.018,0.138);
  patch(g,'Telegram',felt('#216d89'),-2.612,0.796,0.038);
  patch(g,'Email',cherry,0.649,0.815,-0.047);
  patch(g,'GitHub',felt('#393357'),-2.565,-0.734,-0.035);
  patch(g,'Résumé',felt('#23715b'),0.551,-0.716,0.048);
  // Две петли на торце коробки.
  for (const x of [-3.34,3.34]) {
    box(hinge,brass,x,0.133,0.176,0.697,0.301,0.043);
    for (const s of [-1,1]) disk(hinge,ink,x+0.234*s,0.175,0.206,0.041,0.023);
    cord(hinge,brass,[[x-0.398,0,0.142],[x+0.398,0,0.142]],0.079);
  }
}

function tray(p) {
  shade(p,0,0,12.004,6.682,0.689);
  box(p,cherry,0,0.147,0,9.252,0.294,4.226,0.113);
  box(p,lining,0,0.364,0,8.871,0.218,3.864,0.102);
  const base = group(p,0,0.478,0);
  base.rotation.x=-Math.PI/2;
  hem(base,mint,8.458,3.449,0,0.017,0.182);
  for (const s of [-1,1]) {
    box(p,tomato,0,0.781,s*1.999,9.254,1.234,0.228,0.082);
    box(p,binding,0,1.363,s*1.999,9.253,0.089,0.236);
    box(p,tomato,s*4.507,0.781,0,0.232,1.234,3.78,0.083);
    box(p,binding,s*4.507,1.363,0,0.234,0.089,3.779);
    box(p,brass,s*4.367,0.711,2.113,0.479,1.256,0.079);
    for (const y of [0.269,1.146]) {
      disk(p,ink,s*4.367,y,2.156,0.069,0.031);
      box(p,brass,s*4.367,y,2.175,0.088,0.014,0.011).rotation.z=0.76;
    }
  }
  for (const y of [0.244,1.183]) sew(p,binding,[[-4.062,y,2.119],[4.062,y,2.119]],0.018,0.159);
  box(p,walnut,0,0.734,2.169,1.473,0.814,0.103,0.051);
  box(p,brass,0,0.734,2.243,1.316,0.699,0.092);
  disk(p,ink,0,0.801,2.295,0.126,0.024);
  box(p,ink,0,0.635,2.296,0.11,0.208,0.024);
  for (const s of [-1,1]) disk(p,oak,s*0.529,0.732,2.302,0.051,0.024);
}

function sitter(stage,phone) {
  const seat = group(stage,3.136,1.412,2.021);
  box(seat,lining,0,0.034,0,1.783,0.106,0.88,0.053);
  shade(group(seat,0,0.087,0),0,0,2.28,1.195,0.68);
  const hero = listener(seat,phone,0,-0.129,0,1.476,-0.324,0.418);
  hero.stand.visible=false;
  for (const s of [-1,1]) {
    const x = s*0.397;
    cord(seat,lining,[[x,0.264,0.231],[x,0.207,0.631],[x,-0.131,0.778],[x,-0.398,0.764]],0.183);
    ball(seat,walnut,x,-0.464,0.878,0.269,0.222,0.316);
    ball(seat,oak,x,-0.504,1.052,0.234,0.166,0.183);
    hand(seat,s>0?hero.arms.left:hero.arms.right,s*1.192,0.137,0.099);
  }
}

export default function catBox() {
  return frame('Finish','#cf2f17',(scene,phone)=>{
    title(scene,phone,'Finish',cherry);
    const stage = group(scene,phone?4:5.264,phone?6.526:0.854,0);
    stage.scale.setScalar(phone?0.742:1);
    stage.rotation.x=0.26;
    table(stage,10.258,5.725,0.162);
    tray(stage);
    lid(stage);
    sitter(stage,phone);
  });
}
