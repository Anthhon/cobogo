# Cobogó

Simulador 2D de ventilação doméstica. HTML + JavaScript puro, sem build, sem servidor.

## Rodar
Abra `index.html` no navegador. Ou: `python3 -m http.server 8000` e acesse http://localhost:8000

## Publicar (GitHub Pages)
Suba os arquivos para um repositório público e ative Settings > Pages > Deploy from a branch > main / root.

## Limitações
- 2D: ignora ar quente subindo, telhado e altura de janelas.
- Parede "parcial" libera metade da abertura; "bloqueado" fecha para o vento. É aproximação.
- Casa de até 32 x 24 m. Casas grandes demoram mais para calcular.
- Modelo não validado com medições reais.

## Estrutura
| Arquivo | Responsabilidade |
|---|---|
| `js/sim.js` | Rasterização, LBM e métricas |
| `js/config.js`, `js/state.js` | Constantes e estado |
| `js/geometry.js`, `js/shapes.js` | Geometria e primitivas de desenho |
| `js/render.js`, `js/input.js`, `js/inspector.js` | Editor |
| `js/compass.js`, `js/view.js` | Bússola e zoom |
| `js/advisor.js`, `js/report.js` | Sugestões e resultado |
| `js/loading.js`, `js/main.js` | Tela de espera e cálculo |
| `js/files.js`, `js/boot.js` | Arquivos e inicialização |

## Contribuir
Veja [CONTRIBUTING.md](CONTRIBUTING.md). Licença MIT; ícones em [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).
