// Contract tests for mockups/game/sfx.js. No real audio: all AudioContext work goes through the fake below.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeSfx } from '../../mockups/game/sfx.js';

const EPS = 1e-9;
const tick = () => new Promise((resolve) => setImmediate(resolve));

function near(actual, expected, tolerance = 1e-6) {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `expected ${actual} to be within ${tolerance} of ${expected}`,
  );
}

// ---- fake Web Audio -------------------------------------------------------

class FakeParam {
  constructor(value, context = null) {
    this._initial = value;
    this._events = [];
    this._order = 0;
    this._context = context;
  }

  get value() {
    return this._context ? this.valueAt(this._context.currentTime) : this._initial;
  }

  set value(value) {
    this._initial = value;
    this._events = [];
  }

  _push(type, value, time, extra = {}) {
    this._events.push({ type, value, time, order: this._order++, ...extra });
    return this;
  }

  setValueAtTime(value, time) {
    return this._push('set', value, time);
  }

  linearRampToValueAtTime(value, time) {
    return this._push('linear', value, time);
  }

  exponentialRampToValueAtTime(value, time) {
    return this._push('exponential', value, time);
  }

  setTargetAtTime(target, startTime, timeConstant) {
    return this._push('target', target, startTime, {
      timeConstant: Math.max(timeConstant, 1e-9),
    });
  }

  cancelScheduledValues(cancelTime) {
    this._events = this._events.filter((event) => event.time < cancelTime);
    return this;
  }

  cancelAndHoldAtTime(cancelTime) {
    const value = this.valueAt(cancelTime);
    this.cancelScheduledValues(cancelTime);
    return this.setValueAtTime(value, cancelTime);
  }

  valueAt(time) {
    const events = [...this._events].sort((a, b) => a.time - b.time || a.order - b.order);
    let previousTime = 0;
    let previousValue = this._initial;
    let target = null;

    const targetValueAt = (t, state) => (
      state.target
      + (state.startValue - state.target) * Math.exp(-(t - state.startTime) / state.timeConstant)
    );
    const currentTargetValue = (t) => (target ? targetValueAt(t, target) : previousValue);

    for (const event of events) {
      if (event.type === 'linear' || event.type === 'exponential') {
        if (time < event.time) {
          if (event.time <= previousTime) return event.value;
          const part = Math.max(0, Math.min(1, (time - previousTime) / (event.time - previousTime)));
          if (event.type === 'exponential' && previousValue !== 0 && event.value !== 0
            && previousValue * event.value > 0) {
            return previousValue * ((event.value / previousValue) ** part);
          }
          return previousValue + (event.value - previousValue) * part;
        }
        previousValue = event.value;
        previousTime = event.time;
        target = null;
        continue;
      }

      if (time < event.time) {
        return currentTargetValue(time);
      }

      if (event.type === 'set') {
        previousValue = event.value;
        previousTime = event.time;
        target = null;
      } else if (event.type === 'target') {
        const startValue = currentTargetValue(event.time);
        previousValue = startValue;
        previousTime = event.time;
        target = {
          startTime: event.time,
          startValue,
          target: event.value,
          timeConstant: event.timeConstant,
        };
      }
    }

    return currentTargetValue(time);
  }
}

class FakeNode {
  constructor(context) {
    this.context = context;
    this.connections = new Set();
  }

  connect(destination) {
    if (!destination) throw new TypeError('connect() needs a destination');
    this.connections.add(destination);
    return destination;
  }

  disconnect(...destinations) {
    if (destinations.length === 0) this.connections.clear();
    else for (const destination of destinations) this.connections.delete(destination);
  }
}

class FakeGain extends FakeNode {
  constructor(context) {
    super(context);
    this.gain = new FakeParam(1, context);
  }
}

class FakePanner extends FakeNode {
  constructor(context) {
    super(context);
    this.pan = new FakeParam(0, context);
  }
}

class FakeBufferSource extends FakeNode {
  constructor(context) {
    super(context);
    this.buffer = null;
    this.loop = false;
    this.loopStart = 0;
    this.loopEnd = 0;
    this.playbackRate = new FakeParam(1, context);
    this.detune = new FakeParam(0, context);
    this.onended = null;
    this._endedListeners = [];
    this.startCalls = [];
    this.stopCalls = [];
    this.startAt = null;
    this.stopAt = null;
    this._naturalEndAt = null;
    this.endAt = null;
    this.started = false;
    this.ended = false;
  }

  addEventListener(type, listener) {
    if (type === 'ended' && typeof listener === 'function') this._endedListeners.push(listener);
  }

  removeEventListener(type, listener) {
    if (type !== 'ended') return;
    this._endedListeners = this._endedListeners.filter((item) => item !== listener);
  }

  _rescheduleEnd() {
    let end = this._naturalEndAt ?? Infinity;
    if (this.stopAt != null) end = Math.min(end, this.stopAt);
    this.endAt = Number.isFinite(end) ? end : null;
  }

  _emitEnded() {
    if (this.ended) return;
    this.ended = true;
    this.context.ended.push(this);
    const event = { type: 'ended', target: this };
    if (typeof this.onended === 'function') this.onended(event);
    for (const listener of [...this._endedListeners]) listener(event);
  }

  start(when = this.context.currentTime, offset = 0) {
    const requestedTime = when ?? this.context.currentTime;
    const actualTime = Math.max(requestedTime, this.context.currentTime);
    this.startCalls.push({ when: requestedTime, offset, at: this.context.currentTime });
    this.context.started.push({
      source: this,
      when: requestedTime,
      startAt: actualTime,
      offset,
      at: this.context.currentTime,
    });
    this.started = true;
    this.startAt = actualTime;
    if (this.buffer && !this.loop) {
      const rate = Math.max(0.01, Math.abs(this.playbackRate.valueAt(actualTime)) || 1);
      const duration = Number.isFinite(this.buffer.duration) ? this.buffer.duration : 1;
      this._naturalEndAt = actualTime + duration / rate;
    }
    this._rescheduleEnd();
  }

  stop(when = this.context.currentTime) {
    const requestedTime = when ?? this.context.currentTime;
    const actualTime = Math.max(requestedTime, this.context.currentTime);
    this.stopCalls.push({ when: requestedTime, at: this.context.currentTime });
    this.context.stopped.push({
      source: this,
      when: requestedTime,
      at: this.context.currentTime,
    });
    this.stopAt = actualTime;
    this._rescheduleEnd();
  }
}

class FakeAudioContext {
  constructor(options = {}) {
    this.currentTime = 0;
    this.state = options.initialState ?? 'running';
    this.destination = { name: 'destination' };
    this.sources = [];
    this.gains = [];
    this.panners = [];
    this.started = [];
    this.stopped = [];
    this.ended = [];
    this.decodeCalls = [];
    this.resumeCalls = 0;
    this.suspendCalls = 0;
    this.closeCalls = 0;
    this._bufferDuration = options.bufferDuration ?? 1;
    this._rejectResume = options.rejectResume ?? false;
    this._resumeError = options.resumeError ?? new Error('resume failed');
    this._decodeFailures = new Set(options.decodeFailures ?? []);
  }

  createBufferSource() {
    const source = new FakeBufferSource(this);
    this.sources.push(source);
    return source;
  }

  createGain() {
    const gain = new FakeGain(this);
    this.gains.push(gain);
    return gain;
  }

  createStereoPanner() {
    const panner = new FakePanner(this);
    this.panners.push(panner);
    return panner;
  }

  decodeAudioData(data) {
    const url = data?.__url;
    this.decodeCalls.push(url);
    if (this._decodeFailures.has(url)) {
      return Promise.reject(new Error(`cannot decode ${url}`));
    }
    return Promise.resolve({
      duration: this._bufferDuration,
      url,
      data,
    });
  }

  suspend() {
    this.suspendCalls++;
    if (this.state !== 'closed') this.state = 'suspended';
    return Promise.resolve();
  }

  resume() {
    this.resumeCalls++;
    if (this._rejectResume) return Promise.reject(this._resumeError);
    if (this.state !== 'closed') this.state = 'running';
    return Promise.resolve();
  }

  close() {
    this.closeCalls++;
    this.state = 'closed';
    return Promise.resolve();
  }

  // Advance fake time and deliver onended for sources whose scheduled end has passed.
  advance(seconds = 0) {
    this.currentTime += seconds;
    const due = this.sources
      .filter((source) => (
        source.started && !source.ended && source.endAt != null
        && source.endAt <= this.currentTime + EPS
      ))
      .sort((a, b) => a.endAt - b.endAt);
    for (const source of due) source._emitEnded();
  }

  // Simulate a source finishing naturally right now.
  finish(source) {
    source.endAt = this.currentTime;
    source._emitEnded();
  }
}

function tagBuffer(url) {
  const buffer = new ArrayBuffer(8);
  buffer.__url = url;
  return buffer;
}

function startedSources(ctx) {
  return ctx.started.map((entry) => entry.source);
}

function latestSource(ctx) {
  const sources = startedSources(ctx);
  return sources[sources.length - 1];
}

function sourceBufferUrl(source) {
  return source.buffer?.url ?? null;
}

// Product of gain nodes on every path from source to destination, evaluated at a time.
function gainAt(ctx, source, time = ctx.currentTime) {
  const walk = (node, product, seen) => {
    if (node === ctx.destination) return product;
    if (!node || seen.has(node)) return 0;
    const nextSeen = new Set(seen);
    nextSeen.add(node);
    const nextProduct = node instanceof FakeGain ? product * node.gain.valueAt(time) : product;
    let total = 0;
    for (const destination of node.connections ?? []) {
      total += walk(destination, nextProduct, nextSeen);
    }
    return total;
  };
  return walk(source, 1, new Set());
}

// Pan value of a panner on a path to destination; 0 if no panner is present.
function panAt(ctx, source, time = ctx.currentTime) {
  const values = [];
  const walk = (node, seen) => {
    if (node === ctx.destination) return;
    if (!node || seen.has(node)) return;
    const nextSeen = new Set(seen);
    nextSeen.add(node);
    if (node instanceof FakePanner) values.push(node.pan.valueAt(time));
    for (const destination of node.connections ?? []) walk(destination, nextSeen);
  };
  walk(source, new Set());
  return values.length === 0 ? 0 : values[values.length - 1];
}

function audibleLoopSources(ctx) {
  return ctx.sources.filter((source) => (
    source.loop && source.started && !source.ended && source.stopCalls.length === 0
    && gainAt(ctx, source, ctx.currentTime) > 1e-4
  ));
}

// ---- harness --------------------------------------------------------------

function setup(options = {}) {
  const {
    files = { tap: ['tap.ogg'] },
    random = () => 0.5,
    maxVoices,
    fetchImpl,
    contextOptions = {},
    throwOnContext = false,
  } = options;

  const contexts = [];
  const contextCalls = [];
  const fetchCalls = [];
  const duckCalls = [];

  const context = () => {
    contextCalls.push(contexts.length);
    if (throwOnContext) throw new Error('AudioContext unavailable');
    const ctx = new FakeAudioContext(contextOptions);
    contexts.push(ctx);
    return ctx;
  };

  const fetchData = async (url) => {
    fetchCalls.push(url);
    if (fetchImpl) return fetchImpl(url);
    return tagBuffer(url);
  };

  const sfx = makeSfx({
    files,
    context,
    fetchData,
    random,
    maxVoices,
    onDuck: (level) => duckCalls.push(level),
  });

  return {
    sfx,
    files,
    contexts,
    contextCalls,
    fetchCalls,
    duckCalls,
    get ctx() { return contexts[contexts.length - 1]; },
  };
}

// ---- 1. silent before enable ---------------------------------------------

test('1. off by default: no context/fetch, play/loop safe', () => {
  const h = setup({ files: { tap: ['tap.ogg'], hum: ['hum.ogg'] } });
  const { sfx } = h;

  assert.equal(sfx.on, false);
  assert.equal(h.contextCalls.length, 0);
  assert.equal(h.fetchCalls.length, 0);

  let handle;
  assert.doesNotThrow(() => {
    assert.equal(sfx.play('tap'), null);
    handle = sfx.loop('hum', { gain: 0.5 });
  });
  assert.doesNotThrow(() => {
    handle.set(0.4, 1.2);
    handle.stop();
    handle.stop();
    handle.set(0.2, 0.8);
  });

  assert.equal(sfx.on, false);
  assert.equal(h.contextCalls.length, 0);
  assert.equal(h.fetchCalls.length, 0);
  assert.equal(h.contexts.length, 0);
});

// ---- 2. enabling loads once ---------------------------------------------

test('2. enable creates one context and fetches every url once, including parallel/re-enable', async () => {
  const files = {
    click: ['click-1.ogg', 'click-2.ogg'],
    step: ['step.ogg'],
  };
  const urls = [...files.click, ...files.step];
  const h = setup({ files });
  const { sfx } = h;

  const first = sfx.enable();
  const second = sfx.enable();
  assert.equal(typeof first.then, 'function');
  assert.equal(typeof second.then, 'function');
  await Promise.all([first, second]);

  assert.equal(sfx.on, true);
  assert.equal(h.contextCalls.length, 1);
  assert.equal(h.contexts.length, 1);
  assert.deepEqual([...h.fetchCalls].sort(), [...urls].sort());

  sfx.disable();
  assert.equal(sfx.on, false);
  await sfx.enable();

  assert.equal(sfx.on, true);
  assert.equal(h.contextCalls.length, 1);
  assert.equal(h.contexts.length, 1);
  assert.deepEqual([...h.fetchCalls].sort(), [...urls].sort());
});

// ---- 3. play options -----------------------------------------------------

test('3. play starts one source with default and custom options', async () => {
  const h = setup({ files: { beep: ['beep.ogg'] } });
  const { sfx } = h;
  await sfx.enable();
  const { ctx } = h;
  ctx.advance(2.5);
  const t0 = ctx.currentTime;

  const voice = sfx.play('beep');
  assert.ok(voice, 'play should return a truthy voice');
  assert.equal(ctx.started.length, 1);
  const first = ctx.started[0];
  assert.ok(Math.abs(first.when - t0) <= EPS, `default start time ${first.when} should be ${t0}`);
  assert.equal(first.source.loop, false);
  near(gainAt(ctx, first.source, t0), 1);
  near(first.source.playbackRate.valueAt(t0), 1);
  near(panAt(ctx, first.source, t0), 0);

  ctx.advance(0.2);
  const t1 = ctx.currentTime;
  const secondVoice = sfx.play('beep', {
    gain: 0.4,
    rate: 1.5,
    pan: -0.6,
    delay: 0.75,
  });
  assert.ok(secondVoice, 'play with options should return a truthy voice');
  assert.equal(ctx.started.length, 2);
  const second = ctx.started[1];
  const startAt = t1 + 0.75;
  assert.ok(Math.abs(second.when - startAt) <= 1e-6,
    `delayed start time ${second.when} should be ${startAt}`);
  near(gainAt(ctx, second.source, startAt), 0.4);
  near(second.source.playbackRate.valueAt(startAt), 1.5);
  near(panAt(ctx, second.source, startAt), -0.6);
});

// ---- 4. variant selection ------------------------------------------------

test('4. variants: two-plus never repeat back-to-back, single variant repeats', async () => {
  const multi = setup({ files: { step: ['step-1.ogg', 'step-2.ogg', 'step-3.ogg'] } });
  await multi.sfx.enable();
  for (let i = 0; i < 8; i++) {
    const voice = multi.sfx.play('step');
    assert.ok(voice, `play ${i} should start`);
    multi.ctx.advance(0.1);
  }
  const played = startedSources(multi.ctx).map(sourceBufferUrl);
  assert.equal(played.length, 8);
  assert.ok(played.every((url) => url && url.startsWith('step-')), 'each source should carry a step variant');
  for (let i = 1; i < played.length; i++) {
    assert.notEqual(played[i], played[i - 1], `variant repeated at plays ${i - 1} and ${i}: ${played.join(', ')}`);
  }

  const single = setup({ files: { step: ['only.ogg'] } });
  await single.sfx.enable();
  for (let i = 0; i < 3; i++) {
    assert.ok(single.sfx.play('step'), `single-variant play ${i} should start`);
    single.ctx.advance(0.1);
  }
  const singlePlayed = startedSources(single.ctx).map(sourceBufferUrl);
  assert.deepEqual(singlePlayed, ['only.ogg', 'only.ogg', 'only.ogg']);
});

// ---- 5. random spread ----------------------------------------------------

test('5. playbackRate is within ±4% and gain within ±10%; random 0.5 is exact', async () => {
  let randomValue = 0.5;
  const h = setup({
    files: { tone: ['tone.ogg'] },
    random: () => randomValue,
  });
  await h.sfx.enable();

  const readPlay = (nextRandom) => {
    randomValue = nextRandom;
    const t = h.ctx.currentTime;
    const voice = h.sfx.play('tone', { gain: 0.8, rate: 2 });
    assert.ok(voice, `play at random=${nextRandom} should start`);
    const source = latestSource(h.ctx);
    const gain = gainAt(h.ctx, source, t);
    const rate = source.playbackRate.valueAt(t);
    h.ctx.advance(0.2);
    return { gain, rate };
  };

  for (const r of [0, 0.25, 0.5, 0.75, 1]) {
    const { gain, rate } = readPlay(r);
    assert.ok(rate >= 2 * 0.96 - 1e-9 && rate <= 2 * 1.04 + 1e-9,
      `rate ${rate} outside ±4% at random=${r}`);
    assert.ok(gain >= 0.8 * 0.9 - 1e-9 && gain <= 0.8 * 1.1 + 1e-9,
      `gain ${gain} outside ±10% at random=${r}`);
  }

  const low = readPlay(0);
  const middle = readPlay(0.5);
  const high = readPlay(1);
  near(middle.rate, 2);
  near(middle.gain, 0.8);
  assert.ok(Math.abs(low.rate - high.rate) > 1e-6, 'random should visibly spread playbackRate');
  assert.ok(Math.abs(low.gain - high.gain) > 1e-6, 'random should visibly spread gain');
});

// ---- 6. minGap -----------------------------------------------------------

test('6. same-id repeats within minGap are dropped; other ids are unaffected', async () => {
  const h = setup({
    files: { tap: ['tap.ogg'], other: ['other.ogg'] },
  });
  await h.sfx.enable();

  assert.ok(h.sfx.play('tap'), 'first tap accepted');
  assert.equal(h.sfx.play('tap'), null, 'immediate repeat dropped');
  assert.equal(h.sfx.play('tap', { delay: 0.02 }), null, 'repeat 0.02s later dropped');
  assert.ok(h.sfx.play('other'), 'other id is not rate-limited by tap');
  assert.equal(startedSources(h.ctx).length, 2);

  h.ctx.advance(0.041);
  assert.ok(h.sfx.play('tap'), 'repeat after default 0.04s accepted');

  h.ctx.advance(0.25);
  assert.ok(h.sfx.play('tap', { minGap: 0.2 }), 'first play with minGap=0.2 accepted');
  h.ctx.advance(0.1);
  assert.equal(h.sfx.play('tap', { minGap: 0.2 }), null, 'repeat inside custom minGap dropped');
  h.ctx.advance(0.11);
  assert.ok(h.sfx.play('tap', { minGap: 0.2 }), 'repeat after custom minGap accepted');
});

// ---- 7. voice limit ------------------------------------------------------

test('7. voice limit steals the oldest one-shot only; loops are immune and onended frees slots', async () => {
  const h = setup({
    files: {
      a: ['a.ogg'],
      b: ['b.ogg'],
      c: ['c.ogg'],
      d: ['d.ogg'],
      hum: ['hum.ogg'],
    },
    maxVoices: 2,
  });
  await h.sfx.enable();
  const { ctx, sfx } = h;

  const hum = sfx.loop('hum', { gain: 0.5, fade: 0.05 });
  assert.ok(hum);
  const loopSource = ctx.sources.find((source) => source.loop);
  assert.ok(loopSource && loopSource.started, 'loop source should start');

  assert.ok(sfx.play('a'));
  const aSource = latestSource(ctx);
  ctx.advance(0.1);
  assert.ok(sfx.play('b'));
  const bSource = latestSource(ctx);
  assert.notEqual(bSource, aSource);

  assert.ok(sfx.play('c'), 'third one-shot accepted by stealing');
  const cSource = latestSource(ctx);
  assert.notEqual(cSource, bSource);
  assert.ok(aSource.stopCalls.length >= 1, 'oldest one-shot should be stopped');
  assert.equal(bSource.stopCalls.length, 0, 'newer one-shot should keep sounding');
  assert.equal(loopSource.stopCalls.length, 0, 'loop must never be stolen');
  assert.ok(gainAt(ctx, loopSource, ctx.currentTime) > 0, 'loop stays audible');

  ctx.finish(bSource);
  ctx.advance(0);
  assert.ok(sfx.play('d'), 'new play after a finished source starts');
  const dSource = latestSource(ctx);
  assert.notEqual(dSource, cSource);
  assert.equal(cSource.stopCalls.length, 0, 'still-active newer one-shot keeps its slot');
  assert.equal(dSource.stopCalls.length, 0, 'new one-shot did not need to be stopped');
  assert.equal(loopSource.stopCalls.length, 0, 'loop still untouched');
});

// ---- 8. broken variants --------------------------------------------------

test('8. fetch/decode failures remove only those variants; enable resolves and on stays true', async () => {
  const badFetch = 'mixed-bad-fetch.ogg';
  const badDecode = 'mixed-bad-decode.ogg';
  const files = {
    mixed: [badFetch, badDecode, 'mixed-good.ogg'],
    dead: ['dead-bad-fetch.ogg', 'dead-bad-decode.ogg'],
    good: ['good.ogg'],
  };
  const h = setup({
    files,
    fetchImpl: async (url) => {
      if (url.includes('bad-fetch')) throw new Error(`network failed for ${url}`);
      return tagBuffer(url);
    },
    contextOptions: { decodeFailures: [badDecode, 'dead-bad-decode.ogg'] },
  });
  const { sfx } = h;

  await assert.doesNotReject(sfx.enable());
  assert.equal(sfx.on, true);

  const allUrls = Object.values(files).flat();
  assert.deepEqual([...h.fetchCalls].sort(), [...allUrls].sort());

  assert.equal(sfx.play('dead'), null, 'id with no working variants returns null');
  assert.equal(startedSources(h.ctx).length, 0);

  for (let i = 0; i < 4; i++) {
    assert.ok(sfx.play('mixed'), `mixed play ${i} should work through its good variant`);
    h.ctx.advance(0.1);
  }
  const mixedPlayed = startedSources(h.ctx).map(sourceBufferUrl);
  assert.deepEqual(mixedPlayed, ['mixed-good.ogg', 'mixed-good.ogg', 'mixed-good.ogg', 'mixed-good.ogg']);

  assert.ok(sfx.play('good'));
  near(gainAt(h.ctx, latestSource(h.ctx), h.ctx.currentTime), 1);
  assert.equal(sourceBufferUrl(latestSource(h.ctx)), 'good.ogg');
});

// ---- 9. unknown id -------------------------------------------------------

test('9. unknown id: play returns null, loop returns a safe inert handle', async () => {
  const h = setup({ files: { known: ['known.ogg'] } });
  await h.sfx.enable();

  assert.equal(h.sfx.play('missing'), null);
  let handle;
  assert.doesNotThrow(() => { handle = h.sfx.loop('missing'); });
  assert.ok(handle, 'loop should return a handle even for unknown ids');
  assert.doesNotThrow(() => handle.set(0.3, 1.4));
  assert.doesNotThrow(() => handle.stop());
  assert.doesNotThrow(() => handle.stop());
  assert.doesNotThrow(() => handle.set(0.9, 2));
  assert.equal(h.ctx.started.length, 0);
});

// ---- 10. loops -----------------------------------------------------------

test('10. loop starts looped source, fades in, supports set, stop fades out then stops', async () => {
  const h = setup({ files: { hum: ['hum.ogg'] } });
  await h.sfx.enable();
  const { ctx, sfx } = h;
  const t0 = ctx.currentTime;

  const loop = sfx.loop('hum', { gain: 0.6, fade: 0.4 });
  assert.equal(ctx.started.length, 1);
  const entry = ctx.started[0];
  const source = entry.source;
  assert.equal(source.loop, true, 'loop source must have loop=true');
  assert.ok(Math.abs(entry.when - t0) <= EPS, 'loop should start now');

  near(gainAt(ctx, source, t0), 0, 1e-6);
  const mid = gainAt(ctx, source, t0 + 0.2);
  assert.ok(mid > 0 && mid < 0.6, `gain ${mid} should be inside the fade-in ramp`);
  near(gainAt(ctx, source, t0 + 0.4), 0.6);
  near(gainAt(ctx, source, t0 + 1.0), 0.6);

  ctx.advance(0.4);
  assert.doesNotThrow(() => loop.set(0.3, 1.5));
  ctx.advance(1);
  near(gainAt(ctx, source, ctx.currentTime), 0.3, 0.02);
  near(source.playbackRate.valueAt(ctx.currentTime), 1.5, 0.05);

  const stopStart = ctx.currentTime;
  assert.doesNotThrow(() => loop.stop());
  assert.equal(source.stopCalls.length, 1, 'stop should schedule exactly one source stop');
  near(source.stopCalls[0].when, stopStart + 0.25, 1e-5);
  const fadeMid = gainAt(ctx, source, stopStart + 0.125);
  assert.ok(fadeMid > 0 && fadeMid < 0.3, `gain ${fadeMid} should be inside the fade-out ramp`);
  near(gainAt(ctx, source, stopStart + 0.25), 0, 1e-6);

  // set after stop does nothing, including while the fade-out is still running
  loop.set(0.9, 2);
  near(gainAt(ctx, source, stopStart + 0.25), 0, 1e-6);
  ctx.advance(0.25);
  assert.ok(source.ended, 'source should have ended after the fade-out');
  near(source.playbackRate.valueAt(ctx.currentTime), 1.5, 0.05);

  assert.doesNotThrow(() => loop.stop());
  assert.doesNotThrow(() => loop.stop(0.5));
  ctx.advance(0.5);
  assert.ok(source.ended, 'second stop is harmless and does not revive the source');
  assert.equal(startedSources(ctx).length, 1, 'stopped loop must not restart');
});

test('10b. loop defaults: gain 1, fade 0.25; custom stop fade', async () => {
  const h = setup({ files: { hum: ['hum.ogg'] } });
  await h.sfx.enable();
  const { ctx, sfx } = h;
  const t0 = ctx.currentTime;

  const loop = sfx.loop('hum');
  const source = latestSource(ctx);
  assert.equal(source.loop, true);
  near(gainAt(ctx, source, t0), 0, 1e-6);
  near(gainAt(ctx, source, t0 + 0.25), 1, 1e-6);
  near(gainAt(ctx, source, t0 + 0.5), 1, 1e-6);

  ctx.advance(0.5);
  const stopStart = ctx.currentTime;
  loop.stop(0.1);
  assert.equal(source.stopCalls.length, 1);
  near(source.stopCalls[0].when, stopStart + 0.1, 1e-5);
  ctx.advance(0.1);
  assert.ok(source.ended, 'custom fade duration should control stop time');
});

// ---- 11. loops requested out of band ------------------------------------

test('11. loop while off or loading starts on enable with latest set values; stopped-before stays silent', async () => {
  // While off
  const off = setup({ files: { hum: ['hum.ogg'] } });
  const held = off.sfx.loop('hum', { gain: 0.8, fade: 0.2 });
  held.set(0.4, 1.25);
  held.set(0.3, 1.5);
  assert.equal(off.contextCalls.length, 0, 'loop while off must not create a context');
  assert.equal(off.fetchCalls.length, 0, 'loop while off must not fetch');

  await off.sfx.enable();
  assert.equal(off.ctx.started.length, 1, 'held loop should start after enable loads');
  const offSource = off.ctx.started[0].source;
  assert.equal(offSource.loop, true);
  off.ctx.advance(0.5);
  near(gainAt(off.ctx, offSource, off.ctx.currentTime), 0.3, 0.02);
  near(offSource.playbackRate.valueAt(off.ctx.currentTime), 1.5, 0.05);

  // While still loading
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const loading = setup({
    files: { hum: ['hum.ogg'] },
    fetchImpl: async (url) => {
      await gate;
      return tagBuffer(url);
    },
  });
  const enablePromise = loading.sfx.enable();
  const loadingLoop = loading.sfx.loop('hum', { gain: 0.7, fade: 0.2 });
  loadingLoop.set(0.5, 1.1);
  loadingLoop.set(0.25, 1.4);
  await tick();
  assert.equal(loading.ctx.started.length, 0, 'loading loop must wait for data');
  release();
  await enablePromise;
  assert.equal(loading.ctx.started.length, 1, 'loading loop should start once loaded');
  const loadingSource = loading.ctx.started[0].source;
  assert.equal(loadingSource.loop, true);
  loading.ctx.advance(0.5);
  near(gainAt(loading.ctx, loadingSource, loading.ctx.currentTime), 0.25, 0.02);
  near(loadingSource.playbackRate.valueAt(loading.ctx.currentTime), 1.4, 0.05);

  // Stopped before enable loads
  const cancelled = setup({ files: { hum: ['hum.ogg'] } });
  const cancelledLoop = cancelled.sfx.loop('hum', { gain: 0.6, fade: 0.1 });
  cancelledLoop.stop(0.05);
  await cancelled.sfx.enable();
  cancelled.ctx.advance(0.5);
  assert.deepEqual(audibleLoopSources(cancelled.ctx), [], 'stopped-before-load loop must not become audible');

  // Stopped while loading
  let releaseCancelled;
  const cancelGate = new Promise((resolve) => { releaseCancelled = resolve; });
  const cancelledLoading = setup({
    files: { hum: ['hum.ogg'] },
    fetchImpl: async (url) => {
      await cancelGate;
      return tagBuffer(url);
    },
  });
  const pendingEnable = cancelledLoading.sfx.enable();
  const pendingLoop = cancelledLoading.sfx.loop('hum', { gain: 0.6, fade: 0.1 });
  pendingLoop.set(0.4, 1.2);
  pendingLoop.stop(0.05);
  releaseCancelled();
  await pendingEnable;
  cancelledLoading.ctx.advance(0.5);
  assert.deepEqual(audibleLoopSources(cancelledLoading.ctx), [],
    'loop stopped while loading must not become audible');
});

// ---- 12. disable / re-enable --------------------------------------------

test('12. disable stops everything; held loops sound again after next enable', async () => {
  const h = setup({
    files: { tap: ['tap.ogg'], hum: ['hum.ogg'] },
  });
  await h.sfx.enable();
  const { ctx, sfx } = h;

  const loop = sfx.loop('hum', { gain: 0.5, fade: 0.1 });
  ctx.advance(0.5);
  assert.ok(sfx.play('tap'));
  assert.equal(ctx.started.length, 2);
  const before = [...ctx.started];
  const loopSource = before.find((entry) => entry.source.loop).source;
  const tapSource = before.find((entry) => !entry.source.loop).source;

  sfx.disable();
  assert.equal(sfx.on, false);
  assert.equal(sfx.play('tap'), null, 'play after disable returns null');
  assert.equal(ctx.started.length, 2, 'play after disable must not start a source');
  assert.ok(loopSource.stopCalls.length >= 1, 'disable must stop loop');
  assert.ok(tapSource.stopCalls.length >= 1, 'disable must stop one-shot');
  ctx.advance(1);
  assert.ok(loopSource.ended, 'old loop source should be stopped');
  assert.ok(tapSource.ended, 'one-shot should be stopped');

  const countBeforeEnable = ctx.started.length;
  await sfx.enable();
  assert.equal(sfx.on, true);
  assert.equal(h.contextCalls.length, 1, 're-enable reuses the single context');
  assert.equal(h.fetchCalls.length, 2, 're-enable does not fetch again');
  const restarted = ctx.started.slice(countBeforeEnable);
  assert.equal(restarted.length, 1, 'held loop, and only the loop, should restart');
  const newLoopSource = restarted[0].source;
  assert.equal(newLoopSource.loop, true);
  assert.equal(newLoopSource.stopCalls.length, 0);
  ctx.advance(0.5);
  near(gainAt(ctx, newLoopSource, ctx.currentTime), 0.5, 0.02);

  assert.ok(sfx.play('tap'), 'one-shots work again after re-enable');
  assert.ok(loop);
});

// ---- 13. disable during loading -----------------------------------------

test('13. disable during loading: loading finishes silently', async () => {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const h = setup({
    files: { tap: ['tap.ogg'], hum: ['hum.ogg'] },
    fetchImpl: async (url) => {
      await gate;
      return tagBuffer(url);
    },
  });
  const pending = h.sfx.enable();
  h.sfx.loop('hum', { gain: 0.5 });
  h.sfx.play('tap');
  h.sfx.disable();
  assert.equal(h.sfx.on, false);

  release();
  await assert.doesNotReject(pending);
  await tick();

  assert.equal(h.sfx.on, false);
  assert.equal(h.ctx.started.length, 0, 'no source may start after disable during loading');
  h.ctx.advance(0.5);
  assert.deepEqual(audibleLoopSources(h.ctx), []);
  assert.equal(h.sfx.play('tap'), null);
});

// ---- 14. hidden ----------------------------------------------------------

test('14. hidden suspends; unhide resumes only when on; play is blocked while hidden', async () => {
  const h = setup({ files: { tap: ['tap.ogg'] } });
  await h.sfx.enable();
  const { ctx, sfx } = h;

  sfx.hidden(true);
  await tick();
  assert.equal(ctx.state, 'suspended');
  assert.ok(ctx.suspendCalls >= 1, 'hidden(true) should suspend the context');
  assert.equal(sfx.play('tap'), null, 'play while hidden returns null');
  assert.equal(ctx.started.length, 0);

  sfx.hidden(false);
  await tick();
  assert.equal(ctx.state, 'running');
  assert.ok(ctx.resumeCalls >= 1, 'hidden(false) while on should resume');
  ctx.advance(0.1);
  assert.ok(sfx.play('tap'), 'play works after unhide');

  sfx.disable();
  assert.equal(sfx.on, false);
  sfx.hidden(true);
  await tick();
  assert.equal(ctx.state, 'suspended');
  const resumesBefore = ctx.resumeCalls;
  sfx.hidden(false);
  await tick();
  assert.equal(ctx.state, 'suspended', 'hidden(false) while off must not resume');
  assert.equal(ctx.resumeCalls, resumesBefore, 'no resume call while off');
});

// ---- 15. hush ------------------------------------------------------------

test('15. hush fades out one-shots (including delayed) and leaves loops running', async () => {
  const h = setup({
    files: { tap: ['tap.ogg'], late: ['late.ogg'], hum: ['hum.ogg'] },
  });
  await h.sfx.enable();
  const { ctx, sfx } = h;

  const loop = sfx.loop('hum', { gain: 0.5, fade: 0.1 });
  assert.ok(loop);
  ctx.advance(0.5);
  const loopSource = ctx.sources.find((source) => source.loop);
  const loopGainBefore = gainAt(ctx, loopSource, ctx.currentTime);

  assert.ok(sfx.play('tap'));
  const tapSource = latestSource(ctx);
  assert.ok(sfx.play('late', { delay: 0.6 }));
  const lateSource = latestSource(ctx);
  const lateEntry = ctx.started.find((entry) => entry.source === lateSource);
  const hushTime = ctx.currentTime;
  const tapGainBefore = gainAt(ctx, tapSource, hushTime);
  assert.ok(lateEntry.when >= hushTime + 0.59, 'delayed source should be scheduled in the future');

  assert.doesNotThrow(() => { sfx.hush(); });
  assert.ok(tapSource.stopCalls.length >= 1, 'immediate one-shot must be stopped');
  assert.ok(lateSource.stopCalls.length >= 1, 'delayed one-shot must be stopped');
  const tapStopWhen = tapSource.stopCalls[0].when;
  const tapFade = tapStopWhen - hushTime;
  assert.ok(tapFade > 0 && tapFade <= 0.2, `hush fade ${tapFade} should be short and non-zero`);
  assert.ok(lateSource.stopCalls[0].when < lateEntry.when,
    'delayed one-shot must be stopped before its scheduled start');

  const tapMid = gainAt(ctx, tapSource, hushTime + tapFade / 2);
  assert.ok(tapMid > 0 && tapMid < tapGainBefore, `one-shot gain ${tapMid} should fade down`);
  const tapEndGain = gainAt(ctx, tapSource, tapStopWhen);
  assert.ok(tapEndGain < tapMid, `one-shot gain ${tapEndGain} should keep fading down`);

  ctx.advance(tapFade + 0.05);
  assert.ok(tapSource.ended, 'immediate one-shot should end after the short fade');
  assert.equal(loopSource.stopCalls.length, 0, 'hush must not stop loops');
  assert.ok(gainAt(ctx, loopSource, ctx.currentTime) > 0.4, 'loop should keep sounding');
  assert.ok(loopGainBefore > 0.4);

  ctx.advance(1);
  assert.ok(lateSource.ended, 'delayed one-shot must never sound');
  assert.equal(loopSource.stopCalls.length, 0, 'loop still keeps going');
  assert.ok(gainAt(ctx, loopSource, ctx.currentTime) > 0.4);
});

// ---- 16. ducking ---------------------------------------------------------

test('16. ducking: onDuck(<1) for duck voices, restored on last end/stop, not for normal sounds', async () => {
  const h = setup({ files: { one: ['one.ogg'], two: ['two.ogg'], music: ['music.ogg'] } });
  await h.sfx.enable();
  const { ctx, sfx, duckCalls } = h;

  const callsBeforeOrdinary = duckCalls.length;
  assert.ok(sfx.play('music'));
  const ordinary = latestSource(ctx);
  assert.equal(duckCalls.length, callsBeforeOrdinary, 'ordinary play must not duck');
  ctx.finish(ordinary);
  await tick();
  assert.equal(duckCalls.length, callsBeforeOrdinary, 'ordinary end must not call onDuck');

  assert.ok(sfx.play('one', { duck: true }));
  const first = latestSource(ctx);
  assert.ok(duckCalls.length >= 1, 'duck voice should call onDuck');
  assert.ok(duckCalls[duckCalls.length - 1] < 1, 'duck level must be below 1');
  assert.ok(duckCalls[duckCalls.length - 1] >= 0, 'duck level must be a volume factor');

  ctx.advance(0.1);
  assert.ok(sfx.play('two', { duck: true }));
  const second = latestSource(ctx);
  ctx.finish(first);
  await tick();
  assert.ok(duckCalls[duckCalls.length - 1] < 1,
    'ducking must stay while another duck voice is still active');
  ctx.finish(second);
  await tick();
  assert.equal(duckCalls[duckCalls.length - 1], 1,
    'last duck voice ending should restore onDuck(1)');

  // Last duck voice stopped rather than naturally ended.
  const stoppedCase = setup({ files: { one: ['one.ogg'] } });
  await stoppedCase.sfx.enable();
  assert.ok(stoppedCase.sfx.play('one', { duck: true }));
  const duckSource = latestSource(stoppedCase.ctx);
  assert.ok(stoppedCase.duckCalls.at(-1) < 1);
  stoppedCase.sfx.hush();
  stoppedCase.ctx.advance(0.3);
  await tick();
  assert.ok(duckSource.stopCalls.length >= 1);
  assert.equal(stoppedCase.duckCalls.at(-1), 1,
    'stopping last duck voice should restore onDuck(1)');
});

// ---- 17. destroy ---------------------------------------------------------

test('17. destroy stops all sources, closes context, later calls are safe', async () => {
  const h = setup({ files: { tap: ['tap.ogg'], hum: ['hum.ogg'] } });
  await h.sfx.enable();
  const { ctx, sfx } = h;
  sfx.loop('hum', { gain: 0.5 });
  ctx.advance(0.1);
  sfx.play('tap');
  const allStarted = startedSources(ctx);
  assert.equal(allStarted.length, 2);

  await sfx.destroy();
  assert.equal(ctx.closeCalls, 1, 'destroy should close the context once');
  assert.equal(ctx.state, 'closed');
  for (const source of allStarted) {
    assert.ok(source.stopCalls.length >= 1, 'destroy should stop every source');
  }
  ctx.advance(1);
  for (const source of allStarted) {
    assert.ok(source.ended, 'every source should be ended after destroy');
  }

  assert.equal(sfx.on, false);
  assert.equal(sfx.play('tap'), null);
  let handle;
  assert.doesNotThrow(() => { handle = sfx.loop('hum'); });
  assert.doesNotThrow(() => {
    handle.set(0.5, 1.2);
    handle.stop();
    handle.stop();
  });
  assert.doesNotThrow(() => sfx.hush());
  assert.doesNotThrow(() => sfx.hidden(true));
  assert.doesNotThrow(() => sfx.hidden(false));
  assert.doesNotThrow(() => sfx.disable());
  assert.doesNotThrow(() => sfx.destroy());
  await assert.doesNotReject(Promise.resolve().then(() => sfx.enable()));
  assert.equal(sfx.play('tap'), null);
  assert.equal(ctx.closeCalls, 1, 'repeated destroy/enable must not close twice');
});

// ---- 18. setup failures --------------------------------------------------

test('18a. context() throwing: enable resolves, on stays false, nothing throws', async () => {
  const h = setup({
    files: { tap: ['tap.ogg'] },
    throwOnContext: true,
  });
  let pending;
  assert.doesNotThrow(() => { pending = h.sfx.enable(); });
  assert.ok(pending && typeof pending.then === 'function');
  await assert.doesNotReject(pending);

  assert.equal(h.sfx.on, false);
  assert.equal(h.contexts.length, 0);
  assert.equal(h.sfx.play('tap'), null);
  let handle;
  assert.doesNotThrow(() => { handle = h.sfx.loop('tap'); });
  assert.doesNotThrow(() => {
    handle.set(0.5, 1.2);
    handle.stop();
  });
});

test('18b. resume() rejecting: enable resolves, on stays false, nothing throws', async () => {
  const h = setup({
    files: { tap: ['tap.ogg'] },
    contextOptions: { initialState: 'suspended', rejectResume: true },
  });
  let pending;
  assert.doesNotThrow(() => { pending = h.sfx.enable(); });
  assert.ok(pending && typeof pending.then === 'function');
  await assert.doesNotReject(pending);

  assert.equal(h.sfx.on, false);
  assert.ok(h.ctx.resumeCalls >= 1, 'enable should attempt to resume the new context');
  assert.equal(h.ctx.started.length, 0);
  assert.equal(h.sfx.play('tap'), null);
  assert.doesNotThrow(() => h.sfx.hush());
});
