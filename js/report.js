// Resultado: mapas antes/depois, tabela, dicas e exportação em PNG.
(function (app) {
    'use strict';
    const { $, COLORS, state, arrow, drawFan, sunTips } = app;

    const { CELL, LAT_PER_MS } = Sim;

    function heatmap(canvas, p, res) {
        const { nx: NX, ny: NY, origin } = res;
        canvas.width = 960;
        const c = canvas.getContext('2d'),
            k = canvas.width / NX;
        canvas.height = Math.round(NY * k);
        for (let y = 0; y < NY; y++)
            for (let x = 0; x < NX; x++) {
                const i = y * NX + x;
                // a borda do domínio não tem média: copia a célula vizinha
                const j = Math.max(1, Math.min(NY - 2, y)) * NX + Math.max(1, Math.min(NX - 2, x));
                const t = Math.min(1, Math.hypot(res.ux[j], res.uy[j]) / LAT_PER_MS / 2);
                // vermelho = pouco vento, azul = muito vento
                c.fillStyle = res.solid[i] ? '#212529' : `hsl(${220 * t}, 80%, ${res.indoor[i] ? 62 : 86}%)`;
                c.fillRect(x * k, y * k, k + 1, k + 1);
            }
        for (let y = 4; y < NY; y += 8)
            for (let x = 4; x < NX; x += 8) {
                const i = y * NX + x,
                    v = Math.hypot(res.ux[i], res.uy[i]);
                if (res.solid[i] || v < 0.003) continue;
                const dx = (res.ux[i] / v) * 3 * k,
                    dy = (res.uy[i] / v) * 3 * k;
                arrow(c, [x * k - dx, y * k - dy], [x * k + dx, y * k + dy], '#000c', 1.2, 2.4 * k);
            }
        for (const f of p.fans)
            drawFan(c, { ...f, pos: [f.pos[0] - origin[0], f.pos[1] - origin[1]] }, k / CELL, false);
    }
    const ROWS = [
        ['Área com ar parado', m => `${m.stillPct.toFixed(0)}%`],
        ['Ar renovado', m => `${m.freshPct.toFixed(0)}%`],
        ['Velocidade média', m => `${m.meanMs.toFixed(2).replace('.', ',')} m/s`]
    ];
    const el = (tag, content) => {
        const e = document.createElement(tag);
        e.textContent = content;
        return e;
    };
    const headline = (a, b, changed) =>
        !changed
            ? 'Sua planta já está bem resolvida para este vento'
            : b.stillPct < a.stillPct - 3
              ? `Dá para reduzir o ar parado de ${a.stillPct.toFixed(0)}% para ${b.stillPct.toFixed(0)}%`
              : 'Dá para renovar melhor o ar da casa';

    function showReport(base, before, best, steps) {
        state.result = { before: before.metrics, after: best.res.metrics, steps, sun: sunTips(best.plan) };
        heatmap($('before'), base, before);
        heatmap($('after'), best.plan, best.res);
        $('headline').textContent = headline(state.result.before, state.result.after, steps.length);
        $('metrics').replaceChildren(
            ...ROWS.map(([name, format]) => {
                const tr = document.createElement('tr');
                tr.append(el('th', name), el('td', format(state.result.before)), el('td', format(state.result.after)));
                return tr;
            })
        );
        const tips = steps.length ? steps : ['Nenhuma mudança testada trouxe ganho relevante.'];
        $('tips').replaceChildren(...tips.map(t => el('li', t)));
        $('sun').replaceChildren(...state.result.sun.map(t => el('li', t[0].toUpperCase() + t.slice(1))));
    }

    function download(name, url) {
        const a = document.createElement('a');
        a.href = url;
        a.download = name;
        a.click();
    }

    $('split').oninput = e => document.querySelector('.compare').style.setProperty('--split', e.target.value + '%');

    $('png').onclick = () => {
        const a = $('before'),
            b = $('after'),
            out = document.createElement('canvas');
        const lines = [...state.result.steps, ...state.result.sun];
        const h = Math.max(a.height, b.height);
        out.width = a.width * 2 + 60;
        out.height = h + 220 + lines.length * 34;
        const c = out.getContext('2d');
        const write = (t, x, y, size, weight = 500) => {
            c.font = `${weight} ${size}px Figtree, sans-serif`;
            c.fillText(t, x, y);
        };
        c.fillStyle = '#fff';
        c.fillRect(0, 0, out.width, out.height);
        c.drawImage(a, 20, 60);
        c.drawImage(b, a.width + 40, 60);
        c.fillStyle = COLORS.ink;
        [
            ['Antes', state.result.before, 20],
            ['Depois', state.result.after, a.width + 40]
        ].forEach(([name, m, x]) => {
            write(name, x, 42, 32, 700);
            write(ROWS.map(([label, f]) => `${label}: ${f(m)}`).join('   '), x, h + 98, 22);
        });
        write('Cobogó. Vermelho = pouco vento, azul = muito vento. Estimativa em 2D.', 20, h + 140, 22);
        lines.forEach((t, i) => write('• ' + t, 20, h + 190 + i * 34, 24));
        download('antes-depois.png', out.toDataURL('image/png'));
    };

    Object.assign(app, { showReport, download });
})(window.Cobogo);
