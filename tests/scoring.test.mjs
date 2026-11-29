import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const match = html.match(/<script>([\s\S]*?)<\/script>/i);
assert.ok(match, "index.html must contain the game script");
const source = match[1];

function createGame() {
  const elements = new Map();
  const getElement = (id) => {
    if (!elements.has(id)) elements.set(id, {
      textContent: "", innerHTML: "", style: {}, onclick: null, listeners: {},
      addEventListener() {},
      setPointerCapture() {},
    });
    return elements.get(id);
  };
  const canvas = { getContext: () => ({ scale() {} }) };
  const timers = { scheduled: [], cleared: [] };
  const sandbox = {
    __now: 0,
    listeners: {},
    performance: { now() { return sandbox.__now; } },
    document: {
      querySelector: () => canvas,
      getElementById: getElement,
    },
    addEventListener(type, handler) { this.listeners[type] = handler; },
    requestAnimationFrame() {},
    setTimeout(callback, delay) {
      const id = timers.scheduled.length + 1;
      timers.scheduled.push({ id, callback, delay });
      return id;
    },
    clearTimeout(id) { timers.cleared.push(id); },
    console,
  };
  const context = vm.createContext(sandbox);
  vm.runInContext("globalThis.addEventListener = (type, handler) => { globalThis.listeners[type] = handler; };", context);
  const instrumented = source + `
    globalThis.__test = {
      physics, point, reset, beginCharge, releaseShot, ai, jump, startTournament, launchTournamentMatch, finishGame, handleBallOut, chooseMutation,
      setActive(value) { active = value; },
      dispatch(type, event) { globalThis.listeners[type]?.(event); },
      setNow(value) { globalThis.__now = value; },
      setRimTouchAge(value) { rimTouchAge = value; },
      setScore(values) { score = [...values]; },
      setTime(value) { time = value; },
      setOvertime(value) { overtime = value; },
      setMode(value) { mode = value; },
      setAiClock(value) { aiClock = value; },
      setBall(values) { Object.assign(ball, values); },
      setMutation(id) { mutation = MUTATIONS.find(m => m.id === id) || MUTATIONS[0]; },
      setPlayerPosition(i, x, y) { players[i].x = x; players[i].y = y; },
      setPlayersAway() {
        players[0].x = 250; players[0].y = 400;
        players[1].x = 700; players[1].y = 400;
      },
      setPlayersGrounded() { players.forEach(p => { p.y = 443; p.vy = 0; p.jump = false; }); },
      state() {
        return {
          score: score.join(","), active, ball: { ...ball }, chargeOwner, charge, mode, aiShotCooldown, aiClock, tournament: tournament ? JSON.parse(JSON.stringify(tournament)) : null, mutation: {id:mutation.id,name:mutation.name,points:mutation.points,gravity:mutation.gravity,friction:mutation.friction}, roundIndex,
          players: players.map(p => ({ x: p.x, y: p.y, vx: p.vx, vy: p.vy, team: p.team, slot: p.slot, jump: p.jump, arm: p.arm })),
          statusText: document.getElementById("status").textContent,
          rimTouchAge, roundTimer, time, overtime,
          overlayHtml: document.getElementById("overlay").innerHTML,
        };
      },
    };
  `;
  new vm.Script(instrumented, { filename: "index.html" }).runInContext(context);
  return { game: context.__test, timers, elements };
}

test("game script parses as valid JavaScript", () => {
  assert.doesNotThrow(() => new vm.Script(source));
});

test("a clean downward crossing through the opening scores once", () => {
  const { game } = createGame();
  game.setActive(true);
  game.setPlayersAway();
  game.setBall({ x: 100, y: 210, vx: 0, vy: 5 });
  game.physics();
  assert.equal(game.state().score, "0,1");
});

test("an upward crossing does not score", () => {
  const { game } = createGame();
  game.setActive(true);
  game.setPlayersAway();
  game.setBall({ x: 100, y: 220, vx: 0, vy: -10 });
  game.physics();
  assert.equal(game.state().score, "0,0");
});

test("rim contact is detected and a rim graze does not score", () => {
  const { game } = createGame();
  game.setActive(true);
  game.setPlayersAway();
  game.setBall({ x: 71, y: 195, vx: 0, vy: 5 });
  game.physics();
  assert.equal(game.state().rimTouchAge, 0);
  assert.equal(game.state().score, "0,0");
});

test("the one-step rim-contact grace window blocks an immediate crossing", () => {
  const { game } = createGame();
  game.setActive(true);
  game.setPlayersAway();
  game.setRimTouchAge(0);
  game.setBall({ x: 100, y: 210, vx: 0, vy: 5 });
  game.physics();
  assert.equal(game.state().score, "0,0");
  assert.equal(game.state().rimTouchAge, 1);
});

test("the backboard collision sends an incoming ball back toward the court", () => {
  const { game } = createGame();
  game.setActive(true);
  game.setPlayersAway();
  game.setBall({ x: 80, y: 180, vx: -8, vy: 0 });
  game.physics();
  assert.ok(game.state().ball.vx > 0, "horizontal velocity should reverse");
});

test("the scoring guard prevents duplicate points while a round is paused", () => {
  const { game } = createGame();
  game.setActive(true);
  game.point(0);
  game.point(0);
  assert.equal(game.state().score, "1,0");
});

test("reset clears a pending next-round timer", () => {
  const { game, timers } = createGame();
  game.setActive(true);
  game.point(0);
  assert.equal(timers.scheduled.length, 1);
  game.reset();
  assert.deepEqual(timers.cleared, [timers.scheduled[0].id]);
  assert.equal(game.state().roundTimer, null);
});


test("a rim-contact age of one blocks scoring and age two allows it", () => {
  const blocked = createGame();
  blocked.game.setActive(true);
  blocked.game.setPlayersAway();
  blocked.game.setRimTouchAge(0);
  blocked.game.setBall({ x: 100, y: 210, vx: 0, vy: 5 });
  blocked.game.physics();
  assert.equal(blocked.game.state().score, "0,0");

  const allowed = createGame();
  allowed.game.setActive(true);
  allowed.game.setPlayersAway();
  allowed.game.setRimTouchAge(1);
  allowed.game.setBall({ x: 100, y: 210, vx: 0, vy: 5 });
  allowed.game.physics();
  assert.equal(allowed.game.state().score, "0,1");
});

test("a clean crossing through the right hoop awards Blue", () => {
  const { game } = createGame();
  game.setActive(true);
  game.setPlayersAway();
  game.setBall({ x: 860, y: 210, vx: 0, vy: 5 });
  game.physics();
  assert.equal(game.state().score, "1,0");
});

test("the match timer ending awards the winner without inventing a point", () => {
  const { game } = createGame();
  game.setActive(true);
  game.setPlayersAway();
  game.setScore([1, 0]);
  game.setTime(0.001);
  game.setBall({ x: 480, y: 200, vx: 0, vy: 0 });
  game.physics();
  assert.equal(game.state().score, "1,0");
  assert.equal(game.state().active, false);
  assert.match(game.state().overlayHtml, /BLUE/);
});

test("the match timer does not restart after an ordinary basket", () => {
  const { game } = createGame();
  game.setActive(true);
  game.setTime(37);
  game.point(1);
  game.reset();
  assert.equal(game.state().time, 37);
});

test("the next basket wins during overtime", () => {
  const { game } = createGame();
  game.setActive(true);
  game.setOvertime(true);
  game.point(1);
  assert.equal(game.state().score, "0,1");
  assert.equal(game.state().active, false);
  assert.match(game.state().overlayHtml, /RED/);
});


test("a real rim contact blocks the next crossing, then the grace expires", () => {
  const { game } = createGame();
  game.setActive(true);
  game.setPlayersAway();
  game.setBall({ x: 125, y: 195, vx: 0, vy: 5 });
  game.physics();
  assert.equal(game.state().rimTouchAge, 0, "first frame should hit the rim");

  game.setBall({ x: 100, y: 210, vx: 0, vy: 5 });
  game.physics();
  assert.equal(game.state().rimTouchAge, 1);
  assert.equal(game.state().score, "0,0", "age one must block");

  game.setBall({ x: 100, y: 210, vx: 0, vy: 5 });
  game.physics();
  assert.equal(game.state().rimTouchAge, 2);
  assert.equal(game.state().score, "0,1", "age two may score");
});

test("a tied match enters overtime when the 60-second clock expires", () => {
  const { game } = createGame();
  game.setActive(true);
  game.setPlayersAway();
  game.setScore([0, 0]);
  game.setTime(0.001);
  game.setBall({ x: 480, y: 200, vx: 0, vy: 0 });
  game.physics();
  assert.equal(game.state().overtime, true);
  assert.equal(game.state().time, 60);
  assert.equal(game.state().active, true);
  assert.match(game.state().statusText, /OVERTIME/);
});


test("the ball starts free so it receives gravity and can be contested", () => {
  const { game } = createGame();
  assert.equal(game.state().ball.owner, -1);
  game.setActive(true);
  game.setBall({ x: 480, y: 230, vx: 0, vy: 0 });
  const before = game.state().ball.y;
  game.physics();
  assert.ok(game.state().ball.y > before);
});

test("holding a shot claims a nearby ball and release launches it toward the hoop", () => {
  const { game } = createGame();
  game.setActive(true);
  game.setPlayersAway();
  game.setBall({ x: 250, y: 370, vx: 0, vy: 0 });
  game.beginCharge(0);
  assert.equal(game.state().chargeOwner, 0);
  assert.equal(game.state().ball.owner, 0);
  for (let i = 0; i < 45; i++) game.physics();
  game.releaseShot(0);
  const state = game.state();
  assert.equal(state.chargeOwner, -1);
  assert.equal(state.ball.owner, -1);
  assert.ok(state.ball.vx > 0, "Blue shot should travel toward the right hoop");
  assert.ok(state.ball.vy < 0, "shot should launch upward");
});

test("releasing a charged shot near the rim triggers a dunk", () => {
  const { game } = createGame();
  game.setActive(true);
  game.setPlayerPosition(0, 780, 400);
  game.setBall({ x: 780, y: 370, vx: 0, vy: 0 });
  game.beginCharge(0);
  game.releaseShot(0);
  const state = game.state();
  assert.equal(state.ball.owner, -1);
  assert.ok(state.ball.y < 215);
  assert.ok(state.ball.vy > 0, "dunk release should drive the ball down through the rim");
  assert.match(state.statusText, /DUNK/);
});

test("the solo CPU releases its charged shot instead of holding the ball forever", () => {
  const { game } = createGame();
  game.setActive(true);
  game.setMode("solo");
  game.setPlayersAway();
  game.setBall({ x: 700, y: 370, vx: 0, vy: 0 });
  game.ai();
  assert.equal(game.state().chargeOwner, 1);
  for (let i = 0; i < 53; i++) game.ai();
  const state = game.state();
  assert.equal(state.chargeOwner, -1);
  assert.equal(state.ball.owner, -1);
  assert.ok(state.ball.vx < 0, "Red CPU shot should travel toward the left hoop");
  assert.ok(state.aiShotCooldown > 0, "CPU should have a short cooldown after releasing");
  game.ai();
  assert.equal(game.state().chargeOwner, -1, "CPU must not instantly reclaim its own shot");
});


test("a steal transfers the active charge to the new team and keeps the ball attached", () => {
  const { game } = createGame();
  game.setActive(true);
  game.setPlayerPosition(0, 730, 443);
  game.setPlayerPosition(2, 900, 443);
  game.setPlayerPosition(3, 900, 443);
  game.setBall({ x: 700, y: 413, vx: 0, vy: 0 });
  game.beginCharge(1);
  game.jump(0);
  game.physics();
  const stolen = game.state();
  assert.equal(stolen.ball.owner, 0);
  assert.equal(stolen.chargeOwner, 0);
  assert.match(stolen.statusText, /STEAL/);
  const thief = stolen.players.find(p => p.team === 0 && p.slot === 0);
  assert.equal(stolen.ball.x, thief.x + 22, "stolen ball should be held in front of the thief");
  assert.equal(stolen.ball.y, thief.y - 74, "stolen ball should stay at hand height");
  game.physics();
  const next = game.state();
  assert.equal(next.ball.x, thief.x + 22, "ball should follow the thief's previous-frame position");
  assert.equal(next.ball.y, thief.y - 74, "ball should follow the thief vertically");
});

test("a CPU steal resets its shot timer before releasing the stolen ball", () => {
  const { game } = createGame();
  game.setActive(true);
  game.setMode("solo");
  game.setPlayerPosition(0, 300, 443);
  game.setPlayerPosition(1, 100, 443);
  game.setPlayerPosition(2, 320, 443);
  game.setPlayerPosition(3, 800, 443);
  game.setBall({ x: 300, y: 413, vx: 0, vy: 0 });
  game.beginCharge(0);
  game.setAiClock(50);
  game.jump(1);
  game.physics();
  assert.equal(game.state().ball.owner, 1);
  assert.equal(game.state().chargeOwner, 1);
  assert.equal(game.state().aiClock, 0);
  for (let i = 0; i < 20; i++) game.physics();
  assert.equal(game.state().chargeOwner, 1, "CPU must keep charging after a steal");
  assert.equal(game.state().aiClock, 20, "CPU should use a fresh post-steal shot timer");
});

test("a held ball cannot score by crossing the hoop height without a release", () => {
  const { game } = createGame();
  game.setActive(true);
  game.setPlayersAway();
  game.setBall({ x: 100, y: 210, vx: 0, vy: 5, owner: 0 });
  game.physics();
  assert.equal(game.state().score, "0,0");
});


test("releasing outside dunk range launches a normal jumper", () => {
  const { game } = createGame();
  game.setActive(true);
  game.setPlayerPosition(0, 250, 443);
  game.setBall({ x: 250, y: 413, vx: 0, vy: 0 });
  game.beginCharge(0);
  for (let i = 0; i < 30; i++) game.physics();
  game.releaseShot(0);
  const state = game.state();
  assert.equal(state.chargeOwner, -1);
  assert.equal(state.ball.owner, -1);
  assert.ok(state.ball.vx > 0, "out-of-range release should travel toward the hoop");
  assert.ok(state.ball.vy < 0, "released jumper should travel upward");
  assert.match(state.statusText, /SHOT/);
});

test("releasing ArrowUp in solo mode cannot interrupt the CPU's shot", () => {
  const { game } = createGame();
  game.setActive(true);
  game.setMode("solo");
  game.setBall({ x: 700, y: 410, vx: 0, vy: 0 });
  game.beginCharge(1);
  assert.equal(game.state().chargeOwner, 1);
  game.dispatch("keyup", { key: "ArrowUp" });
  assert.equal(game.state().chargeOwner, 1);
  assert.equal(game.state().ball.owner, 1);
});

test("each team has two players and one jump input moves both together", () => {
  const { game } = createGame();
  game.setActive(true);
  game.jump(0);
  const blue = game.state().players.filter(p => p.team === 0);
  assert.equal(blue.length, 2);
  assert.ok(blue.every(p => p.vy < 0 && p.jump && p.arm > 0));
});

test("shot release uses a green timing window instead of a power threshold", () => {
  const { game } = createGame();
  game.setActive(true);
  game.setPlayersAway();
  game.setBall({ x: 250, y: 370, vx: 0, vy: 0 });
  game.beginCharge(0);
  game.setNow((.72 / 1.35) * 1000);
  game.releaseShot(0);
  assert.match(game.state().statusText, /PERFECT SHOT/);
});

test("a jumping team member can steal a nearby opponent-owned ball", () => {
  const { game } = createGame();
  game.setActive(true);
  game.setBall({ x: 210, y: 410, vx: 0, vy: 0, owner: 1 });
  game.setPlayerPosition(0, 200, 443);
  game.jump(0);
  game.physics();
  assert.equal(game.state().ball.owner, 0);
  assert.match(game.state().statusText, /STEAL/);
});


test("Classic Cup runs a three-round knockout and crowns Blue Crew", () => {
  const { game } = createGame();
  game.startTournament("classic");
  assert.equal(game.state().tournament.stage, "QUARTER-FINAL");
  assert.equal(game.state().mode, "solo");
  game.finishGame(0);
  assert.equal(game.state().tournament.stage, "SEMI-FINAL");
  game.launchTournamentMatch();
  game.finishGame(0);
  assert.equal(game.state().tournament.stage, "FINAL");
  game.launchTournamentMatch();
  game.finishGame(0);
  assert.equal(game.state().tournament, null);
  assert.match(game.state().overlayHtml, /CUP CHAMPIONS/);
});

test("Classic Cup eliminates Blue Crew after a lost knockout match", () => {
  const { game } = createGame();
  game.startTournament("classic");
  game.finishGame(1);
  assert.equal(game.state().tournament, null);
  assert.match(game.state().overlayHtml, /ELIMINATED/);
});

test("Champions League records group points and advances through fixtures", () => {
  const { game } = createGame();
  game.startTournament("ucl");
  assert.equal(game.state().tournament.stage, "GROUP STAGE");
  assert.equal(game.state().tournament.matchIndex, 0);
  game.finishGame(0);
  assert.equal(game.state().tournament.groupPoints, 3);
  assert.equal(game.state().tournament.matchIndex, 1);
  assert.equal(game.state().tournament.currentOpponent, "RIVER FC");
  game.launchTournamentMatch();
  game.finishGame(0);
  assert.equal(game.state().tournament.groupPoints, 6);
  assert.equal(game.state().tournament.matchIndex, 2);
});

test("Champions League advances group qualifiers to a semi-final and final", () => {
  const { game } = createGame();
  game.startTournament("ucl");
  game.finishGame(0);
  game.launchTournamentMatch();
  game.finishGame(0);
  game.launchTournamentMatch();
  game.finishGame(0);
  assert.equal(game.state().tournament.stage, "SEMI-FINAL");
  assert.ok(game.state().tournament.semiOpponent);
  assert.equal(game.state().tournament.currentOpponent, game.state().tournament.semiOpponent);
  game.launchTournamentMatch();
  game.finishGame(0);
  assert.equal(game.state().tournament.stage, "FINAL");
  game.launchTournamentMatch();
  game.finishGame(0);
  assert.equal(game.state().tournament, null);
  assert.match(game.state().overlayHtml, /CHAMPIONS OF EUROPE/);
});


test("court rotation and smooth rendering are enabled without pixel scaling", () => {
  assert.match(html, /width="540" height="960"/);
  assert.match(html, /ctx\.rotate\(Math\.PI\/2\)/);
  assert.doesNotMatch(html, /image-rendering:\s*pixelated/);
  assert.doesNotMatch(source, /ctx\.scale\(1\/3,1\/3\)/);
});

test("round mutations include normal, ice, heavy, low gravity, long arms and double points", () => {
  const { game } = createGame();
  game.chooseMutation();
  const state = game.state();
  assert.ok(["normal","ice","heavy","moon","longarms","giants","double"].includes(state.mutation.id));
});

test("a ball leaving the rotated court restarts the rally without awarding a point", () => {
  const { game, timers } = createGame();
  game.setActive(true);
  game.setPlayersAway();
  game.setBall({ x: -30, y: 220, vx: -8, vy: -1 });
  game.physics();
  assert.equal(game.state().score, "0,0");
  assert.equal(game.state().active, false);
  assert.match(game.state().statusText, /BALL OUT/);
  assert.equal(timers.scheduled.at(-1).delay, 950);
});

test("a double-points mutation awards two points for a clean basket", () => {
  const { game } = createGame();
  game.setActive(true);
  game.setPlayersAway();
  game.setBall({ x: 100, y: 210, vx: 0, vy: 5 });
  game.setMutation("double");
  game.physics();
  assert.equal(game.state().score, "0,2");
});

test("released shots travel toward the opposing hoop on a stable ballistic arc", () => {
  const { game } = createGame();
  game.setActive(true);
  game.setPlayersAway();
  game.setPlayerPosition(0, 260, 400);
  game.setBall({ x: 260, y: 368, vx: 0, vy: 0, owner: -1 });
  game.beginCharge(0);
  game.releaseShot(0);
  const ball = game.state().ball;
  assert.ok(ball.vx > 0, "blue shot must travel toward the right-side hoop");
  assert.ok(ball.vy < 0, "shot must rise before descending through the rim");
  assert.equal(game.state().chargeOwner, -1);
});
