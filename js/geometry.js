// Geometria das paredes e seleção por posição (coordenadas em metros).
(function (app) {
    'use strict';
    const { state } = app;

    const length = w => Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    function project(w, p) {
        const L = length(w),
            dx = (w.b[0] - w.a[0]) / L,
            dy = (w.b[1] - w.a[1]) / L;
        const s = Math.max(0, Math.min(L, (p[0] - w.a[0]) * dx + (p[1] - w.a[1]) * dy));
        return { s, d: Math.hypot(p[0] - w.a[0] - dx * s, p[1] - w.a[1] - dy * s) };
    }

    function pick(p) {
        const fan = state.plan.fans.find(
            f => Math.hypot(f.pos[0] - p[0], f.pos[1] - p[1]) < Math.max(0.3, 18 / state.zoomPx)
        );
        if (fan) return { kind: 'fan', ref: fan };
        let best = null;
        for (const w of state.plan.walls) {
            const pr = project(w, p);
            if (pr.d < Math.max(0.25, 14 / state.zoomPx) && (!best || pr.d < best.d)) best = { w, ...pr };
        }
        if (!best) return null;
        const op = state.plan.openings.find(
            o => o.wall === best.w.id && best.s >= o.offsetM && best.s <= o.offsetM + o.widthM
        );
        return op ? { kind: 'opening', ref: op } : { kind: 'wall', ref: best.w, s: best.s };
    }

    Object.assign(app, { length, project, pick });
})(window.Cobogo);
