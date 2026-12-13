# T01. Каркас проекта и деплой на GitHub Pages

**Зависит от:** —

## Цель

Пустое, но рабочее приложение, которое собирается, проверяется и автоматически деплоится на GitHub Pages по HTTPS.
HTTPS нужен с первого дня: без него не работают геолокация и датчики на телефоне.

## Что сделать

1. Инициализировать Vite (шаблон `vanilla-ts`). TypeScript в strict-режиме, Node LTS, `.nvmrc`.
2. Настроить ESLint (typescript-eslint) и Prettier.
3. Настроить Vitest и добавить smoke-тест.
4. Скрипты в `package.json`: `dev`, `build`, `preview`, `test`, `lint`, `format`.
5. В `vite.config.ts` задать `base` из env (`VITE_BASE`, по умолчанию `/randomwalk/`).
6. `server.host: true`, чтобы открывать dev-сервер с телефона в локальной сети.
7. Создать структуру папок из `architecture.md` с пустыми `index.ts` там, где они нужны.
8. Добавить `.github/workflows/deploy.yml`: на push в `master` (ветка по умолчанию) — `npm ci` → lint → test → build → `actions/deploy-pages`.
9. Добавить `.gitignore` (node_modules, dist, coverage, .env*).
10. Сделать страницу-заглушку: заголовок «RandomWalk» и mobile viewport meta.
11. Добавить в `README.md` в корне: как запустить, как открыть с телефона (HTTPS-туннель или Pages), ссылку на `docs/`.

## Критерии приемки

- [ ] `npm ci && npm run lint && npm test && npm run build` проходят локально без ошибок и предупреждений.
- [ ] Push в `master` запускает workflow, который публикует сайт на `https://<user>.github.io/randomwalk/`.
- [ ] Страница открывается на телефоне по HTTPS, viewport корректный (без зума и горизонтального скролла).
- [ ] При намеренной ошибке линтера или теста workflow падает и не деплоит.
- [ ] Структура папок соответствует `architecture.md`.

## Вне скоупа

PWA и service worker (T13), любые экраны и логика.
