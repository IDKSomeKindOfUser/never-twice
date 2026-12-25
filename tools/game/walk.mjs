// Проход всей игры настоящими нажатиями: node walk.mjs <страница> <ширина> <высота> [touch]
import { chromium } from 'playwright-core'; import path from 'path'; import { pathToFileURL } from 'url';
const [page='gamestub',w='1440',h='900',touch='']=process.argv.slice(2), dir='.work/parts/game/'+page+'-'+w; import fs from 'fs'; fs.mkdirSync(dir,{recursive:true});
const b=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist']});
const c=await b.newContext({viewport:{width:+w,height:+h},hasTouch:!!touch,isMobile:!!touch,deviceScaleFactor:1}), p=await c.newPage(); const errs=[];
p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
const file=page==='never-twice'?'mockups/never-twice.html':`mockups/parts/${page}.html`; const t0=Date.now(); await p.goto(pathToFileURL(path.resolve(file)).href);
await p.waitForSelector('body.ready',{timeout:60000}).catch(()=>{}); console.log('загрузка',Date.now()-t0,'мс',errs);
await p.evaluate(()=>{window.fr=[];let l=performance.now();(function f(t){fr.push([Math.round(t),t-l]);l=t;requestAnimationFrame(f)})(l)});
const st=()=>p.evaluate(()=>[game.at,game.busy,game.play.cell]), shot=async n=>{await p.screenshot({path:`${dir}/${n}.png`});}, idle=async()=>{await p.waitForFunction(()=>!game.busy,null,{timeout:20000}).catch(()=>console.log('ЗАВИСЛО'));};
const ft=async n=>{const r=await p.evaluate(()=>{const a=fr.slice(2).map(x=>x[1]).sort((x,y)=>x-y);fr.length=0;return a.length?[a.length,a[a.length>>1],a[Math.floor(a.length*.99)],a.at(-1)].map(x=>+x.toFixed(1)):[]});console.log(n,'кадры, медиана, 99%, худший:',r.join(' '),await st())};
const press=async(sel)=>touch?p.tap(sel):p.click(sel);
await shot('0-box'); await ft('коробка'); await press('.nt-open'); await idle(); await ft('открытие'); await p.waitForTimeout(2500); await shot('1-board'); await ft('кот');
await press('.nt-roll'); await p.waitForTimeout(300); await idle(); await ft('бросок и ход'); await shot('2-roll');
if((await st())[0]!=='board'){await p.keyboard.press('Escape');await p.waitForTimeout(200);await idle();}
await p.evaluate(()=>{game.go('prepka')}); await p.waitForTimeout(300); await idle(); await ft('в Prepka'); await p.waitForTimeout(1500); await shot('3-prepka'); await ft('внутри');
await p.keyboard.press('Escape'); await p.waitForTimeout(300); await idle(); await ft('выход'); await shot('4-back');
await press('.nt-roll'); await p.waitForTimeout(600); await press('.nt-skip'); await p.waitForTimeout(500); await idle(); await ft('пропуск'); await shot('5-skip');
if((await st())[0]!=='board'){await p.keyboard.press('Escape');await p.waitForTimeout(200);await idle();}
await p.evaluate(()=>{game.play.place(0)}); await p.evaluate(()=>{game.go('prepka')}); await p.waitForFunction(()=>game.at==='inside',null,{timeout:20000}); await p.waitForTimeout(500); await p.keyboard.press('Escape'); await p.evaluate(()=>game.leave()); await p.waitForTimeout(200); await idle(); await ft('выход с полпути'); await shot('6-abort');
console.log('ошибки',errs); await b.close();
