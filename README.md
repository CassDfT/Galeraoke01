# Karaokê da Galera

Karaokê de festa no navegador: sala por QR Code, fila justa, letra no celular de quem canta, emojis, nota do público e resumo da noite. Sem instalar nada e sem custo.

## Como funciona

- `docs/` é o site pronto (HTML, CSS e JS). Ele é gerado a partir de `src/`, não edite à mão.
- O Firebase guarda a sala em tempo real. O aparelho do palco (TV, notebook ou celular do host) é o único que avança a festa: chama, toca, encerra e calcula a nota.
- O celular de quem canta mostra o mesmo vídeo sem som e se corrige sozinho para acompanhar o palco (`src/sync.js`).
- `database.rules.json` define quem pode mexer em quê. Precisa estar publicado no Firebase.

## Colocar no ar

1. **Firebase** (plano Spark, sem cartão), em https://console.firebase.google.com
   1. Crie um projeto. O Google Analytics pode ficar desligado.
   2. Em Authentication, ative o método de login **Anônimo**.
   3. Em Realtime Database, crie o banco no modo bloqueado. Na aba Regras, cole o conteúdo de `database.rules.json` e publique.
   4. Em Configurações do projeto, adicione um app **Web** e copie o `firebaseConfig` para `src/config.js`. Confira se `databaseURL` veio junto.
2. **Site**: `npm install && npm run build`, envie para o GitHub e, em Settings > Pages, escolha a branch principal e a pasta `/docs`.

## Testes

- `npm test`: fila, nota, resumo, links e simulação da sincronia.
- `test/festa.e2e.mjs`: festa completa com três celulares e uma TV nos emuladores do Firebase (instruções no arquivo).
- `dist/demo.html`: a festa inteira em uma página, com vídeo simulado.
