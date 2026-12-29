// Bússola que define de onde vem o vento.
(function (app) {
    'use strict';
    const { $, DIRECTIONS, state, draw } = app;

    const compass = $('compass');
    function setWind(deg) {
        deg = (((Math.round(deg / 5) * 5) % 360) + 360) % 360;
        state.plan.wind.fromDeg = deg;
        $('needle').setAttribute('transform', `rotate(${deg})`);
        const name = DIRECTIONS[Math.round(deg / 45) % 8];
        $('windLabel').textContent = name;
        compass.setAttribute('aria-valuenow', deg);
        compass.setAttribute('aria-valuetext', `vento vem do ${name}`);
        draw();
    }
    function spin(e) {
        const r = compass.getBoundingClientRect();
        setWind((Math.atan2(e.clientX - r.left - r.width / 2, r.top + r.height / 2 - e.clientY) * 180) / Math.PI);
    }
    compass.onpointerdown = e => {
        if (state.busy || e.button !== 0) return;
        compass.setPointerCapture(e.pointerId);
        spin(e);
    };
    compass.onpointermove = e => {
        if (!state.busy && compass.hasPointerCapture(e.pointerId)) spin(e);
    };
    compass.onkeydown = e => {
        const step = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5 }[e.key];
        if (step && !state.busy) {
            e.preventDefault();
            setWind(state.plan.wind.fromDeg + step);
        }
    };

    Object.assign(app, { setWind });
})(window.Cobogo);
