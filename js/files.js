// Importar, exportar e planta padrão.
(function (app) {
    'use strict';
    const { $, state, emptyPlan, panel, center, setWind, showSpeed, download } = app;

    function load(p) {
        if (p.version !== 1 || !Array.isArray(p.walls) || !Array.isArray(p.openings) || !Array.isArray(p.fans))
            throw new Error('formato inválido');
        state.plan = p;
        state.selected = null;
        state.nextId = 1 + Math.max(0, ...p.walls.map(w => +String(w.id).slice(1) || 0));
        state.hover = null;
        $('windSpeed').value = p.wind.speedMs;
        showSpeed();
        setWind(p.wind.fromDeg);
        state.lastRun = null;
        $('result').hidden = true;
        panel();
        center();
    }

    $('save').onclick = () => {
        state.plan.wind.speedMs = +$('windSpeed').value;
        download(
            'planta.json',
            URL.createObjectURL(new Blob([JSON.stringify(state.plan, null, 2)], { type: 'application/json' }))
        );
    };
    $('open').onchange = async e => {
        const file = e.target.files[0];
        if (!file) return;
        try {
            load(JSON.parse(await file.text()));
        } catch (err) {
            alert('Não consegui abrir: ' + err.message);
        }
        e.target.value = '';
    };

    const { CELL } = Sim;
    const example = () => {
        const w = (id, a, b) => ({ id, a, b, noSun: false, wind: 'livre' });
        const o = (wall, type, offsetM, widthM, open) => ({ wall, type, offsetM, widthM, open });
        return {
            version: 1,
            cellSizeM: CELL,
            wind: { fromDeg: 90, speedMs: 3 },
            walls: [
                w('w1', [4, 3], [12, 3]),
                w('w2', [12, 3], [12, 9]),
                w('w3', [4, 9], [12, 9]),
                w('w4', [4, 3], [4, 9]),
                w('w5', [8, 3], [8, 9])
            ],
            openings: [
                o('w2', 'janela', 2.4, 1.2, true),
                o('w4', 'janela', 2.4, 1.2, false),
                o('w5', 'porta', 4, 0.8, true)
            ],
            fans: [{ pos: [6, 4.4], dirDeg: 180, level: 'medio' }]
        };
    };

    $('example').onclick = () => load(example());
    $('clear').onclick = () => {
        if (confirm('Apagar a planta?')) load(emptyPlan());
    };

    app.loadExample = () => load(example());
})(window.Cobogo);
