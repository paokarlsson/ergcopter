// Fysiken (spec §5, physics-plan.md): standardatmosfären, motorn som andas luften, markeffekten,
// rotorns tröghet och helikoptrarnas datablad.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CONFIG } from '../public/game/core/config.js';
import { Flight, GRAVITY, airDensity, densityHeight, hoverFactor, ceilingFor, steadyHeight } from '../public/game/core/physics.js';
import { getHelicopter, helicopterConfig, KEBNEKAISE_M } from '../public/game/core/helicopters.js';
import { runPhysicsOnly } from '../public/game/core/sim.js';

/** Helikopterns konfiguration utan tak. */
const heliCfg = (id, extra = {}) => ({ ...helicopterConfig(DEFAULT_CONFIG, getHelicopter(id)), ceiling: 0, ...extra });
const school = heliCfg('school');
const rescue = heliCfg('rescue');
const steps = (s, cfg = school) => Math.round(s / cfg.dt);

/** Flygning som hovrar på höjden h. */
function hovering(cfg, h, mass = 80) {
  const f = new Flight(cfg, mass);
  f.hoverAt(h);
  return f;
}

test('standardatmosfären: tätheten vid havsnivån, på Kebnekaise, Mont Blanc och Everest', () => {
  assert.equal(airDensity(0), 1);
  for (const [h, sigma] of [[2097, 0.814], [4806, 0.614], [8849, 0.388], [15000, 0.158]]) {
    assert.ok(Math.abs(airDensity(h) - sigma) < 0.002, `${h} m: ${airDensity(h).toFixed(3)}`);
    assert.ok(Math.abs(densityHeight(airDensity(h)) - h) < 0.01, `tillbaka till höjden ${h} m`);
  }
});

test('hovringen kräver σ^−1,5: rotorn σ^−0,5 och motorn som tappar σ', () => {
  for (const [h, factor] of [[1420, 1.23], [2097, 1.36], [4806, 2.08], [8849, 4.14]]) {
    assert.ok(Math.abs(hoverFactor(h) - factor) < 0.01, `${h} m: ×${hoverFactor(h).toFixed(3)}`);
  }
});

test('P0 är växeln gånger kroppsvikten: 0,75 W/kg i skolhelikoptern och 1 W/kg i räddningshelikoptern', () => {
  assert.equal(new Flight(school, 80).P0, 60);
  assert.equal(new Flight(rescue, 80).P0, 80);
  assert.equal(new Flight(school, 30).P0, 22.5);
});

test('skolhelikoptern kräver på Kebnekaise ungefär det räddningshelikoptern kräver vid havsnivån', () => {
  const ratio = (0.75 * hoverFactor(KEBNEKAISE_M)) / 1;
  assert.ok(ratio > 1 && ratio < 1.03, `${ratio.toFixed(3)} W/kg`);
});

for (const [name, cfg] of [['skolhelikoptern', school], ['räddningshelikoptern', rescue]]) {
  test(`${name}: hovring på höjden h står still på requiredPower(h), även nära marken`, () => {
    for (const h of [1, 10, 300, 2000, 6000]) {
      const f = hovering(cfg, h);
      for (let i = 0; i < steps(60, cfg); i++) f.step(f.requiredPower(h));
      assert.ok(Math.abs(f.h - h) < 1e-6, `${h} m: ${f.h} m`);
      assert.ok(Math.abs(f.thrustRatio - 1) < 1e-9);
    }
  });
}

test('högt över marken kräver hovringen P0 · σ^−1,5', () => {
  const f = new Flight(rescue, 80);
  for (const h of [100, 1000, 5000]) {
    const expected = 80 * hoverFactor(h);
    assert.ok(Math.abs(f.requiredPower(h) - expected) / expected < 0.001, `${h} m: ${f.requiredPower(h).toFixed(2)} W`);
  }
});

test('markeffekten: på marken räcker 82 % (skol) och 79 % (räddning), och den märks under en rotordiameter', () => {
  const s = new Flight(school, 80);
  const r = new Flight(rescue, 80);
  assert.ok(Math.abs(s.requiredPower(0) / s.P0 - 0.816) < 0.005, `skol ${(s.requiredPower(0) / s.P0).toFixed(3)}`);
  assert.ok(Math.abs(r.requiredPower(0) / r.P0 - 0.788) < 0.005, `räddning ${(r.requiredPower(0) / r.P0).toFixed(3)}`);
  assert.ok(s.groundEffect(7.7) < 1.01 && s.groundEffect(7.7) > 1, 'svag en rotordiameter upp');
  assert.ok(s.groundEffect(100) - 1 < 1e-3, 'ingen högt upp');
});

test('markeffekten är en fjäder: under hovringseffekten hittar helikoptern en höjd nära marken', () => {
  for (const share of [0.9, 0.95]) {
    const f = hovering(school, 20);
    for (let i = 0; i < steps(60); i++) f.step(share * f.P0);
    assert.ok(f.h > 0.5 && f.h < 4, `${share * 100} %: ${f.h.toFixed(2)} m`);
    assert.ok(Math.abs(f.v) < 0.01, 'står still');
  }
});

/** Sjunker från 20 m med fast effekt (andel av P0) tills sättningen; ger sättningsfarten. */
function landWith(cfg, share) {
  const f = hovering(cfg, 20);
  for (let i = 0; i < steps(120, cfg) && !f.touchdown; i++) f.step(share * f.P0);
  return f.touchdown?.speed ?? null;
}

test('mjuk landning kräver rätt effekt: 78–82 % (skol) och 84 % (räddning) sätter ner mjukt, 50 % hårt', () => {
  for (const share of [0.78, 0.8, 0.82]) assert.ok(landWith(school, share) < 1.5, `skol ${share * 100} %: ${landWith(school, share)}`);
  assert.ok(landWith(rescue, 0.84) < 1.5, `räddning 84 %: ${landWith(rescue, 0.84)}`);
  assert.equal(landWith(school, 0.86), null, 'på 86 % svävar skolhelikoptern på markeffekten');
  assert.ok(landWith(school, 0.5) > 3);
  assert.ok(landWith(school, 0) > 10);
});

test('80 kg och 45 W i skolhelikoptern: lättar aldrig', () => {
  const f = new Flight(school, 80);
  for (let i = 0; i < steps(600); i++) f.step(45);
  assert.equal(f.hMax, 0);
  assert.equal(f.hasFlown, false);
});

test('står kvar på marken under markeffektens behov och lättar över det', () => {
  const f = new Flight(school, 80);
  const lift = f.requiredPower(0);
  for (let i = 0; i < steps(30); i++) f.step(0.98 * lift);
  assert.equal(f.h, 0);
  for (let i = 0; i < steps(10); i++) f.step(1.05 * lift);
  assert.ok(f.h > 0);
});

test('höjden blir aldrig negativ', () => {
  const f = new Flight(school, 80);
  for (let i = 0; i < 400; i++) f.step(200);
  for (let i = 0; i < steps(600); i++) {
    f.step(i % 7 === 0 ? 0 : 30);
    assert.ok(f.h >= 0);
  }
});

test('effekt och sedan 0 W: sjunker, landar på 0 och blir stående', () => {
  const f = new Flight(school, 80);
  for (let i = 0; i < steps(60); i++) f.step(150);
  assert.ok(f.h > 0);
  for (let i = 0; i < steps(4); i++) f.step(0);
  assert.ok(f.v < 0, 'sjunker inom 4 s');
  for (let i = 0; i < steps(600) && f.h > 0; i++) f.step(0);
  assert.equal(f.h, 0);
  for (let i = 0; i < 100; i++) f.step(0);
  assert.equal(f.h, 0);
  assert.equal(f.v, 0);
});

test('rotorn står still vid start och varvar upp med motorn', () => {
  const f = new Flight(school, 80);
  assert.equal(f.rotorSpeed, 0);
  for (let i = 0; i < steps(10); i++) f.step(0.4 * f.P0);
  assert.ok(Math.abs(f.rotorSpeed - Math.cbrt(0.4)) < 0.01, `varv ${f.rotorSpeed.toFixed(3)}`);
});

test('lyftmätaren: effekten mot det som krävs här, 1 håller höjden', () => {
  const f = new Flight(school, 80);
  assert.ok(Math.abs(f.liftRatio(f.requiredPower(0)) - 1) < 1e-12);
  f.hoverAt(500);
  assert.ok(Math.abs(f.liftRatio(f.requiredPower()) - 1) < 1e-12);
  assert.ok(f.liftRatio(f.P0) < 1, 'P0 räcker inte på 500 m');
});

test('stadig stigning: v = G · σ · (P − P_req) / P0, och powerForSpeed är omvänd', () => {
  for (const cfg of [school, rescue]) {
    const f = hovering(cfg, 1000);
    const power = f.requiredPower() + 0.3 * f.P0;
    for (let i = 0; i < steps(30, cfg); i++) f.step(power);
    assert.ok(Math.abs(f.v - f.targetSpeed(power)) < 0.3, `${f.v.toFixed(2)} m/s, stadig ${f.targetSpeed(power).toFixed(2)} m/s`);
    assert.ok(Math.abs(f.powerForSpeed(f.targetSpeed(power)) - power) < 1e-9);
  }
});

test('jämviktshöjden är där hovringen kräver effekten: σ = (P / P0)^(−2/3)', () => {
  const f = new Flight(school, 80);
  for (let i = 0; i < steps(3600); i++) f.step(120);
  assert.ok(Math.abs(f.h - ceilingFor(2)) < 3, `${f.h.toFixed(1)} m, tak ${ceilingFor(2).toFixed(1)} m`);
});

test('fysiken följer den stadiga stigningen: inom 1 % från 3 min, och korta spurter tappar', () => {
  for (const [s, w] of [[180, 320], [480, 270], [600, 260]]) {
    const { hMax } = runPhysicsOnly(rescue, 80, [{ s, w }]);
    const steady = steadyHeight(rescue, w / 80, s);
    assert.ok(Math.abs(hMax - steady) / steady < 0.01, `${s} s @ ${w} W: ${hMax.toFixed(0)} m, stadig ${steady.toFixed(0)} m`);
  }
  const { hMax } = runPhysicsOnly(rescue, 80, [{ s: 3, w: 500 }]);
  const steady = steadyHeight(rescue, 500 / 80, 3);
  assert.ok(hMax < 0.8 * steady, `3 s @ 500 W: ${hMax.toFixed(0)} m av ${steady.toFixed(0)} m`);
});

test('rotorns tröghet: varvet följer motorn, tyngre i räddningshelikoptern (2 s) än i skolhelikoptern (1 s)', () => {
  const rotor = (cfg) => {
    const f = new Flight(cfg, 80); // på marken under behovet, så helikoptern står still
    for (let i = 0; i < steps(60, cfg); i++) f.step(0.2 * f.P0);
    const from = f.rotorSpeed;
    const to = Math.cbrt(0.6);
    const share = () => (f.rotorSpeed - from) / (to - from);
    f.step(0.6 * f.P0);
    const first = share();
    for (let i = 1; i < steps(2, cfg); i++) f.step(0.6 * f.P0);
    return { first, after2s: share() };
  };
  const light = rotor(school);
  const heavy = rotor(rescue);
  assert.ok(light.first < 0.1, `efter ett tidssteg: ${(light.first * 100).toFixed(0)} %`);
  assert.ok(light.after2s > 0.75, `skol efter 2 s: ${(light.after2s * 100).toFixed(0)} %`);
  assert.ok(heavy.after2s < light.after2s - 0.15, `räddning efter 2 s: ${(heavy.after2s * 100).toFixed(0)} %`);
});

test('utan motor: rotorn bär en stund, sedan faller helikoptern och autorotationen bromsar fallet', () => {
  const f = hovering(school, 1000);
  for (let i = 0; i < steps(0.5); i++) f.step(0);
  assert.ok(f.v > -3, `efter 0,5 s: ${f.v.toFixed(1)} m/s`);
  for (let i = 0; i < steps(3.5); i++) f.step(0);
  assert.ok(f.v < -10, `efter 4 s: ${f.v.toFixed(1)} m/s`);
  for (let i = 0; i < steps(20); i++) f.step(0);
  assert.ok(Math.abs(f.v - f.targetSpeed(0)) < 3, `efter 24 s: ${f.v.toFixed(1)} m/s, autorotation ${f.targetSpeed(0).toFixed(1)} m/s`);
  assert.ok(f.rotorSpeed > 0.9, 'rotorn snurrar vidare i fallet');
});

test('tyngdkraften är jordens: i fritt fall utan lyft accelererar helikoptern med 9,81 m/s²', () => {
  assert.equal(GRAVITY, 9.81);
  const f = new Flight(school, 80);
  f.h = 1000; // rotorn står still
  for (let i = 0; i < steps(1); i++) f.step(0);
  assert.ok(Math.abs(f.v + 9.81) < 0.01, `${f.v.toFixed(3)} m/s efter 1 s`);
});

test('i hög fart nedåt fortsätter helikoptern sjunka en stund trots överskott', () => {
  const f = hovering(school, 1500);
  for (let i = 0; i < steps(10); i++) f.step(0);
  const h0 = f.h;
  const pull = f.requiredPower() + 0.5 * f.P0; // tydligt grönt
  for (let i = 0; i < steps(1); i++) f.step(pull);
  assert.ok(f.v < -5, `sjunker fortfarande efter 1 s: ${f.v.toFixed(1)} m/s`);
  let low = f.h;
  for (let i = 0; i < steps(15); i++) {
    f.step(pull);
    low = Math.min(low, f.h);
  }
  assert.ok(f.v > 0, 'stiger till slut');
  assert.ok(h0 - low > 10, `bromssträcka ${(h0 - low).toFixed(0)} m`);
});

test('sättningen mäts med farten i nedslaget', () => {
  const f = hovering(school, 50);
  for (let i = 0; i < steps(20) && !f.touchdown; i++) f.step(0);
  assert.ok(f.touchdown && f.touchdown.speed > 3);
  assert.ok(f.touchdown.t <= f.t && f.touchdown.t > f.t - school.dt);
});

test('mjuk sättning: farten i första nedslaget gäller, inte ett skutt efteråt', () => {
  const f = hovering(school, 5);
  const power = 0.81 * f.P0; // strax under markeffektens behov: sätter ner mjukt
  for (let i = 0; i < steps(20) && !f.touchdown; i++) f.step(power);
  const first = f.touchdown;
  for (let i = 0; i < 20; i++) f.step(power);
  assert.ok(first && first.speed < 1.5, `sättning ${first?.speed.toFixed(3)} m/s`);
  assert.equal(f.touchdown, first);
});

test('last i kg mot helikopterns vikt: sandsäcken på 25 kg kräver 6 % mer, patienten på 100 kg 2,4 %', () => {
  const s = new Flight(school, 80);
  s.setLoad(25);
  assert.ok(Math.abs(s.P0 / s.rotorP0 - 1.061) < 0.001, `skol ${(s.P0 / s.rotorP0).toFixed(4)}`);
  const r = new Flight(rescue, 80);
  r.setLoad(100);
  assert.ok(Math.abs(r.P0 / r.rotorP0 - 1.0236) < 0.0005, `räddning ${(r.P0 / r.rotorP0).toFixed(4)}`);
});

test('last: helikoptern sjunker när lasten hakas på, och hovrar på det nya behovet', () => {
  const f = hovering(school, 150);
  const before = f.requiredPower(150);
  f.setLoad(25);
  assert.ok(f.thrustRatio < 1);
  for (let i = 0; i < steps(2); i++) f.step(before);
  assert.ok(f.v < 0, 'sjunker först');
  for (let i = 0; i < steps(60); i++) f.step(f.requiredPower(150));
  assert.ok(Math.abs(f.v) < 0.05, `står still igen: ${f.v.toFixed(3)} m/s`);
  const g = hovering(school, 150);
  g.setLoad(25);
  g.hoverAt(150);
  for (let i = 0; i < steps(30); i++) g.step(g.requiredPower(150));
  assert.ok(Math.abs(g.h - 150) < 1e-6);
});

test('taket: stiger inte över cfg.ceiling', () => {
  const f = new Flight({ ...school, ceiling: KEBNEKAISE_M }, 80);
  for (let i = 0; i < steps(480); i++) f.step(200);
  assert.equal(f.hMax, KEBNEKAISE_M);
});

test('kopian är oberoende', () => {
  const f = hovering(school, 300);
  const c = f.clone();
  for (let i = 0; i < steps(5); i++) c.step(0);
  assert.equal(f.h, 300);
  assert.ok(c.h < 300);
  assert.equal(f.t, 0);
});
