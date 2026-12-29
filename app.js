(function () {
    'use strict';
    const { CELL, LAT_PER_MS, rasterize } = Sim;
    let PX = 50;                                     // pixels por metro (zoom)
    let lastRun = null, result = null;
    const $ = id => document.getElementById(id);
    const cv = $('editor'), ctx = cv.getContext('2d');
    const empty = () => ({ version: 1, cellSizeM: CELL, wind: { fromDeg: 90, speedMs: 3 }, walls: [], openings: [], fans: [] });
    let view = [0, 0], pan = null, hover = null;   // view: deslocamento em pixels
    let plan = empty(), tool = 'parede', drag = null, selected = null, nextId = 1, busy = false;

    const clone = o => JSON.parse(JSON.stringify(o));
    const snap = v => Math.round(v * 5) / 5;          // grade de 20 cm
    const mouse = e => {
        const [x, y] = screen(e);
        return [(x - view[0]) / PX, (y - view[1]) / PX];
    };
    function screen(e) {
        const r = cv.getBoundingClientRect();
        return [e.clientX - r.left, e.clientY - r.top];
    }
    const length = w => Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    function project(w, p) {
        const L = length(w), dx = (w.b[0] - w.a[0]) / L, dy = (w.b[1] - w.a[1]) / L;
        const s = Math.max(0, Math.min(L, (p[0] - w.a[0]) * dx + (p[1] - w.a[1]) * dy));
        return { s, d: Math.hypot(p[0] - w.a[0] - dx * s, p[1] - w.a[1] - dy * s) };
    }
    function pick(p) {
        const fan = plan.fans.find(f => Math.hypot(f.pos[0] - p[0], f.pos[1] - p[1]) < Math.max(0.3, 18 / PX));
        if (fan) return { kind: 'fan', ref: fan };
        let best = null;
        for (const w of plan.walls) {
            const pr = project(w, p);
            if (pr.d < Math.max(0.25, 14 / PX) && (!best || pr.d < best.d)) best = { w, ...pr };
        }
        if (!best) return null;
        const op = plan.openings.find(o => o.wall === best.w.id && best.s >= o.offsetM && best.s <= o.offsetM + o.widthM);
        return op ? { kind: 'opening', ref: op } : { kind: 'wall', ref: best.w, s: best.s };
    }
    const point = (w, s) => {
        const L = length(w);
        return [(w.a[0] + (w.b[0] - w.a[0]) * s / L) * PX, (w.a[1] + (w.b[1] - w.a[1]) * s / L) * PX];
    };
    function line(c, a, b, color, width, dash = []) {
        c.beginPath(); c.setLineDash(dash); c.strokeStyle = color; c.lineWidth = width;
        c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); c.setLineDash([]);
    }
    function arrow(c, a, b, color, width, head) {
        const t = Math.atan2(b[1] - a[1], b[0] - a[0]);
        line(c, a, [b[0] - Math.cos(t) * head * 0.7, b[1] - Math.sin(t) * head * 0.7], color, width);
        c.fillStyle = color; c.beginPath(); c.moveTo(b[0], b[1]);
        for (const d of [-0.45, 0.45]) c.lineTo(b[0] - Math.cos(t + d) * head, b[1] - Math.sin(t + d) * head);
        c.closePath(); c.fill();
    }
    function drawFan(c, f, scale, hi) {
        const x = f.pos[0] * scale, y = f.pos[1] * scale, a = f.dirDeg * Math.PI / 180;
        const tip = [x + Math.sin(a) * scale * 0.6, y - Math.cos(a) * scale * 0.6];
        c.fillStyle = hi ? '#b87700' : '#6c47d9';
        c.beginPath(); c.arc(x, y, scale * 0.18, 0, 7); c.fill();
        arrow(c, [x, y], tip, c.fillStyle, 3, scale * 0.24);
    }

    const HINTS = {
        parede: 'Arraste para desenhar uma parede',
        janela: 'Toque numa parede para colocar uma janela',
        porta: 'Toque numa parede para colocar uma porta',
        ventilador: 'Arraste na direção em que ele sopra',
        selecionar: 'Toque em um item para ajustar',
        apagar: 'Toque no item que quer remover',
        mao: 'Arraste para mover a planta'
    };
    function draw() {
        const W = cv.clientWidth, H = cv.clientHeight, dpr = devicePixelRatio || 1;
        if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
            cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);
        $('hint').textContent = plan.walls.length ? HINTS[tool] : 'Comece desenhando as paredes. Cada quadrado tem 1 m.';
        $('hint').hidden = !!selected || busy;
        $('stale').hidden = !lastRun || lastRun === JSON.stringify(plan);
        const mod = v => ((v % PX) + PX) % PX;
        for (let x = mod(view[0]); x <= W; x += PX) line(ctx, [x, 0], [x, H], '#e3eef6', 1);
        for (let y = mod(view[1]); y <= H; y += PX) line(ctx, [0, y], [W, y], '#e3eef6', 1);
        ctx.save();
        ctx.translate(view[0], view[1]);
        const sel = selected && selected.ref;
        if (hover && hover.ref !== sel) halo(hover, '#ffc53d66', 18);
        if (selected) halo(selected, '#ffc53d', 22);
        for (const w of plan.walls) {
            line(ctx, point(w, 0), point(w, length(w)), '#0f2d4a', 8);
            if (w.wind !== 'livre') line(ctx, point(w, 0), point(w, length(w)), '#fa5252', 3, w.wind === 'parcial' ? [6, 8] : []);
            if (w.noSun) line(ctx, point(w, 0), point(w, length(w)), '#fcc419', 2, [2, 10]);
        }
        for (const o of plan.openings) {
            const w = plan.walls.find(v => v.id === o.wall);
            const a = point(w, o.offsetM), b = point(w, o.offsetM + o.widthM);
            line(ctx, a, b, '#fff', 9);
            line(ctx, a, b, o.type === 'janela' ? '#1763d6' : '#9a5b22', o.open ? 3 : 8, o.open ? [5, 4] : []);
        }
        for (const f of plan.fans) drawFan(ctx, f, PX, f === sel);
        ctx.fillStyle = '#0f2d4a'; ctx.font = 'bold 14px Figtree, sans-serif';
        plan.openings.forEach((o, i) => {          // mesmos números usados nas sugestões
            const [x, y] = point(plan.walls.find(v => v.id === o.wall), o.offsetM + o.widthM / 2);
            ctx.fillText(i + 1, x + 8, y - 6);
        });
        plan.fans.forEach((f, i) => ctx.fillText('V' + (i + 1), f.pos[0] * PX + 12, f.pos[1] * PX - 8));
        if (selected) handles(selected);
        if (drag) line(ctx, drag.a.map(v => v * PX), drag.b.map(v => v * PX), '#868e96', 4, [8, 6]);
        ctx.restore();
    }

    // pontas do objeto selecionado, em pixels
    function ends({ kind, ref }) {
        if (kind === 'wall') return [point(ref, 0), point(ref, length(ref))];
        if (kind === 'opening') {
            const w = plan.walls.find(v => v.id === ref.wall);
            return [point(w, ref.offsetM), point(w, ref.offsetM + ref.widthM)];
        }
        return [ref.pos.map(v => v * PX)];
    }
    function halo(item, color, width) {
        const [a, b] = ends(item);
        ctx.lineCap = 'round';
        if (b) line(ctx, a, b, color, width);
        else { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(a[0], a[1], width, 0, 7); ctx.fill(); }
        ctx.lineCap = 'butt';
    }
    function handles(item) {
        const pts = ends(item), xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), pad = pts.length > 1 ? 14 : 30;
        ctx.strokeStyle = '#0f2d4a'; ctx.lineWidth = 2; ctx.setLineDash([6, 4]);
        const x = Math.min(...xs) - pad, y = Math.min(...ys) - pad;
        ctx.strokeRect(x, y, Math.max(...xs) + pad - x, Math.max(...ys) + pad - y);
        ctx.setLineDash([]); ctx.fillStyle = '#fff';
        for (const [hx, hy] of pts.length > 1 ? pts : []) { ctx.fillRect(hx - 5, hy - 5, 10, 10); ctx.strokeRect(hx - 5, hy - 5, 10, 10); }
    }

    function panel() {
        const box = $('props');
        box.innerHTML = '';
        box.hidden = !selected;
        $('hint').hidden = !!selected;
        if (!selected) return;
        const { kind, ref } = selected;
        const title = document.createElement('strong');
        title.textContent = kind === 'wall' ? `Parede selecionada (${length(ref).toFixed(1)} m)`
            : kind === 'fan' ? `Ventilador V${plan.fans.indexOf(ref) + 1} selecionado`
            : `${ref.type === 'janela' ? 'Janela' : 'Porta'} ${plan.openings.indexOf(ref) + 1} selecionada`;
        box.append(title);
        const add = (label, el) => { const l = document.createElement('label'); l.append(label + ' ', el); box.append(l); };
        const select = (value, opts, fn) => {
            const s = document.createElement('select');
            for (const [v, t] of opts) s.add(new Option(t, v));
            s.value = value; s.onchange = () => { fn(s.value); draw(); };
            return s;
        };
        if (kind === 'wall') {
            add('Vento:', select(ref.wind, [['livre', 'livre'], ['parcial', 'parcial'], ['bloqueado', 'bloqueado']], v => ref.wind = v));
            add('Sol:', select(ref.noSun ? '1' : '0', [['0', 'recebe'], ['1', 'não recebe']], v => ref.noSun = v === '1'));
        } else if (kind === 'opening') {
            add(ref.type + ':', select(ref.open ? '1' : '0', [['1', 'aberta'], ['0', 'fechada']], v => ref.open = v === '1'));
        } else {
            add('Força:', select(ref.level, [['fraco', 'fraco'], ['medio', 'médio'], ['forte', 'forte']], v => ref.level = v));
            add('Sopra para:', select(String(ref.dirDeg), dirs(), v => ref.dirDeg = +v));
        }
        const del = document.createElement('button');
        del.textContent = 'Apagar'; del.onclick = () => remove(selected);
        box.append(del);
    }
    function remove(item) {
        if (!item || busy) return;
        const { kind, ref } = item;
        if (kind === 'fan') plan.fans.splice(plan.fans.indexOf(ref), 1);
        else if (kind === 'opening') plan.openings.splice(plan.openings.indexOf(ref), 1);
        else {
            plan.walls.splice(plan.walls.indexOf(ref), 1);
            plan.openings = plan.openings.filter(o => o.wall !== ref.id);
        }
        selected = hover = null; panel(); draw();
    }
    addEventListener('keydown', e => {
        if (e.target.closest('input, select')) return;
        if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(selected); }
        if (e.key === 'Escape') { selected = null; panel(); draw(); }
    });
    function dirs() {
        return ['Norte', 'Nordeste', 'Leste', 'Sudeste', 'Sul', 'Sudoeste', 'Oeste', 'Noroeste'].map((n, i) => [String(i * 45), n]);
    }

    const cursor = () => {
        cv.style.cursor = pan ? 'grabbing' : tool === 'mao' ? 'grab'
            : (tool === 'selecionar' || tool === 'apagar') ? (hover ? 'pointer' : 'default') : 'crosshair';
    };
    cv.onmousedown = e => { if (e.button === 1) e.preventDefault(); };   // sem autoscroll
    cv.onpointerdown = e => {
        if (e.button === 1 || (e.button === 0 && tool === 'mao')) {
            cv.setPointerCapture(e.pointerId);
            pan = { from: screen(e), view: [...view] };
            cursor();
            return;
        }
        if (busy || e.button !== 0) return;
        const p = mouse(e), s = p.map(snap);
        cv.setPointerCapture(e.pointerId);
        if (tool === 'parede' || tool === 'ventilador') drag = { a: s, b: s };
        else if (tool === 'janela' || tool === 'porta') {
            const hit = pick(p);
            if (hit && hit.kind === 'wall') {
                const width = Math.min(tool === 'janela' ? 1.2 : 0.8, length(hit.ref));
                const offsetM = Math.max(0, Math.min(length(hit.ref) - width, hit.s - width / 2));
                plan.openings.push({ wall: hit.ref.id, type: tool, offsetM, widthM: width, open: true });
            }
        } else {
            const hit = pick(p);
            if (tool === 'apagar') remove(hit);
            else { selected = hit; panel(); }
        }
        draw();
    };
    cv.onpointermove = e => {
        if (pan) {
            const s = screen(e);
            view = [pan.view[0] + s[0] - pan.from[0], pan.view[1] + s[1] - pan.from[1]];
            draw();
            return;
        }
        if (!drag) {
            hover = tool === 'selecionar' || tool === 'apagar' ? pick(mouse(e)) : null;
            cursor(); draw();
            return;
        }
        const s = mouse(e).map(snap);
        if (tool === 'parede') {                       // só horizontal ou vertical
            drag.b = Math.abs(s[0] - drag.a[0]) > Math.abs(s[1] - drag.a[1]) ? [s[0], drag.a[1]] : [drag.a[0], s[1]];
        } else drag.b = s;
        draw();
    };
    cv.onpointercancel = () => { pan = drag = null; cursor(); draw(); };
    cv.onpointerleave = () => { hover = null; draw(); };
    cv.onpointerup = () => {
        if (pan) { pan = null; cursor(); return; }
        if (!drag) return;
        const { a, b } = drag;
        drag = null;
        if (tool === 'parede' && Math.hypot(b[0] - a[0], b[1] - a[1]) >= 0.4)
            plan.walls.push({ id: 'w' + nextId++, a, b, noSun: false, wind: 'livre' });
        if (tool === 'ventilador') {
            let deg = Math.atan2(b[0] - a[0], a[1] - b[1]) * 180 / Math.PI;
            deg = (Math.round(deg / 45) * 45 + 360) % 360;
            plan.fans.push({ pos: a, dirDeg: deg, level: 'medio' });
        }
        draw();
    };

    // ---------- resultado ----------
    function heatmap(canvas, p, res) {
        const { nx: NX, ny: NY, origin } = res;
        canvas.width = 960;
        const c = canvas.getContext('2d'), k = canvas.width / NX;
        canvas.height = Math.round(NY * k);
        for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
            const i = y * NX + x;
            // a borda do domínio não tem média: copia a célula vizinha
            const j = Math.max(1, Math.min(NY - 2, y)) * NX + Math.max(1, Math.min(NX - 2, x));
            const t = Math.min(1, Math.hypot(res.ux[j], res.uy[j]) / LAT_PER_MS / 2);
            // vermelho = pouco vento, azul = muito vento
            c.fillStyle = res.solid[i] ? '#212529' : `hsl(${220 * t}, 80%, ${res.indoor[i] ? 62 : 86}%)`;
            c.fillRect(x * k, y * k, k + 1, k + 1);
        }
        for (let y = 4; y < NY; y += 8) for (let x = 4; x < NX; x += 8) {
            const i = y * NX + x, v = Math.hypot(res.ux[i], res.uy[i]);
            if (res.solid[i] || v < 0.003) continue;
            const dx = res.ux[i] / v * 3 * k, dy = res.uy[i] / v * 3 * k;
            arrow(c, [x * k - dx, y * k - dy], [x * k + dx, y * k + dy], '#000c', 1.2, 2.4 * k);
        }
        for (const f of p.fans) drawFan(c, { ...f, pos: [f.pos[0] - origin[0], f.pos[1] - origin[1]] }, k / CELL, false);
    }
    const ROWS = [
        ['Área com ar parado', m => `${m.stillPct.toFixed(0)}%`],
        ['Ar renovado', m => `${m.freshPct.toFixed(0)}%`],
        ['Velocidade média', m => `${m.meanMs.toFixed(2).replace('.', ',')} m/s`]
    ];
    const el = (tag, content) => { const e = document.createElement(tag); e.textContent = content; return e; };
    const headline = (a, b, changed) => !changed ? 'Sua planta já está bem resolvida para este vento'
        : b.stillPct < a.stillPct - 3 ? `Dá para reduzir o ar parado de ${a.stillPct.toFixed(0)}% para ${b.stillPct.toFixed(0)}%`
        : 'Dá para renovar melhor o ar da casa';

    // direção para fora da casa a partir do meio de uma abertura
    function outward(p, o, grid) {
        const { outside, origin, nx: NX } = grid;
        const w = p.walls.find(v => v.id === o.wall), L = length(w), s = o.offsetM + o.widthM / 2;
        const d = [(w.b[0] - w.a[0]) / L, (w.b[1] - w.a[1]) / L];
        const mid = [w.a[0] + d[0] * s, w.a[1] + d[1] * s];
        for (const sign of [1, -1]) {
            const n = [-d[1] * sign, d[0] * sign];
            const at = m => [mid[0] + n[0] * m, mid[1] + n[1] * m];
            const cell = q => Math.floor((q[1] - origin[1]) / CELL) * NX + Math.floor((q[0] - origin[0]) / CELL);
            if (outside[cell(at(0.35))] && !outside[cell(at(-0.45))]) {
                const deg = (Math.round(Math.atan2(n[0], -n[1]) * 4 / Math.PI) * 45 + 360) % 360;
                return { deg, inside: at(-0.45) };
            }
        }
        return null;                                    // abertura interna
    }
    const side = deg => dirs().find(d => +d[0] === deg)[1].toLowerCase();

    function candidates(p) {
        const list = [], grid = rasterize(p);
        p.openings.forEach((o, i) => {
            const out = outward(p, o, grid);
            const where = out ? `lado ${side(out.deg)}` : 'interna';
            const q = clone(p); q.openings[i].open = !o.open;
            list.push({ plan: q, label: `${o.open ? 'Fechar' : 'Abrir'} ${o.type} ${i + 1} (${where})` });
            if (!out || !o.open) return;
            p.fans.forEach((f, j) => {
                for (const [deg, verb] of [[out.deg, 'para fora'], [(out.deg + 180) % 360, 'para dentro']]) {
                    const r = clone(p);
                    r.fans[j].pos = out.inside; r.fans[j].dirDeg = deg;
                    list.push({ plan: r, label: `Levar ventilador V${j + 1} até ${o.type} ${i + 1} (${where}), soprando ${verb}` });
                }
            });
        });
        p.fans.forEach((f, j) => {
            for (const deg of [0, 90, 180, 270]) {
                if (deg === f.dirDeg) continue;
                const q = clone(p); q.fans[j].dirDeg = deg;
                list.push({ plan: q, label: `Virar ventilador V${j + 1} para ${side(deg)}` });
            }
        });
        return list;
    }

    function sunTips(p) {
        const grid = rasterize(p), tips = [];
        p.openings.forEach((o, i) => {
            const w = p.walls.find(v => v.id === o.wall), out = outward(p, o, grid);
            if (!out || w.noSun) return;
            if (out.deg >= 225 && out.deg <= 315) tips.push(`${o.type} ${i + 1} pega sol da tarde: cortina ou toldo.`);
            else if (out.deg >= 45 && out.deg <= 135) tips.push(`${o.type} ${i + 1} pega sol da manhã.`);
        });
        return tips;
    }

    const PHRASES = [
        'Trocando o ventilador quebrado...',
        'Plantando uma árvore...',
        'Eliminando todos os bilionários...',
        'Acabando com a indústria de combustíveis fósseis...',
        'Fechando portas do inferno...',
        'Abrindo as portas dos quartos...',
        'Pedindo ao sol para pegar mais leve...',
        'Negociando com o El Niño...',
        'Trocando asfalto por sombra...',
        'Lembrando que árvore é ar-condicionado de graça...',
        'Cobrando quem desmata...',
        'Explicando aos negacionistas que está calor mesmo...',
        'Instalando cobogós imaginários...'
    ];

    const loading = $('loading');
    let worker = null, timer = 0, finish = null;

    // Simulação fora da thread principal, para a tela de espera não travar.
    function startWorker() {
        const source = `(${simFactory})(self); onmessage = e => {
      try { postMessage({ res: Sim.simulate(e.data) }); } catch (err) { postMessage({ error: err.message }); }
    };`;
        const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
        worker = new Worker(url);
        URL.revokeObjectURL(url);
    }
    const run = p => new Promise((resolve, reject) => {
        worker.onmessage = e => e.data.error ? reject(new Error(e.data.error)) : resolve(e.data.res);
        worker.onerror = () => reject(new Error('O cálculo falhou. Recarregue a página e tente de novo.'));
        worker.postMessage(p);
    });

    function progress(fraction) {
        const pct = Math.round(fraction * 100);
        $('bar').style.width = `${pct}%`;
        $('track').setAttribute('aria-valuenow', pct);
        $('percent').textContent = `${pct}%`;
    }
    function openLoading() {
        let queue = [];
        const next = () => {
            if (!queue.length) queue = [...PHRASES].sort(() => Math.random() - 0.5);
            $('phrase').textContent = queue.pop();
        };
        next(); timer = setInterval(next, 2600);
        loading.classList.remove('done');
        $('loadingTitle').textContent = 'Sentindo o vento';
        $('show').hidden = true; $('cancel').hidden = false; $('cancel').textContent = 'Cancelar';
        progress(0);
        loading.showModal();
    }
    function endLoading(title, message) {
        clearInterval(timer);
        loading.classList.add('done');
        $('loadingTitle').textContent = title;
        $('phrase').textContent = message;
    }
    function stopWorker() { if (worker) worker.terminate(); worker = null; }
    function release() {
        clearInterval(timer); stopWorker();
        busy = false; $('run').disabled = false;
        draw();
    }

    async function calculate() {
        if (busy) return;
        plan.wind.speedMs = +$('windSpeed').value;
        busy = true; $('run').disabled = true;
        selected = null; panel(); draw();
        $('result').hidden = true; lastRun = null;
        openLoading();
        let cancelled = false;
        const job = new Promise((_, reject) => { finish = () => { cancelled = true; reject(new Error('cancelado')); }; });
        job.catch(() => {});
        const simulate = p => Promise.race([run(p), job]);
        try {
            startWorker();
            const base = clone(plan), before = await simulate(base);
            if (!before.metrics.cells) throw new Error('Não achei nenhum cômodo fechado. Feche as paredes e calcule de novo.');

            let best = { plan: base, res: before };
            const steps = [];
            for (let round = 0; round < 2; round++) {      // busca gulosa: até 2 mudanças
                const list = candidates(best.plan);
                let top = null;
                for (let i = 0; i < list.length; i++) {
                    progress(0.04 + 0.96 * (round + i / list.length) / 2);
                    const res = await simulate(list[i].plan);
                    if (!top || res.metrics.score > top.res.metrics.score) top = { ...list[i], res };
                }
                if (!top || top.res.metrics.score < best.res.metrics.score + 2) break;
                best = top; steps.push(top.label);
            }
            result = { before: before.metrics, after: best.res.metrics, steps, sun: sunTips(best.plan) };
            heatmap($('before'), base, before);
            heatmap($('after'), best.plan, best.res);
            $('headline').textContent = headline(result.before, result.after, steps.length);
            $('metrics').replaceChildren(...ROWS.map(([name, format]) => {
                const tr = document.createElement('tr');
                tr.append(el('th', name), el('td', format(result.before)), el('td', format(result.after)));
                return tr;
            }));
            $('tips').replaceChildren(...(steps.length ? steps : ['Nenhuma mudança testada trouxe ganho relevante.']).map(t => el('li', t)));
            $('sun').replaceChildren(...result.sun.map(t => el('li', t[0].toUpperCase() + t.slice(1))));
            lastRun = JSON.stringify(base);
            progress(1);
            endLoading('Pronto!', steps.length ? 'Achamos como melhorar o vento.' : 'Sua planta já está bem resolvida.');
            $('show').hidden = false; $('cancel').hidden = true;
            $('show').focus();
        } catch (err) {
            if (!cancelled) {
                endLoading('Não deu para calcular', err.message);
                $('cancel').textContent = 'Voltar à planta';
            }
        } finally { release(); }
    }
    function dismiss() {
        if (busy && finish) finish();
        loading.close();
        clearInterval(timer);
    }
    $('cancel').onclick = dismiss;
    loading.oncancel = e => { e.preventDefault(); if ($('show').hidden) dismiss(); else showResults(); };
    loading.onclose = () => { if (busy && finish) finish(); };
    function showResults() {
        loading.close();
        $('result').hidden = false;
        draw();
        const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
        requestAnimationFrame(() => $('result').scrollIntoView({ behavior: smooth ? 'smooth' : 'auto' }));
    }
    $('show').onclick = showResults;

    // ---------- bússola e visão ----------
    const compass = $('compass');
    function setWind(deg) {
        deg = ((Math.round(deg / 5) * 5) % 360 + 360) % 360;
        plan.wind.fromDeg = deg;
        $('needle').setAttribute('transform', `rotate(${deg})`);
        const name = dirs()[Math.round(deg / 45) % 8][1];
        $('windLabel').textContent = name;
        compass.setAttribute('aria-valuenow', deg);
        compass.setAttribute('aria-valuetext', `vento vem do ${name}`);
        draw();
    }
    function spin(e) {
        const r = compass.getBoundingClientRect();
        setWind(Math.atan2(e.clientX - r.left - r.width / 2, r.top + r.height / 2 - e.clientY) * 180 / Math.PI);
    }
    compass.onpointerdown = e => { if (busy || e.button !== 0) return; compass.setPointerCapture(e.pointerId); spin(e); };
    compass.onpointermove = e => { if (!busy && compass.hasPointerCapture(e.pointerId)) spin(e); };
    compass.onkeydown = e => {
        const step = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5 }[e.key];
        if (step && !busy) { e.preventDefault(); setWind(plan.wind.fromDeg + step); }
    };
    function center() {
        const W = cv.clientWidth, H = cv.clientHeight, small = W <= 720;
        const pad = small ? { l: 20, r: 20, t: 170, b: 170 } : { l: 110, r: 200, t: 40, b: 140 };
        const pts = plan.walls.flatMap(w => [w.a, w.b]);
        if (!pts.length) pts.push([0, 0], [8, 6]);
        const range = k => [Math.min(...pts.map(p => p[k])), Math.max(...pts.map(p => p[k]))];
        const [x0, x1] = range(0), [y0, y1] = range(1);
        const fit = Math.min((W - pad.l - pad.r) / Math.max(x1 - x0, 1), (H - pad.t - pad.b) / Math.max(y1 - y0, 1));
        PX = Math.max(22, Math.min(72, fit));
        view = [pad.l + (W - pad.l - pad.r) / 2 - (x0 + x1) / 2 * PX, pad.t + (H - pad.t - pad.b) / 2 - (y0 + y1) / 2 * PX];
        draw();
    }
    function zoom(factor, at = [cv.clientWidth / 2, cv.clientHeight / 2]) {
        const next = Math.max(18, Math.min(120, PX * factor));
        view = view.map((v, k) => at[k] - (at[k] - v) * next / PX);
        PX = next; draw();
    }
    $('center').onclick = center;
    $('zoomIn').onclick = () => zoom(1.25);
    $('zoomOut').onclick = () => zoom(0.8);
    cv.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * 0.0015), screen(e)); }, { passive: false });
    new ResizeObserver(draw).observe(cv);
    const showSpeed = () => $('speedOut').textContent = `${$('windSpeed').value.replace('.', ',')} m/s`;
    $('windSpeed').oninput = () => { plan.wind.speedMs = +$('windSpeed').value; showSpeed(); draw(); };
    $('split').oninput = e => document.querySelector('.compare').style.setProperty('--split', e.target.value + '%');
    $('openLabel').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('open').click(); } };

    // ---------- arquivos ----------
    function download(name, url) {
        const a = document.createElement('a'); a.href = url; a.download = name; a.click();
    }
    function load(p) {
        if (p.version !== 1 || !Array.isArray(p.walls) || !Array.isArray(p.openings) || !Array.isArray(p.fans)) throw new Error('formato inválido');
        plan = p; selected = null;
        nextId = 1 + Math.max(0, ...p.walls.map(w => +String(w.id).slice(1) || 0));
        hover = null;
        $('windSpeed').value = p.wind.speedMs; showSpeed(); setWind(p.wind.fromDeg);
        lastRun = null; $('result').hidden = true;
        panel(); center();
    }
    $('save').onclick = () => {
        plan.wind.speedMs = +$('windSpeed').value;
        download('planta.json', URL.createObjectURL(new Blob([JSON.stringify(plan, null, 2)], { type: 'application/json' })));
    };
    $('open').onchange = async e => {
        const file = e.target.files[0];
        if (!file) return;
        try { load(JSON.parse(await file.text())); } catch (err) { alert('Não consegui abrir: ' + err.message); }
        e.target.value = '';
    };
    $('png').onclick = () => {
        const a = $('before'), b = $('after'), out = document.createElement('canvas');
        const lines = [...result.steps, ...result.sun];
        const h = Math.max(a.height, b.height);
        out.width = a.width * 2 + 60; out.height = h + 220 + lines.length * 34;
        const c = out.getContext('2d');
        const write = (t, x, y, size, weight = 500) => { c.font = `${weight} ${size}px Figtree, sans-serif`; c.fillText(t, x, y); };
        c.fillStyle = '#fff'; c.fillRect(0, 0, out.width, out.height);
        c.drawImage(a, 20, 60); c.drawImage(b, a.width + 40, 60);
        c.fillStyle = '#0f2d4a';
        [['Antes', result.before, 20], ['Depois', result.after, a.width + 40]].forEach(([name, m, x]) => {
            write(name, x, 42, 32, 700);
            write(ROWS.map(([label, f]) => `${label}: ${f(m)}`).join('   '), x, h + 98, 22);
        });
        write('Cobogó. Vermelho = pouco vento, azul = muito vento. Estimativa em 2D.', 20, h + 140, 22);
        lines.forEach((t, i) => write('• ' + t, 20, h + 190 + i * 34, 24));
        download('antes-depois.png', out.toDataURL('image/png'));
    };

    const example = () => {
        const w = (id, a, b) => ({ id, a, b, noSun: false, wind: 'livre' });
        const o = (wall, type, offsetM, widthM, open) => ({ wall, type, offsetM, widthM, open });
        return {
            version: 1, cellSizeM: CELL, wind: { fromDeg: 90, speedMs: 3 },
            walls: [w('w1', [4, 3], [12, 3]), w('w2', [12, 3], [12, 9]), w('w3', [4, 9], [12, 9]), w('w4', [4, 3], [4, 9]), w('w5', [8, 3], [8, 9])],
            openings: [o('w2', 'janela', 2.4, 1.2, true), o('w4', 'janela', 2.4, 1.2, false), o('w5', 'porta', 4, 0.8, true)],
            fans: [{ pos: [6, 4.4], dirDeg: 180, level: 'medio' }]
        };
    };

    for (const b of document.querySelectorAll('[data-tool]')) b.onclick = () => {
        tool = b.dataset.tool; drag = hover = null;
        if (tool !== 'selecionar') { selected = null; panel(); }
        cursor(); draw();
        document.querySelectorAll('[data-tool]').forEach(x => x.classList.toggle('on', x === b));
    };
    $('run').onclick = calculate;
    $('example').onclick = () => load(example());
    $('clear').onclick = () => { if (confirm('Apagar a planta?')) load(empty()); };
    load(example());
})();
