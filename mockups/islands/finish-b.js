import { frame, pi, mat, felt, wood, oak, walnut, brass, ivory, group, box, ball, cyl,
  disk, ring, cut, cord, sew, shade } from './common.js';
import { title, hand, hem, print, listener } from './chore-a.js';

const red = felt('#b62623'), golden = felt('#ffbd3e'), cream = felt('#fff2d6');
const sea = felt('#16766f'), navy = felt('#28375b'), blue = felt('#23769f');
const pine = wood('#efad65'), rope = mat('#edcd93'), dark = mat('#342133');

function line(p) {
  const high = x=>5.672+0.021*x*x;
  const path = Array.from({length:45},(_,i)=>{
    const x = (i-22)*4.791/22;
    return [x,high(x),-0.557];
  });
  cord(p,rope,path,0.041);
  for (const x of [-4.791,4.791]) {
    shade(p,x,-0.694,1.311,1.36);
    cyl(p,walnut,x,0.132,-0.694,0.383,0.264,0.326);
    cyl(p,oak,x,3.287,-0.694,0.147,6.189);
    ball(p,brass,x,6.435,-0.694,0.214);
    for (const y of [-0.074,0,0.074]) ring(p,rope,x,high(x)+y,-0.694,0.162,0.04,true);
    for (const y of [0.316,6.257]) ring(p,brass,x,y,-0.694,0.162,0.037,true);
  }
  for (const [x,name,color] of [[-2.987,'Telegram',blue],[0,'GitHub',navy],[2.984,'Résumé',cream]]) {
    const g = group(p,x,high(x),-0.402);
    g.rotation.z=Math.atan(0.042*x);
    if (name==='Résumé') resume(g);
    else envelope(group(g,0,-0.923,0),name,color);
    clip(g,-0.809,-0.14);
    clip(g,0.78,0.079);
  }
}

function clip(p,x,a) {
  const g = group(p,x,0.058,0);
  g.rotation.z=a;
  for (const s of [-1,1]) {
    box(g,pine,0,0,-0.032+s*0.202,0.144,0.638,0.122,0.031).rotation.x=s*0.139;
  }
  disk(g,brass,0,0.016,0.246,0.078,0.059);
  disk(g,walnut,0,0.016,0.281,0.033,0.019);
}

function envelope(g,name,color) {
  box(g,color,0,0,0,2.739,1.863,0.201,0.098);
  hem(g,cream,2.514,1.634,0.104,0.014,0.112);
  for (const s of [-1,1])
    sew(g,cream,[[s*1.193,-0.739,0.113],[s*0.696,-0.312,0.113]],0.013,0.11);
  const flap = [[-1.312,0.832],[1.312,0.832],[1.28,0.656],[0.124,0.061],[-0.124,0.061],[-1.28,0.656]];
  cut(g,color,flap,0.043,0.038).position.z=0.135;
  sew(g,cream,[[-1.233,0.72,0.217],[0,0.104,0.217],[1.233,0.72,0.217]],0.015,0.107);
  disk(g,golden,0,0.158,0.241,0.168,0.085);
  ring(g,brass,0,0.158,0.289,0.138,0.017);
  for (const s of [-1,1]) disk(g,dark,s*0.048,0.159,0.287,0.024,0.01);
  print(g,name,0,-0.36,0.126,2.189,0.461,'#fff6dc');
}

function resume(g) {
  const sheet = [[-1.201,0.025],[1.201,0.025],[1.201,-1.471],[0.666,-2.006],[-1.201,-2.006]];
  cut(g,ivory,sheet,0.073).position.z=-0.026;
  cut(g,mat('#e6b778'),[[0.666,-2.006],[0.666,-1.471],[1.201,-1.471]],0.031,0.016).position.z=0.074;
  box(g,brass,0,-0.358,0.079,1.817,0.047,0.019);
  print(g,'Résumé',0,-0.845,0.093,2.062,0.481,'#3b2840',true);
  for (let i=0;i<3;i++) box(g,sea,-0.139-0.093*i,-1.258-0.17*i,0.08,1.596-0.186*i,0.041,0.023);
}

// Деревянный ящик с латунным почтовым рожком и откидным флажком.
function mailbox(p) {
  const g = group(p,-2.797,0,0.448);
  g.rotation.y=0.134;
  shade(g,0,0,4.55,2.686,0.484);
  box(g,walnut,0,0.141,0,1.992,0.282,1.531,0.116);
  box(g,oak,0,0.746,0,0.66,1.179,0.703,0.066);
  for (const s of [-1,1]) {
    box(g,walnut,s*0.503,0.961,0,0.159,0.921,0.514).rotation.z=-s*0.719;
    box(g,brass,0,0.761+s*0.323,0,0.719,0.115,0.76);
  }
  box(g,walnut,0,1.312,0,3.288,0.216,1.917,0.076);
  box(g,oak,0,2.327,0,3.041,1.836,1.704,0.135);
  box(g,sea,0,2.315,0.897,2.811,1.657,0.124,0.059);
  box(g,brass,0,2.737,0.982,2.25,0.368,0.076);
  box(g,dark,0,2.707,1.023,1.992,0.167,0.028);
  for (const s of [-1,1]) for (const y of [1.667,2.982])
    disk(g,brass,s*1.246,y,0.976,0.049,0.042);
  ring(g,brass,-0.126,2.026,1.023,0.302,0.062);
  cord(g,brass,[[-0.669,2.186,1.038],[-0.496,2.197,1.039],[0.124,1.884,1.044],[0.432,2.041,1.044]],0.059);
  cut(g,brass,[[0.314,1.922],[0.654,1.895],[0.509,2.321],[0.301,2.073]],0.092).position.z=0.987;
  box(g,walnut,0,3.303,0,3.38,0.211,1.994,0.095);
  box(g,pine,0,3.439,0,3.511,0.113,2.073,0.055);
  disk(g,walnut,1.554,2.614,0,0.21,0.152).rotation.y=pi/2;
  box(g,brass,1.662,3.053,0,0.102,0.975,0.124);
  box(g,golden,1.964,3.356,0,0.692,0.424,0.149);
}
function courier(p,phone) {
  const hero = listener(p,phone,1.697,0,1.354,1.474,-0.124,0.195);
  const mail = group(p,1.571,1.112,2.928);
  mail.rotation.set(-0.216,-0.081,-0.104);
  envelope(mail,'Email',red);
  for (const s of [-1,1]) hand(mail,s>0?hero.arms.left:hero.arms.right,s*1.324,-0.119,0.042);
  shade(p,1.588,2.826,3.316,1.539,0.31);
}
export default function post() {
  return frame('Finish','#cf2f17',(scene,phone)=>{
    title(scene,phone,'Finish',red);
    const stage = group(scene,phone?4:5.288,phone?6.056:0,0);
    stage.scale.setScalar(phone?0.742:1);
    if (phone) {
      box(stage,walnut,0,-0.277,0.937,10.497,0.536,5.627,0.126);
      box(stage,sea,0,-0.043,0.937,10.477,0.086,5.62);
    }
    line(stage);
    mailbox(stage);
    courier(stage,phone);
  });
}
