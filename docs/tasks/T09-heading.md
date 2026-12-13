# T09. Направление: компас, GPS-курс, горячо/холодно

**Зависит от:** T02, T08

## Цель

Надёжно определять, куда повёрнут пользователь, на iOS и Android. Если компаса нет, приложение не ломается,
а деградирует до GPS-курса и режима «горячо/холодно».

## Что сделать

1. `src/sensors/heading.ts`:
   - `requestOrientationPermission()`: на iOS вызывает `DeviceOrientationEvent.requestPermission()`.
     Должна вызываться синхронно из обработчика нажатия «Старт». Возвращает `granted | denied | not-required`;
   - `CompassSource`:
     - на iOS подписка на `deviceorientation` и использование `webkitCompassHeading`;
     - иначе `deviceorientationabsolute` и вычисление heading из alpha/beta/gamma по формуле W3C;
     - коррекция на `screen.orientation.angle`.
2. Чистые функции, покрытые тестами:
   - `compassHeadingFromEuler(alpha, beta, gamma)`;
   - `smoothHeading(prev, next, factor)` — по единичному вектору;
   - `courseFromFixes(prevFix, fix)` — азимут, если фиксы разнесены ≥ 10 м;
   - `selectMode({ lastCompassAt, now, speedMps })` → `compass | gps-course | hot-cold` (правила из `architecture.md`);
   - `distanceTrend(history, windowMs)` → `warmer | colder | same`.
3. `HeadingTracker` объединяет компас и фиксы GPS и отдаёт `{ mode, headingDeg | null, trend }` подписчикам
   не чаще 10 раз в секунду.
4. В симуляторе (T08): heading можно вращать клавишами Q/E (по 15°). Клавиша C и кнопка на debug-панели
   переключают «нет компаса», чтобы проверить деградацию.

## Критерии приемки

- [ ] Unit-тесты `compassHeadingFromEuler` на эталонных значениях: телефон лежит плоско, повёрнут на
      0/90/180/270°. Плюс вертикальное положение.
- [ ] `smoothHeading(350, 10, 0.5)` даёт ~0°, а не 180°. Серия шумных значений вокруг 0° не скачет через 180°.
- [ ] `selectMode`: все три ветки и граничные значения (2 с, 0.7 м/с).
- [ ] `distanceTrend`: убывание > 10 м → warmer, рост > 10 м → colder, иначе same.
- [ ] На реальном iPhone: после «Старт» появляется системный запрос доступа к движению. Стрелка (временная
      debug-стрелка или экран T10) указывает на север ±20° при сравнении с системным «Компасом».
- [ ] На реальном Android Chrome то же самое без запроса разрешения.
- [ ] Отказ в разрешении на iOS → режим `gps-course` / `hot-cold`, ошибок нет.

## Вне скоупа

Магнитное склонение (в Ереване ~6°, принимаем как погрешность), калибровочный UI.
