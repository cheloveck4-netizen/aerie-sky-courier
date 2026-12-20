(() => {
  const route = Object.freeze([
    { z: 300, x: -18, y: 62, radius: 25 },
    { z: 610, x: -67, y: 56, radius: 23 },
    { z: 925, x: 13, y: 74, radius: 24 },
    { z: 1235, x: 62, y: 83, radius: 26 },
    { z: 1550, x: 38, y: 75, radius: 28 },
    { z: 1875, x: -52, y: 66, radius: 27 },
    { z: 2200, x: -4, y: 60, radius: 29 },
  ]);
  const runway = Object.freeze({ x: 0, start: 2730, end: 3210, width: 43, elevation: 8 });
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const walls = (z) => {
    const center = 46 * Math.sin(z / 240) - 23 * Math.cos(z / 110);
    return [center - 157 - 12 * Math.sin(z / 87), center + 142 + 21 * Math.cos(z / 102)];
  };

  function newFlight() {
    return {
      x: -4, y: 62, z: 0, dx: 0, dy: 0, speed: 48, power: .65, fuel: 1,
      roll: 0, pitch: 0, heading: 0, t: 0, wind: 0, storm: 0, gate: 0, results: [],
      mode: 'air', fault: '', touchdown: null, notice: '', noticeUntil: 0,
    };
  }

  function say(s, message, duration = 1.8) {
    s.notice = message;
    s.noticeUntil = s.t + duration;
  }

  function fail(s, reason) {
    s.mode = 'failed';
    s.fault = reason;
    return 'fail';
  }

  function step(s, input, dt) {
    if (s.mode === 'landed' || s.mode === 'failed') return '';
    s.t += dt;
    s.storm = smooth(1200, 1470, s.z) * (1 - smooth(2190, 2450, s.z));
    s.wind = s.storm * (6.6 + 4.5 * Math.sin(s.t * 1.37) + 2.2 * Math.cos(s.t * 2.13));
    s.power = clamp(s.power + input.power * dt * .34, 0, 1);
    s.fuel = Math.max(0, s.fuel - (.0035 + s.power * .008) * dt);
    const old = { x: s.x, y: s.y, z: s.z };
    const q = Math.min(1, dt * 3.2);
    s.roll = mix(s.roll, input.bank, q);
    s.pitch = mix(s.pitch, input.pitch, q);
    if (s.mode === 'roll') {
      s.dx = mix(s.dx, s.roll * s.speed * .15, q);
      s.x += s.dx * dt;
      s.speed = Math.max(0, s.speed - (input.brake ? 15 : 2.6) * dt);
      s.z += s.speed * dt;
      if (Math.abs(s.x) > runway.width / 2 || s.z > runway.end) return fail(s, 'You left the runway before stopping.');
      if (s.speed < .7) {
        s.mode = 'landed';
        return 'landed';
      }
      return '';
    }

    const effectivePower = s.fuel > 0 ? s.power : 0;
    const final = s.z > route.at(-1).z;
    const desiredSpeed = 28 + 34 * effectivePower - 5 * s.pitch - (input.brake ? 5 : 0);
    s.speed = mix(s.speed, desiredSpeed, dt * .74);
    const autoSink = final ? Math.max(0, .55 - effectivePower) * 11.6 : 0;
    const lift = (s.speed - 35) * .028;
    s.dx = mix(s.dx, s.roll * (11 + s.speed * .34) + s.wind, q);
    s.dy = mix(s.dy, s.pitch * (7.5 + s.speed * .18) + lift - autoSink, q);
    s.x += s.dx * dt;
    s.y += s.dy * dt;
    s.z += s.speed * dt;
    s.heading = Math.atan2(s.dx, s.speed) * 180 / Math.PI;

    let event = '';
    const gate = route[s.gate];
    if (gate && s.z >= gate.z) {
      const t = clamp((gate.z - old.z) / (s.z - old.z), 0, 1);
      const error = Math.hypot(mix(old.x, s.x, t) - gate.x, mix(old.y, s.y, t) - gate.y);
      const result = error < gate.radius * .60 ? 2 : error < gate.radius ? 1 : 0;
      s.results.push(result);
      s.gate++;
      say(s, ['MISSED GATE', 'GATE CLEARED', 'CLEAN GATE'][result]);
      event = result ? 'gate' : 'miss';
    }
    const [left, right] = walls(s.z);
    if (s.z < 1270 && s.y < 155 && (s.x < left + 6 || s.x > right - 6)) return fail(s, 'Terrain strike in Ember Canyon.');
    if (Math.abs(s.x) > 370 || s.y > 230) return fail(s, 'You left the flight corridor.');
    const overStrip = s.z >= runway.start && s.z <= runway.end && Math.abs(s.x) < runway.width / 2 - 2;
    const overIsland = s.z >= 2680 && s.z <= 3320 && Math.abs(s.x) < 70;
    const floor = overIsland ? runway.elevation + 3.2 : 1.8;
    if (s.y <= floor) {
      if (!overStrip) return fail(s, overIsland ? 'Touchdown outside the marked runway.' : 'The aircraft went down over water.');
      if (s.speed > 49 || s.dy < -8.8 || Math.abs(s.roll) > .63 || Math.abs(s.dx) > 9) {
        return fail(s, 'Hard landing. Reduce power, level the wings and flare.');
      }
      s.touchdown = { sink: Math.abs(s.dy), speed: s.speed, offset: Math.abs(s.x), z: s.z };
      s.y = floor;
      s.dy = 0;
      s.mode = 'roll';
      say(s, 'TOUCHDOWN', 3.6);
      return 'touchdown';
    }
    return event;
  }

  function score(s) {
    const clean = s.results.filter(result => result === 2).length;
    const cleared = s.results.filter(Boolean).length;
    const landing = s.touchdown;
    const precision = landing ? clamp(40 - landing.sink * 1.55 - landing.offset * .41 - Math.max(0, landing.z - 2910) * .05, 0, 40) : 0;
    const total = Math.round(s.results.reduce((sum, result) => sum + result * 4, 0) + precision + s.fuel * 4);
    return { total, clean, cleared, rank: total >= 90 ? 'S' : total >= 79 ? 'A' : total >= 65 ? 'B' : 'C' };
  }

  window.AerieFlight = { route, runway, clamp, mix, smooth, walls, newFlight, step, score };
})();
