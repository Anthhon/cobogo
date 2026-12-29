// Painel do item selecionado e remoção de itens.
(function (app) {
    'use strict';
    const { $, dirs, state, length, draw } = app;

    function panel() {
        const box = $('props');
        box.replaceChildren();
        box.hidden = !state.selected;
        $('hint').hidden = !!state.selected;
        if (!state.selected) return;
        const { kind, ref } = state.selected;
        const title = document.createElement('strong');
        title.textContent =
            kind === 'wall'
                ? `Parede selecionada (${length(ref).toFixed(1)} m)`
                : kind === 'fan'
                  ? `Ventilador V${state.plan.fans.indexOf(ref) + 1} selecionado`
                  : `${ref.type === 'janela' ? 'Janela' : 'Porta'} ${state.plan.openings.indexOf(ref) + 1} selecionada`;
        box.append(title);
        const add = (label, el) => {
            const l = document.createElement('label');
            l.append(label + ' ', el);
            box.append(l);
        };
        const select = (value, opts, fn) => {
            const s = document.createElement('select');
            for (const [v, t] of opts) s.add(new Option(t, v));
            s.value = value;
            s.onchange = () => {
                fn(s.value);
                draw();
            };
            return s;
        };
        if (kind === 'wall') {
            add(
                'Vento:',
                select(
                    ref.wind,
                    [
                        ['livre', 'livre'],
                        ['parcial', 'parcial'],
                        ['bloqueado', 'bloqueado']
                    ],
                    v => (ref.wind = v)
                )
            );
            add(
                'Sol:',
                select(
                    ref.noSun ? '1' : '0',
                    [
                        ['0', 'recebe'],
                        ['1', 'não recebe']
                    ],
                    v => (ref.noSun = v === '1')
                )
            );
        } else if (kind === 'opening') {
            add(
                ref.type + ':',
                select(
                    ref.open ? '1' : '0',
                    [
                        ['1', 'aberta'],
                        ['0', 'fechada']
                    ],
                    v => (ref.open = v === '1')
                )
            );
        } else {
            add(
                'Força:',
                select(
                    ref.level,
                    [
                        ['fraco', 'fraco'],
                        ['medio', 'médio'],
                        ['forte', 'forte']
                    ],
                    v => (ref.level = v)
                )
            );
            add(
                'Sopra para:',
                select(String(ref.dirDeg), dirs(), v => (ref.dirDeg = +v))
            );
        }
        const del = document.createElement('button');
        del.textContent = 'Apagar';
        del.onclick = () => remove(state.selected);
        box.append(del);
    }
    function remove(item) {
        if (!item || state.busy) return;
        const { kind, ref } = item;
        if (kind === 'fan') state.plan.fans.splice(state.plan.fans.indexOf(ref), 1);
        else if (kind === 'opening') state.plan.openings.splice(state.plan.openings.indexOf(ref), 1);
        else {
            state.plan.walls.splice(state.plan.walls.indexOf(ref), 1);
            state.plan.openings = state.plan.openings.filter(o => o.wall !== ref.id);
        }
        state.selected = state.hover = null;
        panel();
        draw();
    }

    Object.assign(app, { panel, remove });
})(window.Cobogo);
