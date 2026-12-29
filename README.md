# Sopro (MVP)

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
