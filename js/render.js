// Desenho do editor: grade, planta, seleção e dicas.
(function (app) {
    'use strict';
    const { $, COLORS, state, length, point, line, drawFan } = app;

    const cv = $('editor'),
        ctx = cv.getContext('2d');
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
        const W = cv.clientWidth,
            H = cv.clientHeight,
            dpr = devicePixelRatio || 1;
        if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
            cv.width = Math.round(W * dpr);
            cv.height = Math.round(H * dpr);
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);
        $('hint').textContent = state.plan.walls.length
            ? HINTS[state.tool]
            : 'Comece desenhando as paredes. Cada quadrado tem 1 m.';
        $('hint').hidden = !!state.selected || state.busy;
        $('stale').hidden = !state.lastRun || state.lastRun === JSON.stringify(state.plan);
        const mod = v => ((v % state.zoomPx) + state.zoomPx) % state.zoomPx;
        for (let x = mod(state.view[0]); x <= W; x += state.zoomPx) line(ctx, [x, 0], [x, H], COLORS.grid, 1);
        for (let y = mod(state.view[1]); y <= H; y += state.zoomPx) line(ctx, [0, y], [W, y], COLORS.grid, 1);
        ctx.save();
        ctx.translate(state.view[0], state.view[1]);
        const sel = state.selected && state.selected.ref;
        if (state.hover && state.hover.ref !== sel) halo(state.hover, COLORS.sun + '66', 18);
        if (state.selected) halo(state.selected, COLORS.sun, 22);
        for (const w of state.plan.walls) {
            line(ctx, point(w, 0), point(w, length(w)), COLORS.ink, 8);
            if (w.wind !== 'livre')
                line(ctx, point(w, 0), point(w, length(w)), COLORS.blocked, 3, w.wind === 'parcial' ? [6, 8] : []);
            if (w.noSun) line(ctx, point(w, 0), point(w, length(w)), COLORS.noSun, 2, [2, 10]);
        }
        for (const o of state.plan.openings) {
            const w = state.plan.walls.find(v => v.id === o.wall);
            const a = point(w, o.offsetM),
                b = point(w, o.offsetM + o.widthM);
            line(ctx, a, b, '#fff', 9);
            line(ctx, a, b, o.type === 'janela' ? COLORS.sea : COLORS.door, o.open ? 3 : 8, o.open ? [5, 4] : []);
        }
        for (const f of state.plan.fans) drawFan(ctx, f, state.zoomPx, f === sel);
        ctx.fillStyle = COLORS.ink;
        ctx.font = 'bold 14px Figtree, sans-serif';
        state.plan.openings.forEach((o, i) => {
            // mesmos números usados nas sugestões
            const [x, y] = point(
                state.plan.walls.find(v => v.id === o.wall),
                o.offsetM + o.widthM / 2
            );
            ctx.fillText(i + 1, x + 8, y - 6);
        });
        state.plan.fans.forEach((f, i) =>
            ctx.fillText('V' + (i + 1), f.pos[0] * state.zoomPx + 12, f.pos[1] * state.zoomPx - 8)
        );
        if (state.selected) handles(state.selected);
        if (state.drag)
            line(
                ctx,
                state.drag.a.map(v => v * state.zoomPx),
                state.drag.b.map(v => v * state.zoomPx),
                COLORS.preview,
                4,
                [8, 6]
            );
        ctx.restore();
    }

    // pontas do objeto selecionado, em pixels
    function ends({ kind, ref }) {
        if (kind === 'wall') return [point(ref, 0), point(ref, length(ref))];
        if (kind === 'opening') {
            const w = state.plan.walls.find(v => v.id === ref.wall);
            return [point(w, ref.offsetM), point(w, ref.offsetM + ref.widthM)];
        }
        return [ref.pos.map(v => v * state.zoomPx)];
    }
    function halo(item, color, width) {
        const [a, b] = ends(item);
        ctx.lineCap = 'round';
        if (b) line(ctx, a, b, color, width);
        else {
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(a[0], a[1], width, 0, 7);
            ctx.fill();
        }
        ctx.lineCap = 'butt';
    }
    function handles(item) {
        const pts = ends(item),
            xs = pts.map(p => p[0]),
            ys = pts.map(p => p[1]),
            pad = pts.length > 1 ? 14 : 30;
        ctx.strokeStyle = COLORS.ink;
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        const x = Math.min(...xs) - pad,
            y = Math.min(...ys) - pad;
        ctx.strokeRect(x, y, Math.max(...xs) + pad - x, Math.max(...ys) + pad - y);
        ctx.setLineDash([]);
        ctx.fillStyle = '#fff';
        for (const [hx, hy] of pts.length > 1 ? pts : []) {
            ctx.fillRect(hx - 5, hy - 5, 10, 10);
            ctx.strokeRect(hx - 5, hy - 5, 10, 10);
        }
    }

    Object.assign(app, { draw });
})(window.Cobogo);
