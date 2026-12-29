// Tela de espera e Web Worker da simulação.
(function (app) {
    'use strict';
    const { $ } = app;

    const PHRASES = [
        'Trocando o ventilador quebrado...',
        'Plantando uma árvore...',
        'Eliminando todos os bilionários...',
        'Acabando com a indústria de combustíveis fósseis...',
        'Fechando portas do inferno...',
        'Abrindo as portas dos quartos...',
        'Pedindo ao sol para pegar mais leve...',
        'Negociando com o El Niño...',
        'Trocando asfalto por sombra...',
        'Lembrando que árvore é ar-condicionado de graça...',
        'Cobrando quem desmata...',
        'Explicando aos negacionistas que está calor mesmo...',
        'Instalando cobogós imaginários...'
    ];

    const loading = $('loading');
    let worker = null,
        timer = 0;

    // Simulação fora da thread principal, para a tela de espera não travar.
    function startWorker() {
        const source = `(${simFactory})(self); onmessage = e => {
      try { postMessage({ res: Sim.simulate(e.data) }); } catch (err) { postMessage({ error: err.message }); }
    };`;
        const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
        worker = new Worker(url);
        URL.revokeObjectURL(url);
    }
    const run = p =>
        new Promise((resolve, reject) => {
            worker.onmessage = e => (e.data.error ? reject(new Error(e.data.error)) : resolve(e.data.res));
            worker.onerror = () => reject(new Error('O cálculo falhou. Recarregue a página e tente de novo.'));
            worker.postMessage(p);
        });

    function progress(fraction) {
        const pct = Math.round(fraction * 100);
        $('bar').style.width = `${pct}%`;
        $('track').setAttribute('aria-valuenow', pct);
        $('percent').textContent = `${pct}%`;
    }
    function openLoading() {
        let queue = [];
        const next = () => {
            if (!queue.length) queue = [...PHRASES].sort(() => Math.random() - 0.5);
            $('phrase').textContent = queue.pop();
        };
        next();
        timer = setInterval(next, 2600);
        loading.classList.remove('done');
        $('loadingTitle').textContent = 'Sentindo o vento';
        $('show').hidden = true;
        $('cancel').hidden = false;
        $('cancel').textContent = 'Cancelar';
        progress(0);
        loading.showModal();
    }
    function endLoading(title, message) {
        clearInterval(timer);
        loading.classList.add('done');
        $('loadingTitle').textContent = title;
        $('phrase').textContent = message;
    }
    function stopWorker() {
        if (worker) worker.terminate();
        worker = null;
    }

    Object.assign(app, { loading, startWorker, stopWorker, run, progress, openLoading, endLoading });
})(window.Cobogo);
