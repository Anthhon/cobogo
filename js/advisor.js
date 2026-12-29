// Gera as mudanças a testar e as dicas de sol.
(function (app) {
    'use strict';
    const { side, clone, length } = app;

    const { CELL, rasterize } = Sim;

    // direção para fora da casa a partir do meio de uma abertura
    function outward(p, o, grid) {
        const { outside, origin, nx: NX } = grid;
        const w = p.walls.find(v => v.id === o.wall),
            L = length(w),
            s = o.offsetM + o.widthM / 2;
        const d = [(w.b[0] - w.a[0]) / L, (w.b[1] - w.a[1]) / L];
        const mid = [w.a[0] + d[0] * s, w.a[1] + d[1] * s];
        for (const sign of [1, -1]) {
            const n = [-d[1] * sign, d[0] * sign];
            const at = m => [mid[0] + n[0] * m, mid[1] + n[1] * m];
            const cell = q => Math.floor((q[1] - origin[1]) / CELL) * NX + Math.floor((q[0] - origin[0]) / CELL);
            if (outside[cell(at(0.35))] && !outside[cell(at(-0.45))]) {
                const deg = (Math.round((Math.atan2(n[0], -n[1]) * 4) / Math.PI) * 45 + 360) % 360;
                return { deg, inside: at(-0.45) };
            }
        }
        return null; // abertura interna
    }
    function candidates(p) {
        const list = [],
            grid = rasterize(p);
        p.openings.forEach((o, i) => {
            const out = outward(p, o, grid);
            const where = out ? `lado ${side(out.deg)}` : 'interna';
            const q = clone(p);
            q.openings[i].open = !o.open;
            list.push({ plan: q, label: `${o.open ? 'Fechar' : 'Abrir'} ${o.type} ${i + 1} (${where})` });
            if (!out || !o.open) return;
            p.fans.forEach((f, j) => {
                for (const [deg, verb] of [
                    [out.deg, 'para fora'],
                    [(out.deg + 180) % 360, 'para dentro']
                ]) {
                    const r = clone(p);
                    r.fans[j].pos = out.inside;
                    r.fans[j].dirDeg = deg;
                    list.push({
                        plan: r,
                        label: `Levar ventilador V${j + 1} até ${o.type} ${i + 1} (${where}), soprando ${verb}`
                    });
                }
            });
        });
        p.fans.forEach((f, j) => {
            for (const deg of [0, 90, 180, 270]) {
                if (deg === f.dirDeg) continue;
                const q = clone(p);
                q.fans[j].dirDeg = deg;
                list.push({ plan: q, label: `Virar ventilador V${j + 1} para ${side(deg)}` });
            }
        });
        return list;
    }

    function sunTips(p) {
        const grid = rasterize(p),
            tips = [];
        p.openings.forEach((o, i) => {
            const w = p.walls.find(v => v.id === o.wall),
                out = outward(p, o, grid);
            if (!out || w.noSun) return;
            if (out.deg >= 225 && out.deg <= 315) tips.push(`${o.type} ${i + 1} pega sol da tarde: cortina ou toldo.`);
            else if (out.deg >= 45 && out.deg <= 135) tips.push(`${o.type} ${i + 1} pega sol da manhã.`);
        });
        return tips;
    }

    // Busca gulosa: até 2 mudanças, cada uma precisa somar 2 pontos ou mais.
    async function findImprovements(base, before, simulate, onProgress) {
        let best = { plan: base, res: before };
        const steps = [];
        for (let round = 0; round < 2; round++) {
            const list = candidates(best.plan);
            let top = null;
            for (let i = 0; i < list.length; i++) {
                onProgress(0.04 + (0.96 * (round + i / list.length)) / 2);
                const res = await simulate(list[i].plan);
                if (!top || res.metrics.score > top.res.metrics.score) top = { ...list[i], res };
            }
            if (!top || top.res.metrics.score < best.res.metrics.score + 2) break;
            best = top;
            steps.push(top.label);
        }
        return { best, steps };
    }

    Object.assign(app, { findImprovements, sunTips });
})(window.Cobogo);
