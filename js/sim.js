// Núcleo da simulação: rasterização da planta, LBM D2Q9 e métricas. Sem DOM.
// Função nomeada para o app recriar o núcleo dentro de um Web Worker (funciona até em file://).
function simFactory(root) {
    'use strict';
    const CELL = 0.1;
    const MARGIN = 4,
        MIN_W = 16,
        MIN_H = 12,
        MAX_W = 40,
        MAX_H = 32; // metros
    let NX = 160,
        NY = 120; // tamanho da grade, ajustado à planta por domain()
    const LAT_PER_MS = 0.02; // velocidade em unidades LBM por m/s
    const UMAX = 0.18; // teto de velocidade, para o LBM não divergir
    const FAN_MS = { fraco: 2, medio: 3, forte: 4.5 };
    const EX = [0, 1, 0, -1, 0, 1, -1, -1, 1];
    const EY = [0, 0, 1, 0, -1, 1, 1, -1, -1];
    const W = [4 / 9, 1 / 9, 1 / 9, 1 / 9, 1 / 9, 1 / 36, 1 / 36, 1 / 36, 1 / 36];

    // Domínio em volta das paredes, com folga. Devolve a planta deslocada para ele.
    function domain(plan) {
        const pts = plan.walls.flatMap(w => [w.a, w.b]);
        if (!pts.length) pts.push([0, 0]);
        const axis = (k, min, max) => {
            const v = pts.map(p => p[k]),
                lo = Math.min(...v),
                hi = Math.max(...v);
            const need = hi - lo + 2 * MARGIN;
            if (need > max)
                throw new Error(`Casa grande demais (máximo ${MAX_W - 2 * MARGIN} x ${MAX_H - 2 * MARGIN} m).`);
            const size = Math.max(min, need);
            return [Math.round((lo + hi - size) / 2 / CELL) * CELL, Math.round(size / CELL)];
        };
        const [ox, nx] = axis(0, MIN_W, MAX_W),
            [oy, ny] = axis(1, MIN_H, MAX_H);
        const move = p => [p[0] - ox, p[1] - oy];
        NX = nx;
        NY = ny;
        return {
            origin: [ox, oy],
            nx,
            ny,
            plan: {
                ...plan,
                walls: plan.walls.map(w => ({ ...w, a: move(w.a), b: move(w.b) })),
                fans: plan.fans.map(f => ({ ...f, pos: move(f.pos) }))
            }
        };
    }

    function wallCells(w, visit) {
        const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
        const n = Math.max(1, Math.round((len / CELL) * 2));
        for (let i = 0; i <= n; i++) {
            const t = i / n;
            const x = Math.floor((w.a[0] + (w.b[0] - w.a[0]) * t) / CELL);
            const y = Math.floor((w.a[1] + (w.b[1] - w.a[1]) * t) / CELL);
            // espessura de 2 células
            for (let dy = 0; dy < 2; dy++)
                for (let dx = 0; dx < 2; dx++) {
                    const cx = x - dx,
                        cy = y - dy;
                    if (cx >= 0 && cy >= 0 && cx < NX && cy < NY) visit(cy * NX + cx, t * len);
                }
        }
    }

    // solid: obstáculos para o vento. indoor: células dentro da casa.
    function rasterize(input) {
        const { plan, origin, nx, ny } = domain(input);
        const solid = new Uint8Array(NX * NY),
            shell = new Uint8Array(NX * NY);
        for (const w of plan.walls)
            wallCells(w, i => {
                solid[i] = 1;
                shell[i] = 1;
            });
        for (const o of plan.openings) {
            const w = plan.walls.find(v => v.id === o.wall);
            if (!w || !o.open || w.wind === 'bloqueado') continue;
            wallCells(w, (i, s) => {
                if (s < o.offsetM || s > o.offsetM + o.widthM) return;
                // "parcial": deixa passar só metade da abertura
                if (w.wind === 'parcial' && Math.floor((s - o.offsetM) / 0.2) % 2) return;
                solid[i] = 0;
            });
        }
        // flood fill a partir da borda, com aberturas fechadas, acha o lado de fora
        const outside = new Uint8Array(NX * NY),
            stack = [];
        const push = (x, y) => {
            if (x < 0 || y < 0 || x >= NX || y >= NY) return;
            const i = y * NX + x;
            if (!outside[i] && !shell[i]) {
                outside[i] = 1;
                stack.push(i);
            }
        };
        for (let x = 0; x < NX; x++) {
            push(x, 0);
            push(x, NY - 1);
        }
        for (let y = 0; y < NY; y++) {
            push(0, y);
            push(NX - 1, y);
        }
        while (stack.length) {
            const i = stack.pop(),
                x = i % NX,
                y = (i / NX) | 0;
            push(x + 1, y);
            push(x - 1, y);
            push(x, y + 1);
            push(x, y - 1);
        }
        const indoor = new Uint8Array(NX * NY);
        for (let i = 0; i < NX * NY; i++) indoor[i] = !outside[i] && !shell[i] ? 1 : 0;
        return { solid, indoor, outside, origin, nx, ny, local: plan };
    }

    function windVector(wind) {
        const a = (wind.fromDeg * Math.PI) / 180,
            u = Math.min(wind.speedMs, 6) * LAT_PER_MS;
        return [-Math.sin(a) * u, Math.cos(a) * u];
    }

    function feq(k, rho, ux, uy) {
        const eu = EX[k] * ux + EY[k] * uy;
        return W[k] * rho * (1 + 3 * eu + 4.5 * eu * eu - 1.5 * (ux * ux + uy * uy));
    }

    function lbm(plan, solid, steps) {
        const row = NX,
            N = NX * NY,
            [wx, wy] = windVector(plan.wind);
        let f = new Float32Array(9 * N),
            g = new Float32Array(9 * N);
        for (let i = 0; i < N; i++)
            for (let k = 0; k < 9; k++) g[9 * i + k] = f[9 * i + k] = feq(k, 1, solid[i] ? 0 : wx, solid[i] ? 0 : wy);

        const fanX = new Float32Array(N),
            fanY = new Float32Array(N),
            isFan = new Uint8Array(N);
        for (const fan of plan.fans) {
            const a = (fan.dirDeg * Math.PI) / 180,
                u = FAN_MS[fan.level] * LAT_PER_MS;
            const cx = Math.floor(fan.pos[0] / CELL),
                cy = Math.floor(fan.pos[1] / CELL);
            for (let y = cy - 2; y <= cy + 2; y++)
                for (let x = cx - 2; x <= cx + 2; x++) {
                    if (x < 1 || y < 1 || x >= NX - 1 || y >= NY - 1 || solid[y * NX + x]) continue;
                    const i = y * NX + x;
                    isFan[i] = 1;
                    fanX[i] = Math.sin(a) * u;
                    fanY[i] = -Math.cos(a) * u;
                }
        }

        const ux = new Float32Array(N),
            uy = new Float32Array(N);
        const avgFrom = Math.floor(steps * 0.6);
        const TAU0 = 0.54,
            CS2 = 0.0256; // Smagorinsky, Cs = 0.16

        for (let step = 0; step < steps; step++) {
            for (let y = 0; y < NY; y++)
                for (let x = 0; x < NX; x++) {
                    const i = y * NX + x;
                    if (solid[i]) continue;
                    if (x === 0 || y === 0 || x === NX - 1 || y === NY - 1) {
                        // vento ao longe
                        for (let k = 0; k < 9; k++) g[9 * i + k] = feq(k, 1, wx, wy);
                        continue;
                    }
                    // streaming: puxa dos vizinhos; parede devolve a população oposta (bounce-back)
                    const b = 9 * i;
                    const pull = (j, k, opposite) => (solid[j] ? f[b + opposite] : f[9 * j + k]);
                    const f0 = f[b];
                    const f1 = pull(i - 1, 1, 3);
                    const f2 = pull(i - row, 2, 4);
                    const f3 = pull(i + 1, 3, 1);
                    const f4 = pull(i + row, 4, 2);
                    const f5 = pull(i - 1 - row, 5, 7);
                    const f6 = pull(i + 1 - row, 6, 8);
                    const f7 = pull(i + 1 + row, 7, 5);
                    const f8 = pull(i - 1 + row, 8, 6);
                    const rho = f0 + f1 + f2 + f3 + f4 + f5 + f6 + f7 + f8;
                    let vx = (f1 + f5 + f8 - f3 - f6 - f7) / rho,
                        vy = (f2 + f5 + f6 - f4 - f7 - f8) / rho;
                    if (isFan[i]) {
                        vx = fanX[i];
                        vy = fanY[i];
                    }
                    const sp = Math.sqrt(vx * vx + vy * vy);
                    if (sp > UMAX) {
                        vx *= UMAX / sp;
                        vy *= UMAX / sp;
                    } // trava de estabilidade
                    const u2 = 1 - 1.5 * (vx * vx + vy * vy),
                        r0 = (rho * 4) / 9,
                        r1 = rho / 9,
                        r2 = rho / 36;
                    const e0 = r0 * u2;
                    const c1 = vx,
                        e1 = r1 * (u2 + 3 * c1 + 4.5 * c1 * c1);
                    const c2 = vy,
                        e2 = r1 * (u2 + 3 * c2 + 4.5 * c2 * c2);
                    const c3 = -vx,
                        e3 = r1 * (u2 + 3 * c3 + 4.5 * c3 * c3);
                    const c4 = -vy,
                        e4 = r1 * (u2 + 3 * c4 + 4.5 * c4 * c4);
                    const c5 = vx + vy,
                        e5 = r2 * (u2 + 3 * c5 + 4.5 * c5 * c5);
                    const c6 = -vx + vy,
                        e6 = r2 * (u2 + 3 * c6 + 4.5 * c6 * c6);
                    const c7 = -vx - vy,
                        e7 = r2 * (u2 + 3 * c7 + 4.5 * c7 * c7);
                    const c8 = vx - vy,
                        e8 = r2 * (u2 + 3 * c8 + 4.5 * c8 * c8);
                    const n1 = f1 - e1,
                        n2 = f2 - e2,
                        n3 = f3 - e3,
                        n4 = f4 - e4,
                        n5 = f5 - e5,
                        n6 = f6 - e6,
                        n7 = f7 - e7,
                        n8 = f8 - e8;
                    const pxx = n1 + n3 + n5 + n6 + n7 + n8,
                        pyy = n2 + n4 + n5 + n6 + n7 + n8,
                        pxy = n5 - n6 + n7 - n8;
                    const q = Math.sqrt(pxx * pxx + pyy * pyy + 2 * pxy * pxy);
                    const om = isFan[i] ? 1 : 2 / (TAU0 + Math.sqrt(TAU0 * TAU0 + (18 * 1.4142 * CS2 * q) / rho));
                    if (isFan[i]) {
                        g[b + 0] = e0;
                        g[b + 1] = e1;
                        g[b + 2] = e2;
                        g[b + 3] = e3;
                        g[b + 4] = e4;
                        g[b + 5] = e5;
                        g[b + 6] = e6;
                        g[b + 7] = e7;
                        g[b + 8] = e8;
                    } else {
                        g[b] = f0 - (f0 - e0) * om;
                        g[b + 1] = f1 - n1 * om;
                        g[b + 2] = f2 - n2 * om;
                        g[b + 3] = f3 - n3 * om;
                        g[b + 4] = f4 - n4 * om;
                        g[b + 5] = f5 - n5 * om;
                        g[b + 6] = f6 - n6 * om;
                        g[b + 7] = f7 - n7 * om;
                        g[b + 8] = f8 - n8 * om;
                    }
                    if (step >= avgFrom) {
                        ux[i] += vx;
                        uy[i] += vy;
                    }
                }
            const tmp = f;
            f = g;
            g = tmp;
        }
        const n = steps - avgFrom;
        for (let i = 0; i < N; i++) {
            ux[i] /= n;
            uy[i] /= n;
        }
        return { ux, uy };
    }

    // Ar de fora (1) entrando na casa (começa em 0), levado pelo campo médio.
    function freshAir(ux, uy, solid, outside) {
        let c = new Float32Array(NX * NY),
            d = new Float32Array(NX * NY);
        for (let i = 0; i < c.length; i++) c[i] = d[i] = outside[i] ? 1 : 0;
        const DT = 8;
        for (let it = 0; it < 900; it++) {
            for (let y = 1; y < NY - 1; y++)
                for (let x = 1; x < NX - 1; x++) {
                    const i = y * NX + x;
                    if (solid[i] || outside[i]) continue;
                    const px = Math.min(NX - 1.001, Math.max(0, x - ux[i] * DT));
                    const py = Math.min(NY - 1.001, Math.max(0, y - uy[i] * DT));
                    const x0 = px | 0,
                        y0 = py | 0,
                        tx = px - x0,
                        ty = py - y0;
                    let sum = 0,
                        wsum = 0;
                    const add = (j, w) => {
                        if (!solid[j]) {
                            sum += c[j] * w;
                            wsum += w;
                        }
                    };
                    add(y0 * NX + x0, (1 - tx) * (1 - ty));
                    add(y0 * NX + x0 + 1, tx * (1 - ty));
                    add((y0 + 1) * NX + x0, (1 - tx) * ty);
                    add((y0 + 1) * NX + x0 + 1, tx * ty);
                    d[i] = wsum > 0 ? sum / wsum : c[i];
                }
            const tmp = c;
            c = d;
            d = tmp;
        }
        return c;
    }

    // Resume o que importa dentro de casa. `score` é o que o conselheiro maximiza.
    function measure(ux, uy, fresh, indoor) {
        let n = 0,
            still = 0,
            speed = 0,
            fr = 0;
        for (let i = 0; i < NX * NY; i++) {
            if (!indoor[i]) continue;
            const v = Math.hypot(ux[i], uy[i]) / LAT_PER_MS;
            n++;
            speed += v;
            fr += fresh[i];
            if (v < 0.2) still++;
        }
        const metrics = n
            ? { cells: n, stillPct: (100 * still) / n, meanMs: speed / n, freshPct: (100 * fr) / n }
            : { cells: 0, stillPct: 0, meanMs: 0, freshPct: 0 };
        metrics.score = n ? 0.6 * metrics.freshPct + 0.4 * (100 - metrics.stillPct) : 0;
        return metrics;
    }

    function simulate(plan, steps = 1500) {
        const { solid, indoor, outside, origin, nx, ny, local } = rasterize(plan);
        const { ux, uy } = lbm(local, solid, steps);
        const fresh = freshAir(ux, uy, solid, outside);
        const metrics = measure(ux, uy, fresh, indoor);
        return { ux, uy, solid, indoor, metrics, origin, nx, ny };
    }

    root.Sim = { CELL, LAT_PER_MS, rasterize, simulate };
}
simFactory(typeof window !== 'undefined' ? window : globalThis);
