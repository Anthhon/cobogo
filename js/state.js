// Estado mutável do editor. Todos os módulos leem e escrevem aqui.
(function (app) {
    'use strict';
    const emptyPlan = () => ({
        version: 1,
        cellSizeM: Sim.CELL,
        wind: { fromDeg: 90, speedMs: 3 },
        walls: [],
        openings: [],
        fans: []
    });

    app.emptyPlan = emptyPlan;
    app.state = {
        plan: emptyPlan(),
        tool: 'parede',
        zoomPx: 50, // pixels por metro
        view: [0, 0], // deslocamento da tela em pixels
        drag: null, // parede ou ventilador sendo desenhado
        pan: null,
        hover: null,
        selected: null,
        nextId: 1,
        busy: false,
        lastRun: null, // planta (JSON) do último cálculo
        result: null
    };
})(window.Cobogo);
