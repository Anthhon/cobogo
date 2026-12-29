// Testes do núcleo da simulação. Rodar com: npm test
const { test } = require('node:test');
const assert = require('node:assert');
require('../js/sim.js');

const wall = (id, a, b) => ({ id, a, b, noSun: false, wind: 'livre' });
const windowAt = id => ({ wall: id, type: 'janela', offsetM: 2.4, widthM: 1.2, open: true });
const room = openings => ({
    wind: { fromDeg: 90, speedMs: 3 },
    walls: [
        wall('w1', [4, 3], [12, 3]),
        wall('w2', [12, 3], [12, 9]),
        wall('w3', [4, 9], [12, 9]),
        wall('w4', [4, 3], [4, 9])
    ],
    openings,
    fans: []
});

test('ventilação cruzada deixa menos ar parado que uma janela só', () => {
    const one = Sim.simulate(room([windowAt('w2')])).metrics;
    const two = Sim.simulate(room([windowAt('w2'), windowAt('w4')])).metrics;
    assert.ok(two.stillPct < one.stillPct);
    assert.ok(two.score > one.score);
});

test('vento máximo com ventilador forte continua estável', () => {
    const plan = room([windowAt('w2'), windowAt('w4')]);
    plan.wind.speedMs = 6;
    plan.fans.push({ pos: [6, 5], dirDeg: 270, level: 'forte' });
    const { ux, uy } = Sim.simulate(plan);
    assert.ok(ux.every(Number.isFinite) && uy.every(Number.isFinite));
});

test('casa grande demais é recusada', () => {
    const plan = { ...room([]), walls: [wall('w1', [0, 0], [50, 0])] };
    assert.throws(() => Sim.rasterize(plan), /grande demais/);
});
