// Orquestra o cálculo e liga o que sobra.
(function (app) {
    'use strict';
    const {
        $,
        clone,
        state,
        draw,
        panel,
        findImprovements,
        showReport,
        loading,
        startWorker,
        stopWorker,
        run,
        progress,
        openLoading,
        endLoading
    } = app;

    let finish = null; // interrompe o cálculo em andamento

    async function calculate() {
        if (state.busy) return;
        state.plan.wind.speedMs = +$('windSpeed').value;
        state.busy = true;
        $('run').disabled = true;
        state.selected = null;
        panel();
        draw();
        $('result').hidden = true;
        state.lastRun = null;
        openLoading();
        let cancelled = false;
        const job = new Promise((_, reject) => {
            finish = () => {
                cancelled = true;
                reject(new Error('cancelado'));
            };
        });
        job.catch(() => {});
        const simulate = p => Promise.race([run(p), job]);
        try {
            startWorker();
            const base = clone(state.plan),
                before = await simulate(base);
            if (!before.metrics.cells)
                throw new Error('Não achei nenhum cômodo fechado. Feche as paredes e calcule de novo.');

            const { best, steps } = await findImprovements(base, before, simulate, progress);
            showReport(base, before, best, steps);
            state.lastRun = JSON.stringify(base);
            progress(1);
            endLoading(
                'Pronto!',
                steps.length ? 'Achamos como melhorar o vento.' : 'Sua planta já está bem resolvida.'
            );
            $('show').hidden = false;
            $('cancel').hidden = true;
            $('show').focus();
        } catch (err) {
            if (!cancelled) {
                endLoading('Não deu para calcular', err.message);
                $('cancel').textContent = 'Voltar à planta';
            }
        } finally {
            stopWorker();
            state.busy = false;
            $('run').disabled = false;
            draw();
        }
    }
    function dismiss() {
        if (state.busy && finish) finish();
        loading.close();
    }
    $('cancel').onclick = dismiss;
    loading.oncancel = e => {
        e.preventDefault();
        if ($('show').hidden) dismiss();
        else showResults();
    };
    loading.onclose = () => {
        if (state.busy && finish) finish();
    };
    function showResults() {
        loading.close();
        $('result').hidden = false;
        draw();
        const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
        requestAnimationFrame(() => $('result').scrollIntoView({ behavior: smooth ? 'smooth' : 'auto' }));
    }
    $('show').onclick = showResults;

    const showSpeed = () => ($('speedOut').textContent = `${$('windSpeed').value.replace('.', ',')} m/s`);
    $('windSpeed').oninput = () => {
        state.plan.wind.speedMs = +$('windSpeed').value;
        showSpeed();
        draw();
    };

    $('openLabel').onkeydown = e => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            $('open').click();
        }
    };
    $('run').onclick = calculate;
    new ResizeObserver(draw).observe($('editor'));
    app.showSpeed = showSpeed;
})(window.Cobogo);
