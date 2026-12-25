import { T, pi, frame, mat, felt, oak, walnut, brass, ivory, group, mesh, cyl, box, ball, shade,
  disk, ring, cord, word, doll, reach } from './common.js';
import { garment } from './garments.js';
import { seeded } from '../game/hero.js';

const red = felt('#db462f'), blue = felt('#245998'), amber = felt('#ffba33');
const navy = felt('#22375c'), mint = felt('#5ad4a0'), cream = felt('#fff5d8');
const colors = { React: red, TypeScript: blue, 'Next.js': navy, Docker: amber,
  PostgreSQL: felt('#377ca8'), Supabase: mint, Python: amber, 'Node.js': red };
const rope = mat('#dec395');

function washer(scene, phone) {
  const base = group(scene,phone ? 2.19 : 2.99,0,0);
  if (phone) base.scale.setScalar(0.78);
  shade(base,0,0,5.547,4.35,0.65);
  shade(base,0.753,2.378,4.518,2.389,0.521);
  const shell = mat('#fff1d2',0.42), dark = mat('#30273a'), edge = mat('#30525b',0.48);
  const rnd = seeded(47);
  for (const x of [-1.22,1.22]) for (const z of [-1,1]) cyl(base,walnut,x,0.1,z,0.163,0.2);
  box(base,shell,0,1.875,0,3.27,3.41,2.52,0.194);
  box(base,oak,0,3.614,0,3.42,0.213,2.69,0.09);
  box(base,edge,0,2.989,1.25,2.97,0.573,0.1,0.05);
  box(base,shell,-0.783,2.99,1.333,1.088,0.32,0.1);
  box(base,brass,-0.783,3.045,1.41,0.625,0.067,0.078);
  for (const [x,r,m] of [[0.982,0.22,ivory],[0.33,0.127,red],[-0.02,0.093,amber]]) {
    disk(base,brass,x,2.992,1.354,r+0.024,0.096);
    disk(base,m,x,2.992,1.447,r,0.126);
  }
  box(base,dark,1.034,3.101,1.516,0.025,0.125,0.016).rotation.z = -0.48;
  const flecks = new T.InstancedMesh(new T.CircleGeometry(1,7),dark,450);
  const obj = new T.Object3D();
  for (let i=0;i<450;i++) {
    obj.position.set((rnd()-0.5)*2.91,0.37+rnd()*2.985,1.262);
    obj.scale.setScalar(0.004+0.013*rnd());
    obj.scale.y *= 0.7;
    obj.updateMatrix();
    flecks.setMatrixAt(i,obj.matrix);
  }
  base.add(flecks);
  disk(base,dark,0,1.534,1.274,1.082,0.05);
  ring(base,brass,0,1.534,1.329,1.076,0.109);
  ring(base,edge,0,1.534,1.357,0.937,0.068);
  const door = group(base,-1.119,1.534,1.49);
  box(door,brass,0,0,0,0.208,0.585,0.213);
  door.rotation.y = -2.135;
  ring(door,brass,1.095,0,0,1.016,0.116);
  ring(door,edge,1.095,0,0,0.883,0.044);
  const glass = mat('#87b3b0',0.35);
  Object.assign(glass,{transparent:true,opacity:0.31,depthWrite:false});
  ball(door,glass,1.095,0,0,0.868,0.868,0.136).castShadow = false;
  // Полотенца с поперечными складками и подшитым краем.
  for (const [x,m,h,d] of [[-0.448,blue,1.51,0],[0.407,amber,1.37,0.03],[-0.04,red,1.76,0.33]]) {
    const path = new T.CatmullRomCurve3([
      [x,h,1.302],[x-0.093,h-0.072,1.53+d],[x,0.919,1.706+d],
      [x-0.063,0.27+d/3,1.861+d],[x+0.083,0.128+d/3,2.194+d],
      [x+0.159,0.167,2.65+d],
    ].map(a=>new T.Vector3(...a)));
    const surface = (u,t) => {
      const q = path.getPointAt(t), dir = path.getTangentAt(t);
      const wave = 0.073*Math.cos(u*3.5*pi+t*2)+0.04*Math.sin(7*t+u*5);
      q.x += (u-0.5)*(0.589+0.164*t);
      q.y += wave*dir.z;
      q.z -= wave*dir.y;
      return q;
    };
    const geo = new T.PlaneGeometry(1,1,24,36);
    for (let i=0;i<geo.attributes.position.count;i++)
      geo.attributes.position.setXYZ(i,...surface(i%25/24,Math.floor(i/25)/36).toArray());
    geo.computeVertexNormals();
    const cloth = m.clone();
    cloth.side = T.DoubleSide;
    mesh(base,geo,cloth);
    for (const t of [0.914,0.952,1]) {
      const edge = Array.from({length:25},(_,i)=>surface(i/24,t).toArray());
      cord(base,t===1?m:ivory,edge,t===1?0.035:0.018);
    }
  }
  for (const [i,m] of [cream,mint,blue].entries()) {
    const fold = box(base,m,1.633+i*0.061,0.155+i*0.302,2.341,1.43,0.304,0.904,0.145);
    fold.rotation.y = 0.1-i*0.143;
  }
}

frame('Stack','#0b6b4a',(scene,phone) => {
  word(scene,'Stack',cream,phone?4:5.49,phone?11.31:7.097,-3.61,phone?7.3:7.79,2.22,mat('#177456'));
  washer(scene,phone);
  const posts = new Set();
  const line = (left,right,height,items) => {
    const at = x => height - 0.263 * (1-((x-left)/(right-left)*2-1)**2);
    const points = Array.from({length:25},(_,i) => {
      const x = left+(right-left)*i/24;
      return [x,at(x),0.178];
    });
    cord(scene,rope,points,0.041);
    for (const x of [left,right]) {
      for (const d of [-0.051,0,0.051]) ring(scene,rope,x,at(x)+d,0,0.159,0.03,true);
      if (posts.has(x)) continue;
      posts.add(x);
      cyl(scene,walnut,x,at(x)/2+0.075,-0.019,0.069,at(x)+0.15);
      ball(scene,oak,x,at(x)+0.16,-0.019,0.114);
      cyl(scene,oak,x,0.073,-0.019,0.272,0.146);
    }
    for (const [name,x,w] of items) garment(scene,name,colors[name],x,at(x),w,(at(x+0.1)-at(x-0.1))*5);
  };
  if (phone) {
    line(0.34,7.66,10.016,[['React',1.479,2.04],['TypeScript',3.971,2.634],['Next.js',6.46,2.046]]);
    line(0.34,7.66,7.283,[['PostgreSQL',1.966,2.84],['Docker',4.548,1.97],['Supabase',6.573,1.84]]);
    line(3.88,7.66,4.489,[['Python',4.925,1.63],['Node.js',6.743,1.562]]);
  } else {
    line(0.43,11.106,6.409,[['React',1.492,1.802],['TypeScript',3.697,2.328],
      ['Next.js',5.938,1.859],['PostgreSQL',8.186,2.412],['Docker',10.13,1.442]]);
    line(5.132,11.106,3.897,[['Supabase',6.258,1.948],['Python',8.234,1.742],['Node.js',10.078,1.738]]);
  }
  const x = phone ? 5.368 : 8.32, s = phone ? 1.154 : 1.273;
  const hero = doll(scene,phone,x,0,1.596,s,0.4,0.27);
  hero.arms.left.sag = 0.47;
  reach(hero.arms.left,phone?6.908:9.907,phone?2.567:1.955,0.627);
  reach(hero.arms.right,x-0.968*s,0.671,2.039);
});
