import { pi, frame, mat, felt, wood, oak, walnut, brass, ivory, group, cyl, box, ball, disk, shade,
  ring, lathe, cord, cut, sew, word, doll, reach } from './common.js';

const cream = felt('#fff5db'), red = felt('#bb3327'), thread = mat('#94251b');
const gold = mat('#f3af49'), teal = felt('#146260'), cordage = mat('#935335');
const dark = wood('#773f2e'), cherry = wood('#dd7842');

function mountains(scene, phone) {
  const scale = phone ? 0.69 : 1, high = phone ? 1.55 : 1;
  const layers = [
    ['#bf7894', [[0.38,3.8],[1.92,5.25],[3.1,4.2],[4.58,5.9],[6.06,4.59],
      [7.23,5.49],[8.65,4.53],[9.55,5.02],[11.03,3.52]]],
    ['#85577c', [[0.39,2.52],[2.43,4.6],[3.97,3.76],[5.74,5.174],[7.35,3.72],
      [8.44,4.49],[10.78,2.44]]],
    ['#495279', [[0.24,2.13],[1.67,3.5],[3.4,2.9],[4.17,3.63],[5.03,3.18],
      [6.69,4.472],[8.72,2.664],[9.76,3.41],[11.035,2.28]]],
  ];
  layers.forEach(([color, raw], i) => {
    const g = group(scene,0,0,-3.622+i*0.302);
    const peaks = raw.map(([x,y])=>[x*scale,y*high]);
    const edge = [];
    peaks.forEach(([x,y],j)=>{
      if (j%2===0) {
        edge.push([x,y]);
        return;
      }
      const slope = (side,t) => [x+(peaks[j+side][0]-x)*t,y+(peaks[j+side][1]-y)*t];
      const top = [slope(-1,0.12),[x-0.058,y-0.027],[x+0.052,y-0.026],slope(1,0.12)];
      edge.push(...top);
      const snow = group(g,0,0,0.151);
      const [l,h] = slope(-1,0.55), [r,k] = slope(1,0.526);
      const fringe = [[l,h],[x-(x-l)*0.45,h+0.18],[x-(x-l)*0.26,h-0.151],
        [x+(r-x)*0.15,k+0.133],[x+(r-x)*0.5,k-0.112],[r,k]];
      cut(snow,cream,[[l,h],...top,...fringe.slice(1).reverse()],0.043,0.025);
      sew(snow,ivory,fringe.map(([a,b])=>[a,b+0.04,0.07]),0.012,0.106);
    });
    cut(g,felt(color),[[edge[0][0],0.057],...edge,[edge.at(-1)[0],0.057]],0.119,0.054);
    sew(g,ivory,edge.map(([a,b])=>[a,b-0.134,0.172]),0.012,0.119);
  });
}

function poplar(scene,x,z,h,color) {
  const g = group(scene,x,0,z);
  cyl(g,walnut,0,h*0.23,0,0.098,h*0.46,0.063);
  const canopy = felt(color,1.25);
  ball(g,canopy,0,h*0.57,0,h*0.099,h*0.43,h*0.077);
  cord(g,cordage,[[0,h*0.17,0.085],[0,h*0.4,h*0.077],[0,h*0.775,h*0.072]],0.018);
  for (let i=0;i<8;i++) {
    const s = i%2 ? 1 : -1;
    const y = h*(0.262+i*0.062);
    sew(g,ivory,[[0,y,h*0.078],[s*h*0.06,y+h*0.103,h*0.061]],0.011,0.086);
  }
}
function yurt(scene, phone) {
  const g = group(scene,phone?2.54:3.174,0,phone?-0.324:-0.225);
  if (phone) g.scale.setScalar(0.86);
  g.rotation.y = phone ? 0.156 : 0.079;
  shade(g,0,0,7.44,7.44,0.63);
  const wall = felt('#fff0d4',1.18);
  cyl(g,walnut,0,0.08,0,2.55,0.16);
  lathe(g,wall,0,0,0,[[0,0.147],[2.385,0.147],[2.442,0.2],[2.464,0.446],
    [2.458,2.174],[2.47,2.37],[2.439,2.457],[2.294,2.612],[1.098,3.343],
    [0.686,3.513],[0.59,3.525],[0,3.525]]);
  // Натяжные шнуры идут от деревянного түндүка к нижней обвязке.
  for (let i=0;i<20;i++) {
    const a=pi*(i+0.5)/10;
    const rope = [[0.641,3.548],[1.112,3.36],[2.334,2.624],[2.486,2.442],[2.487,2.32]];
    if (i!==0 && i!==19) rope.push([2.481,1.43],[2.485,0.36]);
    cord(g,cordage,rope.map(([r,y])=>[Math.sin(a)*r,y,Math.cos(a)*r]),0.028);
  }
  cyl(g,dark,0,3.553,0,0.651,0.076);
  ring(g,cherry,0,3.657,0,0.636,0.086,true);
  ring(g,brass,0,3.573,0,0.664,0.029,true);
  for (let i=-1;i<=1;i++) for (const rot of [0,pi/2]) {
    const arch = group(g);
    arch.rotation.y=rot;
    cord(arch,oak,[[-0.624,3.66,i*0.162],[-0.364,3.834,i*0.162],[0,3.872,i*0.162],
      [0.364,3.834,i*0.162],[0.624,3.66,i*0.162]],0.031);
  }
  for (const [y,h,m] of [[2.24,0.359,red],[1.626,0.09,teal],[0.38,0.245,teal]]) {
    cyl(g,m,0,y,0,2.506,h);
    for (const s of [-1,1]) ring(g,cordage,0,y+s*h/2,0,2.496,0.031,true);
    if (h>0.1) for (let j=0;j<46;j++) {
      const patch = group(g,0,y,0);
      patch.rotation.y=j*pi/23;
      const side = h*0.523;
      box(patch,ivory,0,0,2.516,side,side,0.023,0.009).rotation.z=pi/4;
      box(patch,m===red?teal:gold,0,0,2.533,side*0.502,side*0.502,0.019,0.009).rotation.z=pi/4;
      ball(patch,gold,0.165,0,2.51,0.032);
    }
  }
  box(g,dark,0,1.121,2.458,1.737,2.227,0.281,0.072);
  for (const s of [-1,1]) {
    box(g,oak,s*0.763,1.16,2.609,0.162,2.147,0.162);
    box(g,cherry,s*0.335,1.101,2.621,0.642,1.952,0.111);
    for (const y of [0.568,1.539]) {
      box(g,walnut,s*0.335,y,2.685,0.49,0.745,0.039);
      box(g,oak,s*0.335,y,2.71,0.409,0.658,0.045);
      box(g,cherry,s*0.335,y,2.746,0.241,0.241,0.049).rotation.z=pi/4;
      disk(g,brass,s*0.335,y,2.785,0.051,0.028);
    }
    ring(g,brass,s*0.107,1.017,2.788,0.063,0.016);
    disk(g,brass,s*0.107,1.08,2.753,0.033,0.106);
  }
  box(g,oak,0,2.187,2.628,1.922,0.2,0.203);
  box(g,walnut,0,0.079,2.735,1.994,0.158,0.544);
}

function clocks(scene,phone) {
  const g = group(scene,phone?6.455:9.935,0,phone?-0.646:0.512);
  const ink = mat('#342023');
  shade(g,0,0,3.151,2.863);
  const heights = phone ? [7.06,4.024] : [4.87,1.978];
  const top = heights[0]+1.166;
  cyl(g,walnut,0,0.105,0,0.862,0.21);
  cyl(g,oak,0,0.234,0,0.62,0.116,0.544);
  cyl(g,walnut,0,top/2,0,0.146,top);
  ball(g,brass,0,top,0,0.201);
  const faces = heights.map((y,i)=>{
    const face = group(g,0,y,0.268);
    disk(face,walnut,0,0,0,1.112,0.297);
    disk(face,ivory,0,0,0.151,1.026,0.057);
    ring(face,oak,0,0,0.138,1.047,0.083);
    ring(face,brass,0,0,0.195,0.957,0.023);
    for (let j=0;j<60;j++) {
      const tick = group(face,0,0,0.19);
      tick.rotation.z = j*pi/30;
      box(tick,j%5?cordage:ink,0,j%5?0.864:0.817,0,j%5?0.018:0.061,j%5?0.064:0.166,0.012);
    }
    const hands = [0.519,0.733].map((length,k)=>{
      const hand = group(face,0,0,0.221+k*0.044);
      box(hand,k?thread:ink,0,length/2-0.059,0,k?0.065:0.102,length+0.118,0.039);
      return hand;
    });
    disk(face,brass,0,0,0.314,0.112,0.057);
    disk(face,ink,0,0,0.348,0.044,0.018);
    box(face,walnut,0,-1.314,0.078,2.364,0.607,0.188,0.079);
    box(face,i?teal:red,0,-1.314,0.176,2.244,0.498,0.074);
    word(face,i?'You':'Bishkek',cream,0,-1.308,0.222,2.04,0.335);
    return hands;
  });
  return () => {
    const now = new Date();
    faces.forEach(([hour,minute],i)=>{
      const m = now.getUTCMinutes()+now.getUTCSeconds()/60+60*now.getUTCHours()
        +(i?-now.getTimezoneOffset():360);
      hour.rotation.z = -m*pi/360;
      minute.rotation.z = -m*pi/30;
    });
  };
}

function tea(scene,phone) {
  const g = group(scene,phone?2.017:5.053,0,phone?3.788:3.723);
  if (phone) g.scale.setScalar(0.806);
  shade(g,0,0,4.42,3.261);
  for (const x of [-0.866,0.866]) for (const z of [-0.6,0.6])
    lathe(g,walnut,x,0,z,[[0,0],[0.137,0],[0.167,0.126],[0.109,0.285],[0.147,0.424],[0.203,0.597],[0,0.597]]);
  cyl(g,walnut,0,0.608,0,1.471,0.198);
  cyl(g,oak,0,0.747,0,1.514,0.149);
  ring(g,brass,0,0.611,0,1.473,0.021,true);
  const glaze = mat('#087d7e',0.42);
  lathe(g,glaze,0.709,0.821,0.053,[[0,0],[0.21,0],[0.223,0.067],[0.35,0.146],
    [0.409,0.285],[0.438,0.443],[0.413,0.458],[0.343,0.233],[0,0.191]]);
  ring(g,ivory,0.709,1.269,0.053,0.433,0.023,true);
  ring(g,gold,0.709,1.162,0.053,0.426,0.017,true);
  cyl(g,mat('#853919',0.261),0.709,1.206,0.053,0.394,0.018);
  cyl(g,ivory,-0.551,0.871,0.097,0.647,0.098);
  const crust = felt('#ec963e');
  ball(g,crust,-0.551,0.987,0.097,0.578,0.095,0.578);
  ring(g,crust,-0.551,1.055,0.097,0.428,0.145,true);
  for (let i=0;i<25;i++) {
    const a=i*pi*2/25;
    ball(g,ivory,-0.551+0.42*Math.cos(a),1.197,0.097+0.42*Math.sin(a),0.019,0.013,0.038).rotation.y=a;
  }
}
frame('Bishkek','#f2a48f',(scene,phone)=>{
  mountains(scene,phone);
  word(scene,'Bishkek',cream,phone?4:5.646,phone?11.2:7.126,-3.605,phone?7.406:10.328,1.731,thread);
  poplar(scene,phone?0.703:0.744,-1.979,phone?5.815:4.401,'#15755d');
  poplar(scene,phone?4.906:5.93,-1.642,phone?5.282:4.454,'#126453');
  if (!phone) poplar(scene,6.807,-1.819,3.585,'#659344');
  yurt(scene,phone);
  tea(scene,phone);
  const x = phone?5.19:6.981, s = phone?1.524:1.425;
  const hero = doll(scene,phone,x,0,2.147,s,-0.083,0.137);
  hero.squash(0.103).finish();
  reach(hero.arms.right,x-0.864*s,1.191,phone?3.156:3.012);
  hero.arms.left.sag=0.445;
  reach(hero.arms.left,x+1.061*s,(phone?1.708:1.838)*s,2.624);
  return clocks(scene,phone);
});
