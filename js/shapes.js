// Primitivas de desenho em canvas, usadas pelo editor e pelo resultado.
(function (app) {
    'use strict';
    const { COLORS, state, length } = app;

    // ponto a `s` metros do início da parede, em pixels
    const point = (w, s) => {
        const L = length(w);
        return [
            (w.a[0] + ((w.b[0] - w.a[0]) * s) / L) * state.zoomPx,
            (w.a[1] + ((w.b[1] - w.a[1]) * s) / L) * state.zoomPx
        ];
    };
    function line(c, a, b, color, width, dash = []) {
        c.beginPath();
        c.setLineDash(dash);
        c.strokeStyle = color;
        c.lineWidth = width;
        c.moveTo(a[0], a[1]);
        c.lineTo(b[0], b[1]);
        c.stroke();
        c.setLineDash([]);
    }
    function arrow(c, a, b, color, width, head) {
        const t = Math.atan2(b[1] - a[1], b[0] - a[0]);
        line(c, a, [b[0] - Math.cos(t) * head * 0.7, b[1] - Math.sin(t) * head * 0.7], color, width);
        c.fillStyle = color;
        c.beginPath();
        c.moveTo(b[0], b[1]);
        for (const d of [-0.45, 0.45]) c.lineTo(b[0] - Math.cos(t + d) * head, b[1] - Math.sin(t + d) * head);
        c.closePath();
        c.fill();
    }
    // ícone do ventilador lido do sprite do index.html, para existir um só desenho
    const fanIcon = [...document.querySelectorAll('#i-ventilador path')].map(p => new Path2D(p.getAttribute('d')));

    function drawFan(c, f, scale, hi) {
        const x = f.pos[0] * scale,
            y = f.pos[1] * scale,
            a = (f.dirDeg * Math.PI) / 180;
        const color = hi ? COLORS.fanSelected : COLORS.fan;
        const radius = scale * 0.26;
        const start = [x + Math.sin(a) * radius, y - Math.cos(a) * radius];
        const tip = [x + Math.sin(a) * scale * 0.65, y - Math.cos(a) * scale * 0.65];
        arrow(c, start, tip, color, 3, scale * 0.2);
        c.save();
        c.translate(x - radius, y - radius);
        c.scale(radius / 12, radius / 12); // o ícone tem 24 x 24
        c.strokeStyle = color;
        c.lineWidth = 2.2;
        c.lineCap = 'round';
        c.lineJoin = 'round';
        fanIcon.forEach(path => c.stroke(path));
        c.restore();
    }

    Object.assign(app, { point, line, arrow, drawFan });
})(window.Cobogo);
