# Como contribuir

1. Faça um fork e crie um branch a partir do `main`.
2. Abra `index.html` no navegador. Não há build nem dependências para rodar.
3. Antes do pull request: `npm test` e `npm run format` (precisa de Node 18+).

## Regras do projeto
- Tudo roda no cliente, inclusive abrindo por `file://`. Por isso usamos scripts clássicos, sem ES modules.
- `js/sim.js` não acessa o DOM. A função `simFactory` é copiada como texto para o Web Worker,
  então não pode depender de nada definido fora dela.
- A ordem dos `<script>` no `index.html` importa. Módulos compartilham o objeto `window.Cobogo`.
- O formato da planta (JSON) é público: mudanças incompatíveis exigem novo `version`.
- Ícones novos vêm do conjunto Tabler, em https://icon-sets.iconify.design/tabler/
- Textos da interface e comentários em português.
