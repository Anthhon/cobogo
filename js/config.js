// Constantes compartilhadas. Carregado antes dos outros módulos.
(function () {
    'use strict';
    const COLORS = {
        ink: '#0f2d4a',
        sea: '#1763d6',
        sun: '#ffc53d',
        door: '#9a5b22',
        fan: '#6c47d9',
        fanSelected: '#b87700',
        grid: '#e3eef6',
        blocked: '#fa5252',
        noSun: '#fcc419',
        preview: '#868e96'
    };
    const DIRECTIONS = ['Norte', 'Nordeste', 'Leste', 'Sudeste', 'Sul', 'Sudoeste', 'Oeste', 'Noroeste'];
    // pares [graus, nome] para os <select>
    const dirs = () => DIRECTIONS.map((name, i) => [String(i * 45), name]);
    const side = deg => DIRECTIONS[deg / 45].toLowerCase();
    const $ = id => document.getElementById(id);
    const clone = value => JSON.parse(JSON.stringify(value));

    window.Cobogo = { COLORS, DIRECTIONS, dirs, side, $, clone };
})();
