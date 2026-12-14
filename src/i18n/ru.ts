export const ru = {
  'app.title': 'RandomWalk',
  'app.tagline': 'Прогулка-сюрприз по Еревану',
  'privacy.title': 'Приватность',
  'privacy.body':
    'Мы считаем только анонимные события (старт, реролл, прибытие, «Сдаться», режим стрелки) через GoatCounter, без cookies. Координаты, маршрут и выбранные места никуда не отправляются. При включённом Do Not Track или Global Privacy Control не отправляется ничего.',

  'language.label': 'Язык',
  'language.ru': 'RU',
  'language.en': 'EN',

  'start.radiusLabel': 'Как далеко идём?',
  'start.radiusOption': '{km} км',
  'start.button': 'Старт',
  'start.hint':
    'Выберите расстояние — стрелка приведёт к интересному месту. Что это за место, узнаете на месте.',

  'locating.title': 'Определяем, где вы…',
  'locating.slow':
    'Позиция долго не определяется. Проверьте, что геолокация включена, и выйдите на открытое место.',

  'permission.title': 'Нет доступа к геолокации',
  'permission.body':
    'Без неё стрелка не сможет вести к месту. Ваша позиция никуда не отправляется и остаётся на телефоне.',
  'permission.ios':
    'iPhone: Настройки → Конфиденциальность и безопасность → Службы геолокации → Safari → «При использовании».',
  'permission.android':
    'Android: нажмите на значок слева от адреса сайта → Разрешения → Местоположение → Разрешить.',
  'permission.unsupported': 'Этот браузер не умеет определять местоположение.',

  'outOfZone.title': 'Пока работаем только в Ереване',
  'outOfZone.body': 'Откройте приложение, когда будете в городе.',

  'noCandidates.title': 'Рядом ничего не нашлось',
  'noCandidates.body': 'Попробуйте выбрать другое расстояние.',
  'noCandidates.action': 'Выбрать другой радиус',

  'navigation.distanceLabel': 'До цели {distance}',
  'navigation.arrowLabel': 'Направление к цели',
  'navigation.accuracy': '±{meters} м',
  'navigation.mode.compass': 'Компас',
  'navigation.mode.gps': 'По движению',
  'navigation.mode.hotCold': 'Начните идти',
  'navigation.hint.startWalking': 'Начните идти, чтобы увидеть направление',
  'navigation.trend.warmer': 'Теплее',
  'navigation.trend.colder': 'Холоднее',
  'navigation.trend.steady': 'Идите в любую сторону',
  'navigation.noCompass': 'Компас недоступен — стрелка будет работать, пока вы идёте',
  'navigation.imprecise': 'Уточняем позицию…',
  'navigation.reroll': 'Другая точка',
  'navigation.giveUp': 'Сдаться',
  'navigation.enableCompass': 'Включить компас',

  'giveUp.title': 'Сдаться?',
  'giveUp.body': 'Покажем, что это за место, и прогулка закончится.',
  'giveUp.confirm': 'Показать место',
  'giveUp.cancel': 'Идти дальше',

  'revealed.title': 'Это было',
  'revealed.openOsm': 'Открыть в OpenStreetMap',
  'revealed.openGoogle': 'Открыть в Google Maps',

  'arrived.title': 'Вы на месте!',
  'arrived.walkTime': 'Прогулка заняла {minutes} мин',

  'details.photoCredit': 'Фото: {credit}',
  'details.photoSource': 'Фото: Wikimedia Commons',
  'details.readMore': 'Читать в Википедии',

  'common.retry': 'Повторить',
  'common.loading': 'Загружаем места…',
  'common.backToStart': 'На главную',
  'common.newWalk': 'Ещё прогулку',

  'error.dataLoad': 'Не удалось загрузить список мест. Проверьте подключение и попробуйте ещё раз.',
  'error.generic': 'Что-то пошло не так. Попробуйте ещё раз.',

  'kind.park': 'Парк',
  'kind.garden': 'Сад',
  'kind.fountain': 'Фонтан',
  'kind.gallery': 'Галерея',
  'kind.mural': 'Мурал',
  'kind.sculpture': 'Скульптура',
  'kind.museum': 'Музей',
  'kind.church': 'Церковь',
  'kind.mosque': 'Мечеть',
  'kind.synagogue': 'Синагога',
  'kind.worship': 'Храм',
  'kind.theatre': 'Театр',
  'kind.cinema': 'Кинотеатр',
  'kind.market': 'Рынок',
  'kind.viewpoint': 'Смотровая площадка',
  'kind.monument': 'Памятник',
  'kind.historic_site': 'Историческое место',

  'category.1': 'Парк',
  'category.2': 'Арт-объект',
  'category.3': 'Достопримечательность',

  'unnamed.1': 'Сквер',
  'unnamed.2': 'Мурал',
  'unnamed.3': 'Достопримечательность',
} as const;
