# RandomWalk

Мобильное PWA «прогулка-сюрприз» по Еревану: выбрал радиус → стрелка ведёт к случайному интересному месту.

Продакшен: https://demansh.github.io/randomwalk/

## Запуск

```sh
nvm use          # Node из .nvmrc
npm ci
npm run dev      # dev-сервер, доступен в локальной сети
```

Другие команды: `npm run build`, `npm run preview`, `npm test`, `npm run lint`, `npm run format`.

`VITE_BASE` задаёт базовый путь сборки (по умолчанию `/randomwalk/`).

## Открыть с телефона

Геолокация и датчики работают только по HTTPS, поэтому адрес вида `http://192.168.x.x:5173` подходит лишь для
проверки вёрстки. Для полноценной проверки есть два варианта:

- **HTTPS-туннель** к dev-серверу, например `npx cloudflared tunnel --url http://localhost:5173`
  или `ngrok http 5173`. Открыть выданный `https://` адрес на телефоне.
- **GitHub Pages**: push в `master` запускает `.github/workflows/deploy.yml` (lint → test → build → deploy).
  В настройках репозитория должно быть выбрано Settings → Pages → Source: GitHub Actions.

## Документация

Требования, архитектура и задачи лежат в [docs/](docs/README.md).
