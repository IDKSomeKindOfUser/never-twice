import { frame, pi, mat, felt, oak, walnut, brass, ivory, group, box, ball, cyl, disk,
  ring, lathe, cord, shade, sew } from './common.js';
import { sock, title, print, hand, hem, table, listener } from './chore-a.js';

const teal = mat('#166875',0.32), moss = felt('#75ad53'), leaf = felt('#2d8061');
const saffron = felt('#ffbd34'), scarlet = felt('#d94429'), twine = mat('#59332a');
const blue = felt('#327fa1'), canvas = felt('#f8dfaa'), enamel = mat('#ffca54',0.34);

function bags(shelf) {
  const g = group(shelf,-3.39,0,0);
  shade(g,0,0,2.52,1.52);
  box(g,canvas,0,0.699,0,1.73,1.398,1.064,0.232);
  for (const [i,m] of [blue,scarlet,moss,saffron].entries()) {
    const bag = group(g,-0.588+i*0.388,1.276,i%2?0.206:-0.114);
    bag.rotation.z=0.531-0.321*i;
    box(bag,m,0,0.108,0,0.524,0.638+(i%2)*0.178,0.423,0.173);
    for (const z of [-0.093,0.096]) {
      cord(bag,m,[[-0.148,0.31,z],[-0.161,0.618,z],[0,0.725+i%2*0.163,z],
        [0.163,0.581,z],[0.124,0.345,z]],0.049);
    }
  }
  box(g,canvas,0,1.351,0.479,1.729,0.222,0.202,0.097);
  for (const x of [-0.395,0.395]) {
    ball(g,brass,x,1.34,0.598,0.072);
    sew(g,twine,[[x,1.214,0.54],[x,0.222,0.54]],0.013,0.093);
  }
  cord(g,twine,[[-0.395,1.34,0.61],[-0.357,0.79,0.674],[0,0.633,0.673],
    [0.36,0.808,0.682],[0.395,1.34,0.61]],0.055);
}

function router(shelf) {
  const g = group(shelf,3.126,0,0);
  shade(g,0,0,3.48,1.83);
  for (const s of [-1,1]) {
    const aerial = group(g,0.902*s,0.394,-0.345);
    aerial.rotation.z=-s*0.18;
    cyl(aerial,teal,0,0.719,0,0.079,1.438);
    ball(aerial,teal,0,1.438,0,0.079);
    cyl(aerial,brass,0,0.284,0,0.098,0.166);
    box(g,walnut,0.861*s,0.095,0,0.29,0.19,0.83);
  }
  box(g,ivory,0,0.418,0,2.505,0.578,1.152,0.152);
  box(g,teal,0,0.363,0.556,2.268,0.262,0.071);
  for (let i=0;i<5;i++) disk(g,i===0?scarlet:enamel,-0.902+i*0.218,0.36,0.601,0.058,0.023);
  const note = group(g,0.186,1.088,0.387);
  note.rotation.z=-0.102;
  box(note,mat('#ffdf8d'),0,0,0,1.077,0.874,0.026);
  for (const r of [0.202,0.343]) {
    const arc = Array.from({length:11},(_,i)=>[Math.sin(i*0.182-0.91)*r,Math.cos(i*0.182-0.91)*r-0.18,0.028]);
    cord(note,teal,arc,0.035);
  }
  disk(note,teal,0,-0.179,0.023,0.064,0.024);
  box(note,canvas,0,0.397,0.034,0.376,0.149,0.027).rotation.z=0.174;
}

function bin(p) {
  const g = group(p,-4.137,0,0.281);
  shade(g,0,0,2.136,1.873);
  cyl(g,teal,0,0.799,0,0.587,1.597,0.718);
  for (let i=-3;i<=3;i++) {
    const rib = group(g);
    rib.rotation.y=0.389*i;
    cord(rib,teal,[[0,0.239,0.602],[0,1.408,0.701]],0.031);
  }
  cyl(g,brass,0,1.581,0,0.753,0.098);
  cyl(g,teal,0,1.711,0,0.792,0.188,0.664);
  cord(g,brass,[[-0.21,1.791,0],[-0.169,1.99,0],[0.169,1.99,0],[0.21,1.791,0]],0.055);
  box(g,brass,0,0.116,0.686,0.351,0.119,0.33);
}
function present(p) {
  const g = group(p,-2.654,0,0.944);
  g.scale.setScalar(0.879);
  g.rotation.y=0.156;
  shade(g,0,0,2.046,1.944);
  box(g,blue,0,0.563,0,1.33,1.126,1.215,0.081);
  box(g,blue,0,1.078,0,1.409,0.275,1.294,0.061);
  box(g,saffron,0,0.614,0,0.219,1.231,1.323);
  box(g,saffron,0,0.614,0,1.451,1.235,0.213);
  for (const s of [-1,1]) cord(g,saffron,[[0,1.282,0],[0.326*s,1.614,0.05],
    [0.512*s,1.448,0.021],[0.298*s,1.309,0],[0,1.283,0]],0.064);
  ball(g,scarlet,0,1.323,0,0.123);
}

function plant(p) {
  const g = group(p,-0.238,0,0.356);
  shade(g,0,0,2.74,2.32);
  for (const s of [-1,1]) for (const z of [-0.431,0.431])
    cyl(g,walnut,s*0.54,0.226,z,0.109,0.452,0.093);
  cyl(g,oak,0,0.5,0,0.937,0.19);
  cyl(g,brass,0,0.616,0,0.751,0.052);
  lathe(g,enamel,0,0.642,0,[[0,0],[0.53,0],[0.597,0.077],[0.748,1.022],[0.699,1.076],[0.654,0.924]]);
  ring(g,enamel,0,1.656,0,0.735,0.091,true);
  cyl(g,twine,0,1.61,0,0.674,0.098);
  for (const [i,x] of [-1.079,0.894,-0.693,0.483,-0.271,1.08].entries()) {
    const z = i*0.129-0.373, h = [2.431,2.61,2.888,2.373,2.661,2.2][i];
    cord(g,leaf,[[0,1.614,0],[x*0.292,h-0.211,z/2],[x*0.755,h,z],[x,h-0.166,z]],0.032);
    const blade = group(g,x,h-0.151,z);
    blade.rotation.z=Math.sign(x)*(0.474+i%3*0.145);
    ball(blade,i%2?moss:leaf,0,-0.291,0,0.191,0.391,0.078);
    cord(blade,i%2?leaf:moss,[[0,0,0.044],[0,-0.32,0.081],[0,-0.591,0.038]],0.014);
  }
  cord(g,twine,[[0,1.56,0.65],[0.023,1.779,0.779],[0,1.635,0.965],[0,1.306,1.022]],0.023);
  const tag = group(g,0,0.795,0.975);
  tag.scale.x=0.929;
  tag.rotation.x=-0.097;
  box(tag,ivory,0,0,0,3.637,1.356,0.073);
  ring(tag,brass,0,0.55,0.055,0.071,0.026);
  hem(tag,scarlet,3.481,1.203,0.04,0.01,0.085);
  ['The plant texts you','first. Politely, then','less politely.'].forEach((line,i)=>
    print(tag,line,0,0.295-i*0.342,0.05,3.237,0.317));
}

function water(stage,phone) {
  const hero = listener(stage,phone,3.376,0,1.28,1.428,-0.41,0.174);
  const g = group(stage,2.129,0,2.263);
  shade(g,0,0,1.936,1.765);
  cyl(g,teal,0,0.479,0,0.605,0.958,0.524);
  for (const y of [0.081,0.916]) ring(g,brass,0,y,0,0.603-0.081*y,0.032,true);
  cyl(g,twine,0,0.961,0,0.464,0.013);
  cord(g,teal,[[-0.474,0.859,0],[-0.381,1.447,0],[0,1.568,0],[0.381,1.447,0],[0.476,0.859,0]],0.074);
  cord(g,teal,[[-0.429,0.316,0],[-0.624,0.598,0],[-0.751,1.412,0],[-1.174,1.919,0]],0.093);
  const spout = group(g,-1.234,1.989,0);
  spout.rotation.z=0.573;
  cyl(spout,brass,0,0,0,0.094,0.273,0.228);
  hand(stage,hero.arms.right,2.146,1.559,2.263);
  hand(stage,hero.arms.left,4.582,0.725,1.819);
}
export default function kitchen() {
  return frame('Chore','#a8492f',(scene,phone)=>{
    title(scene,phone,'Chore',scarlet);
    const stage = group(scene,phone?4:5.285,phone?6.316:0.543,0);
    stage.scale.setScalar(phone?0.746:1);
    table(stage,10.31,5.324,0.488);
    const shelf = group(stage,0,3.084,-1.152);
    box(shelf,walnut,0,0.68,-0.898,9.816,3.819,0.269,0.124);
    box(shelf,felt('#23595b'),0,0.794,-0.742,9.528,3.294,0.076);
    box(shelf,oak,0,-0.133,0,10.077,0.266,1.872,0.082);
    for (const s of [-1,1]) {
      box(stage,oak,s*4.786,1.46,-1.383,0.273,2.92,1.367,0.082);
      for (const x of [3.983,4.641]) disk(shelf,brass,x*s,-0.132,0.94,0.063,0.036);
    }
    bags(shelf);
    router(shelf);
    disk(shelf,oak,0,2.253,-0.387,0.139,0.674);
    sock(shelf,0,1.269,-0.25,1.061).rotation.z=-0.209;
    disk(shelf,brass,0,2.253,0.043,0.166,0.14);
    bin(stage);
    present(stage);
    plant(stage);
    water(stage,phone);
  });
}
