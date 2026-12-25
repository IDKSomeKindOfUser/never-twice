// Образец страницы части.
import * as THREE from 'three';
import { makeStage, runPart, TOP } from './stage.js';
import { Timeline, minJerk } from './motion.js';
const stage = makeStage(document.querySelector('canvas')), tl = new Timeline();
const ball = new THREE.Mesh(new THREE.SphereGeometry(2, 48, 32), new THREE.MeshStandardMaterial({ color: '#f1e2c4', roughness: 0.8 })); ball.castShadow = true; ball.position.set(-8, TOP + 2, 0); stage.scene.add(ball);
runPart(stage, { update: (dt) => tl.update(dt), probes: () => ({ ball: ball.position.toArray() }), scenes: { move: { dur: 1.6, start: () => tl.play(1.4, (t, u) => { ball.position.x = -8 + 16 * minJerk(u); }) } } });
