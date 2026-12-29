// Zoom e enquadramento da planta.
(function (app) {
    'use strict';
    const { $, state, draw, screen } = app;

    const cv = $('editor');

    function center() {
        const W = cv.clientWidth,
            H = cv.clientHeight,
            small = W <= 720;
        const pad = small ? { l: 20, r: 20, t: 170, b: 170 } : { l: 110, r: 200, t: 40, b: 140 };
        const pts = state.plan.walls.flatMap(w => [w.a, w.b]);
        if (!pts.length) pts.push([0, 0], [8, 6]);
        const range = k => [Math.min(...pts.map(p => p[k])), Math.max(...pts.map(p => p[k]))];
        const [x0, x1] = range(0),
            [y0, y1] = range(1);
        const fit = Math.min((W - pad.l - pad.r) / Math.max(x1 - x0, 1), (H - pad.t - pad.b) / Math.max(y1 - y0, 1));
        state.zoomPx = Math.max(22, Math.min(72, fit));
        state.view = [
            pad.l + (W - pad.l - pad.r) / 2 - ((x0 + x1) / 2) * state.zoomPx,
            pad.t + (H - pad.t - pad.b) / 2 - ((y0 + y1) / 2) * state.zoomPx
        ];
        draw();
    }
    function zoom(factor, at = [cv.clientWidth / 2, cv.clientHeight / 2]) {
        const next = Math.max(18, Math.min(120, state.zoomPx * factor));
        state.view = state.view.map((v, k) => at[k] - ((at[k] - v) * next) / state.zoomPx);
        state.zoomPx = next;
        draw();
    }
    $('center').onclick = center;
    $('zoomIn').onclick = () => zoom(1.25);
    $('zoomOut').onclick = () => zoom(0.8);
    cv.addEventListener(
        'wheel',
        e => {
            e.preventDefault();
            zoom(Math.exp(-e.deltaY * 0.0015), screen(e));
        },
        { passive: false }
    );
    new ResizeObserver(draw).observe(cv);

    Object.assign(app, { center, zoom });
})(window.Cobogo);
