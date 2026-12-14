# Архитектура

## Стек

- Vite + TypeScript (strict), без UI-фреймворка. Экраны — DOM-модули.
- Vitest — unit-тесты. ESLint + Prettier.
- `vite-plugin-pwa` — manifest и service worker.
- Node-скрипт `scripts/build-poi.ts` (запуск через `tsx`) — выгрузка POI.
- GitHub Pages + GitHub Actions — деплой и еженедельная пересборка POI.
- GoatCounter — приватная аналитика событий.

## Структура

```
scripts/build-poi.ts          выгрузка OSM → public/poi.json (CLI, ввод-вывод)
scripts/poi/                  шаги выгрузки: overpass, normalize, filter, score, dedupe, serialize
public/poi.json               данные мест (генерируется, коммитится)
src/
  main.ts                     точка входа, связывает модули
  geo/                        haversine, bearing, смещение точки, кольцо, разница азимутов (чистые функции)
  poi/                        формат poi.json (общий со скриптом), загрузка, проверка зоны покрытия
  picker/                     выбор места, реролл, fallback (чистые функции, RNG инъектируется)
  sensors/
    position.ts               PositionSource: реальный (watchPosition), фабрика по ?sim
    simulator*.ts             симулятор и его управление (отдельный чанк, грузится только по ?sim)
    heading.ts                компас iOS/Android, GPS-курс, сглаживание, выбор режима
  navigation/                 контроллер: расстояние, азимут стрелки, прибытие, тренд, Wake Lock
  session/                    машина состояний + localStorage
  i18n/                       словари ru/en, выбор языка
  analytics/                  обёртка GoatCounter
  ui/                         экраны и компоненты (стрелка, кнопки)
.github/workflows/
  deploy.yml                  lint + test + build → Pages (на push и через workflow_call)
  poi.yml                     cron раз в неделю: build-poi → commit, если изменились items → вызов deploy.yml
```

Чистые модули (`geo`, `picker`, `poi`, логика `navigation`, `session`) не обращаются к `window` и браузерным API
напрямую. Браузерные зависимости передаются параметрами, чтобы их можно было тестировать.

## Формат `public/poi.json`

```json
{
  "version": 2,
  "generatedAt": "2026-12-13T00:00:00Z",
  "bbox": [40.06, 44.36, 40.25, 44.62],
  "items": [[40.18123, 44.51456, 3, 5, "Музей Х", "Museum X", "Թանգարան X", "n123456", "museum"]]
}
```

- `bbox` = `[minLat, minLon, maxLat, maxLon]`, вычисляется по фактическим данным.
- `generatedAt` — момент среза данных OSM (`osm3s.timestamp_osm_base` из ответа Overpass), а не время запуска
  скрипта. Поэтому повторная сборка из кэша даёт идентичный файл.
- `items` отсортированы по `osmId`: сначала тип (`n`, `w`, `r`), затем числовой id.
- Элемент: `[lat, lon, category, score, nameRu, nameEn, nameLocal, osmId, kind]` (версия 2; `kind` добавлен 2026-12-14).
  - Координаты округлены до 5 знаков (~1 м).
  - Имена — строка или `null`.
  - `osmId` — тип (`n`/`w`/`r`) + id.
- Категории: `1` — парк/сквер, `2` — арт/мурал/галерея, `3` — достопримечательность. Код `0` (бывшие кафе) не
  используется и в датасете не встречается.
- `kind` — подтип для подписи на финальном экране или `null` (тогда подпись по категории). Определяется по тегам,
  первое совпадение сверху вниз внутри категории:

  | Категория | `kind` | Теги | Подпись |
  |---|---|---|---|
  | парк | `park` | `leisure=park` | Парк |
  | парк | `garden` | `leisure=garden` | Сад |
  | арт | `fountain` | `amenity=fountain`, `artwork_type=fountain` | Фонтан |
  | арт | `gallery` | `tourism=gallery`, `amenity=arts_centre` | Галерея |
  | арт | `mural` | `artwork_type=mural\|graffiti\|mosaic\|painting` | Мурал |
  | арт | `sculpture` | `artwork_type=sculpture\|statue\|bust\|installation\|relief`, `memorial=statue\|bust\|sculpture` | Скульптура |
  | дост. | `museum` | `tourism=museum` | Музей |
  | дост. | `church` / `mosque` / `synagogue` / `worship` | `amenity=place_of_worship` + `religion=christian\|muslim\|jewish\|*` | Церковь / Мечеть / Синагога / Храм |
  | дост. | `theatre` | `amenity=theatre` | Театр |
  | дост. | `cinema` | `amenity=cinema` | Кинотеатр |
  | дост. | `market` | `amenity=marketplace` | Рынок |
  | дост. | `viewpoint` | `tourism=viewpoint` | Смотровая площадка |
  | дост. | `monument` | `historic=memorial\|monument` | Памятник |
  | дост. | `historic_site` | `historic=ruins\|archaeological_site\|tomb\|castle\|fort` | Историческое место |

## Выгрузка и скоринг POI (T03)

- Область: административная граница Еревана в Overpass
  (`area["boundary"="administrative"]["admin_level"="4"]["name:en"="Yerevan"]`, relation 364087;
  проверено 2026-12-13).
- Шаги: `fetchRaw → normalize → filter → score → dedupe → serialize`. Score считается до дедупликации, потому что
  она оставляет запись с большим score.
- Теги:

  | Категория | Теги OSM |
  |---|---|
  | парк | `leisure=park\|garden` |
  | арт | `tourism=artwork\|gallery`, `amenity=fountain\|arts_centre` |
  | достопримечательность | `historic=*` (кроме `boundary_stone`), `tourism=attraction\|viewpoint`, `building` + `wikidata`¹, `amenity=place_of_worship\|theatre\|cinema\|marketplace`, `tourism=museum` |

- ¹ Кроме зданий с `office=*`, `diplomatic=*` или `amenity=embassy` (посольства, офисы). Исключение касается только
  правила `building` + `wikidata`: здание с `historic=*` или `tourism=attraction` остаётся достопримечательностью.
- Если объект подходит под несколько категорий, берётся первая по порядку: парк → арт →
  достопримечательность. `historic=no` не считается достопримечательностью.
- Исключить: `access=private|no`, мемориальные доски `memorial=plaque` (решение 2026-12-14),
  безымянные объекты (кроме `artwork_type=mural`), `garden` без имени.
- Точка назначения:
  - узел — сам узел;
  - way или relation кроме парков — центроид;
  - парк — ближайшая к центроиду точка контура (вход, а не середина пруда).
- Безымянный — нет ни `name`, ни `name:ru`, ни `name:en`.
- Дедупликация: одна категория, совпадающее имя (первое из `name`, `name:en`, `name:ru`, без учёта регистра и
  крайних пробелов), расстояние < 50 м — оставить запись с большим score, при равенстве — с меньшим `osmId`.
- Score (минимум 1): `1` база, `+3` wikidata/wikipedia, `+2` heritage, `+1` name, `+2` artwork_type=mural,
  `+1` tourism=viewpoint.

## Детали мест `public/poi-details.json` (T14)

- Собирается в `build:poi` после `poi.json`: Wikidata `wbgetentities` (P18, sitelinks `ruwiki`/`enwiki`) →
  Википедия `prop=extracts` (вступление, 2 предложения, plain text) → Commons `imageinfo/extmetadata`
  (Artist без HTML, LicenseShortName). Только места с тегом `wikidata` (первое значение, если их несколько).
- Сырые ответы — `.cache/wiki.json`. Ошибка Wikimedia: предупреждение, старый файл остаётся.
- Формат (ключи отсортированы как `items` в `poi.json`; место без фото и статей не попадает в файл):

  ```json
  { "version": 1, "items": { "n123": {
      "image": { "file": "Name.jpg", "credit": "Автор, CC BY-SA 4.0" },
      "ru": { "title": "Статья", "extract": "Два предложения." },
      "en": { "title": "Article", "extract": "Two sentences." } } } }
  ```

  Любое из полей `image`, `ru`, `en` может отсутствовать, `credit` может быть `null`.
- Приложение грузит файл лениво на финальном экране. Фото — `commons.wikimedia.org/wiki/Special:FilePath/<file>?width=640`,
  подпись ведёт на страницу файла. Текст — на языке интерфейса, иначе на другом.

## Алгоритм выбора (T05)

1. Кандидаты — места с `R − 0.5 ≤ d ≤ R + 0.5` км, не предлагавшиеся в текущей сессии.
2. При реролле — только места с `angleDiff(bearing, prevBearing) ≥ 90°`. Если таких нет, порог 45°. Если и таких
   нет, без ограничения по углу.
3. Пусто — повтор шагов 1–2 с допуском ±1 км. Снова пусто — результат `none`.
   В обоих кольцах места ближе 300 м не рассматриваются (иначе при R = 1 км fallback может дать цель «под ногами»).
4. Взвешенный случайный выбор с весом = score.

## Направление стрелки (T09, T11)

- `arrowAngle = normalize(bearingToTarget − deviceHeading)`.
- Heading устройства:
  - iOS: `webkitCompassHeading`;
  - остальные: событие `deviceorientationabsolute` (или `deviceorientation` с `absolute = true`), heading
    вычисляется из alpha/beta/gamma. Формула W3C DeviceOrientation spec даёт направление «из спины» телефона и
    вырождается, когда телефон лежит плоско. Поэтому берётся направление той оси устройства (верхний край или
    спина), у которой больше горизонтальная проекция. При нулевом крене обе дают одно и то же;
  - к результату добавляется `screen.orientation.angle`.
- Сглаживание: экспоненциальное по единичному вектору (sin/cos), коэффициент ~0.2. Это корректно обрабатывает
  переход 359°→0°.
- Выбор режима:
  - `compass` — валидный heading поступал за последние 2 с;
  - `gps-course` — скорость ≥ 0.7 м/с (`coords.heading` или азимут между фиксами, разнесёнными ≥ 10 м)
    и курс известен. Если `coords.speed` нет, скорость считается по фиксам;
  - иначе `hot-cold`.
- `HeadingTracker` отдаёт подписчикам `{ mode, headingDeg | null, trend }` не чаще 10 раз в секунду.
- Тренд «теплее/холоднее»: изменение расстояния за последние ~20 с. Порог ±10 м, иначе «на месте».

## Состояния сессии (T07)

`idle → locating → (outOfZone | noCandidates | navigating) → (arrived | gaveUp) → idle`

| Событие | Переход | Что меняется |
|---|---|---|
| `START` | `idle → locating` | `radiusKm`, `startedAt`, пустые `offeredIds`, `prevBearing = null` |
| `LOCATED_OUT_OF_ZONE` | `locating → outOfZone` | |
| `NO_CANDIDATES` | `locating → noCandidates` | |
| `TARGET_PICKED` | `locating → navigating` | `target = { poi, bearing }` |
| `REROLL` | `navigating → locating` | `target.poi.id` добавляется в `offeredIds`, `prevBearing = target.bearing` |
| `ARRIVED`, `GIVE_UP` | `navigating → arrived \| gaveUp` | `finishedAt` |
| `RESET` | любое, кроме `idle` → `idle` | всё сбрасывается |

- `transition(state, event, now)` — чистая функция; время передаётся параметром. Недопустимый переход возвращает тот же
  объект состояния, store пишет предупреждение в консоль в dev-режиме.
- Состояние — объединение с дискриминатором `state`. В localStorage (ключ `rw.session.v1`) хранится целиком:
  `{ state, radiusKm, target, offeredIds[], startedAt, finishedAt, prevBearing }` (набор полей зависит от `state`).
- При загрузке `navigating`, `arrived` и `gaveUp` восстанавливаются, если `startedAt` не старше 6 ч. Остальные
  состояния, устаревшие и битые данные → `idle`, ключ удаляется. В `idle` ключ не хранится.

## PWA и офлайн (T13)

- `vite-plugin-pwa`, `registerType: 'autoUpdate'`, регистрация простым скриптом (`injectRegister: 'script'`):
  страница не перезагружается при обновлении SW.
- Precache (Workbox, ревизии по хешу): HTML, JS, CSS, иконки, `poi.json`, `poi-details.json`.
  `skipWaiting`, `clientsClaim`, `cleanupOutdatedCaches`. Навигационные запросы → `index.html` из precache.
- Фото с Commons не кэшируются: офлайн финальный экран без фото.
- Иконки: исходник `public/icon.svg`, PNG 192/512, maskable 512, `apple-touch-icon` 180 генерируются из SVG
  (`rsvg-convert`) и коммитятся.

## Аналитика (T12)

События: `start:<radius>`, `reroll`, `arrive`, `give_up`, `out_of_zone`, `no_candidates`, `mode:<compass|gps|hot-cold>`.
Никаких координат, id мест и расстояний.

- `src/analytics/`: тип `AnalyticsEvent` (union из событий выше), `Analytics.track`, `GoatCounterAnalytics`,
  `NoopAnalytics`, фабрика `createAnalytics`.
- Включается, только если задан код сайта (`VITE_GOATCOUNTER_CODE`, в CI — переменная репозитория
  `GOATCOUNTER_CODE`, формат `[a-z0-9-]+`), нет Do Not Track / Global Privacy Control и не включён симулятор.
  Симулятор исключён, потому что `count.js` всегда отправляет `location.search`, а там `?sim=lat,lon`.
- Скрипт `https://gc.zgo.at/count.v4.js` (версионированный, с SRI `integrity`), `data-goatcounter-settings`
  `{"no_onload": true}`. Просмотр страницы отправляется вручную с `path = location.pathname`.
- События до загрузки скрипта копятся в очереди; ошибка загрузки (блокировщик, офлайн) — очередь сбрасывается
  молча. Событие: `goatcounter.count({ path: event, title: event, event: true })`.
- Когда отправляется: `start:<R>` — первая выбранная цель прогулки (не реролл); `reroll` — по кнопке;
  `arrive`, `give_up`, `out_of_zone`, `no_candidates` — по переходу состояния; `mode:*` — первый определённый
  режим направления за прогулку.
