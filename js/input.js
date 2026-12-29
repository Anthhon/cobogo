// Ferramentas, ponteiro e teclado do editor.
(function (app) {
    'use strict';
    const { $, state, length, pick, draw, panel, remove } = app;

    const cv = $('editor');
    const snap = v => Math.round(v * 5) / 5; // grade de 20 cm

    // posição do ponteiro em pixels do canvas e em metros
    function screen(e) {
        const r = cv.getBoundingClientRect();
        return [e.clientX - r.left, e.clientY - r.top];
    }
    const mouse = e => {
        const [x, y] = screen(e);
        return [(x - state.view[0]) / state.zoomPx, (y - state.view[1]) / state.zoomPx];
    };

    const cursor = () => {
        cv.style.cursor = state.pan
            ? 'grabbing'
            : state.tool === 'mao'
              ? 'grab'
              : state.tool === 'selecionar' || state.tool === 'apagar'
                ? state.hover
                    ? 'pointer'
                    : 'default'
                : 'crosshair';
    };
    cv.onmousedown = e => {
        if (e.button === 1) e.preventDefault();
    }; // sem autoscroll
    cv.onpointerdown = e => {
        if (e.button === 1 || (e.button === 0 && state.tool === 'mao')) {
            cv.setPointerCapture(e.pointerId);
            state.pan = { from: screen(e), view: [...state.view] };
            cursor();
            return;
        }
        if (state.busy || e.button !== 0) return;
        const p = mouse(e),
            s = p.map(snap);
        cv.setPointerCapture(e.pointerId);
        if (state.tool === 'parede' || state.tool === 'ventilador') state.drag = { a: s, b: s };
        else if (state.tool === 'janela' || state.tool === 'porta') {
            const hit = pick(p);
            if (hit && hit.kind === 'wall') {
                const width = Math.min(state.tool === 'janela' ? 1.2 : 0.8, length(hit.ref));
                const offsetM = Math.max(0, Math.min(length(hit.ref) - width, hit.s - width / 2));
                state.plan.openings.push({ wall: hit.ref.id, type: state.tool, offsetM, widthM: width, open: true });
            }
        } else {
            const hit = pick(p);
            if (state.tool === 'apagar') remove(hit);
            else {
                state.selected = hit;
                panel();
            }
        }
        draw();
    };
    cv.onpointermove = e => {
        if (state.pan) {
            const s = screen(e);
            state.view = [state.pan.view[0] + s[0] - state.pan.from[0], state.pan.view[1] + s[1] - state.pan.from[1]];
            draw();
            return;
        }
        if (!state.drag) {
            state.hover = state.tool === 'selecionar' || state.tool === 'apagar' ? pick(mouse(e)) : null;
            cursor();
            draw();
            return;
        }
        const s = mouse(e).map(snap);
        if (state.tool === 'parede') {
            // só horizontal ou vertical
            state.drag.b =
                Math.abs(s[0] - state.drag.a[0]) > Math.abs(s[1] - state.drag.a[1])
                    ? [s[0], state.drag.a[1]]
                    : [state.drag.a[0], s[1]];
        } else state.drag.b = s;
        draw();
    };
    cv.onpointercancel = () => {
        state.pan = state.drag = null;
        cursor();
        draw();
    };
    cv.onpointerleave = () => {
        state.hover = null;
        draw();
    };
    cv.onpointerup = () => {
        if (state.pan) {
            state.pan = null;
            cursor();
            return;
        }
        if (!state.drag) return;
        const { a, b } = state.drag;
        state.drag = null;
        if (state.tool === 'parede' && Math.hypot(b[0] - a[0], b[1] - a[1]) >= 0.4)
            state.plan.walls.push({ id: 'w' + state.nextId++, a, b, noSun: false, wind: 'livre' });
        if (state.tool === 'ventilador') {
            let deg = (Math.atan2(b[0] - a[0], a[1] - b[1]) * 180) / Math.PI;
            deg = (Math.round(deg / 45) * 45 + 360) % 360;
            state.plan.fans.push({ pos: a, dirDeg: deg, level: 'medio' });
        }
        draw();
    };

    for (const b of document.querySelectorAll('[data-tool]'))
        b.onclick = () => {
            state.tool = b.dataset.tool;
            state.drag = state.hover = null;
            if (state.tool !== 'selecionar') {
                state.selected = null;
                panel();
            }
            cursor();
            draw();
            document.querySelectorAll('[data-tool]').forEach(x => x.classList.toggle('on', x === b));
        };

    addEventListener('keydown', e => {
        if (e.target.closest('input, select')) return;
        if (e.key === 'Delete' || e.key === 'Backspace') {
            e.preventDefault();
            remove(state.selected);
        }
        if (e.key === 'Escape') {
            state.selected = null;
            panel();
            draw();
        }
    });

    Object.assign(app, { screen });
})(window.Cobogo);
