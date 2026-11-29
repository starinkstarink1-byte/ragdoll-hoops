import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

function loadGame() {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const match = html.match(/<script>([\\s\\S]*?)<\\/script>/);
  assert.ok(match, 'index.html should contain an inline game script');
  const script = match[1];
  new vm.Script(script, { filename: 'index.html inline script' });

  const elements = new Map();
  const getElementById = (id) => {
    if (!elements.has(id)) elements.set(id, {
      style: {}, textContent: '', innerHTML: '', onclick: null,
      addEventListener() {},
    });
    return elements.get(id);
  };
  const timeouts = [];
  const clearedTimeouts = [];
  const sandbox = {
    document: {
      querySelector() { return { getContext() { return {}; } }; },
      getElementById,
    },
    addEventListener() {},
    requestAnimationFrame() {},
    setTimeout(fn, ms) {
      const id = timeouts.length + 1;
      timeouts.push({ id, fn, ms });
      return id;
    },
    clearTimeout(id) { clearedTimeouts.push(id); },
    console,
    Math,
  };
  vm.createContext(sandbox);
  vm.runInContext(script, sandbox, { filename: 'index.html inline script' });
  return { sandbox, timeouts, clearedTimeouts };
}

test('inline game script parses and boots without a browser DOM', () => {
  assert.doesNotThrow(() => loadGame());
});

test('a clean downward passage through the left hoop awards the opposing side', () => {
  const { sandbox } = loadGame();
  vm.runInContext("active=true; ball={x:100,y:214,vx:0,vy:2,r:19}; rimTouchAge=999;", sandbox);
  vm.runInContext('physics()', sandbox);
  assert.equal(vm.runInContext('score[1]', sandbox), 1);
  assert.equal(vm.runInContext('active', sandbox), false);
});

test('a rim contact on the current step cannot score', () => {
  const { sandbox } = loadGame();
  vm.runInContext("active=true; ball={x:124,y:214,vx:0,vy:1,r:19}; rimTouchAge=999;", sandbox);
  vm.runInContext('physics()', sandbox);
  assert.equal(vm.runInContext('score[0]+score[1]', sandbox), 0);
  assert.equal(vm.runInContext('rimTouchAge', sandbox), 0);
});

test('a rim contact on the immediately previous step cannot score', () => {
  const { sandbox } = loadGame();
  vm.runInContext("active=true; ball={x:100,y:214,vx:0,vy:1,r:19}; rimTouchAge=0;", sandbox);
  vm.runInContext('physics()', sandbox);
  assert.equal(vm.runInContext('score[0]+score[1]', sandbox), 0);
});

test('a later clean attempt is not blocked by an old rim contact', () => {
  const { sandbox } = loadGame();
  vm.runInContext("active=true; ball={x:100,y:214,vx:0,vy:1,r:19}; rimTouchAge=2;", sandbox);
  vm.runInContext('physics()', sandbox);
  assert.equal(vm.runInContext('score[1]', sandbox), 1);
});

test('the backboard pushes the ball back toward the court', () => {
  const { sandbox } = loadGame();
  vm.runInContext("active=true; ball={x:61,y:180,vx:-3,vy:0,r:19}; rimTouchAge=999;", sandbox);
  vm.runInContext('physics()', sandbox);
  assert.ok(vm.runInContext('ball.vx', sandbox) > 0);
});

test('point() cannot award twice during the same stopped play', () => {
  const { sandbox } = loadGame();
  vm.runInContext('active=true; point(0); point(1);', sandbox);
  assert.equal(vm.runInContext('score[0]', sandbox), 1);
  assert.equal(vm.runInContext('score[1]', sandbox), 0);
});

test('reset cancels a pending next-round timer', () => {
  const { sandbox, timeouts, clearedTimeouts } = loadGame();
  vm.runInContext('active=true; point(0);', sandbox);
  assert.equal(timeouts.length, 1);
  vm.runInContext('reset()', sandbox);
  assert.deepEqual(clearedTimeouts, [timeouts[0].id]);
});
