import type { Messages } from './messages';

export const en: Messages = {
  'app.title': 'RandomWalk',
  'app.tagline': 'A surprise walk around Yerevan',
  'privacy.title': 'Privacy',
  'privacy.body':
    'We only count anonymous events (start, reroll, arrival, give up, arrow mode) with GoatCounter, without cookies. Your location, route and places are never sent anywhere. With Do Not Track or Global Privacy Control enabled, nothing is sent at all.',

  'language.label': 'Language',
  'language.ru': 'RU',
  'language.en': 'EN',

  'start.radiusLabel': 'How far shall we go?',
  'start.radiusOption': '{km} km',
  'start.button': 'Start',
  'start.hint':
    'Pick a distance and the arrow will lead you to an interesting place. You will find out what it is when you get there.',

  'locating.title': 'Finding your location…',
  'locating.slow':
    'This is taking a while. Make sure location services are on and try to get a clear view of the sky.',

  'permission.title': 'No access to your location',
  'permission.body':
    'Without it the arrow cannot guide you. Your location never leaves your phone.',
  'permission.ios':
    'iPhone: Settings → Privacy & Security → Location Services → Safari Websites → While Using the App.',
  'permission.android':
    'Android: tap the icon left of the site address → Permissions → Location → Allow.',
  'permission.unsupported': 'This browser cannot determine your location.',

  'outOfZone.title': 'For now we only work in Yerevan',
  'outOfZone.body': 'Open the app again when you are in the city.',

  'noCandidates.title': 'Nothing found nearby',
  'noCandidates.body': 'Try a different distance.',
  'noCandidates.action': 'Choose another radius',

  'navigation.distanceLabel': '{distance} to go',
  'navigation.arrowLabel': 'Direction to the target',
  'navigation.accuracy': '±{meters} m',
  'navigation.mode.compass': 'Compass',
  'navigation.mode.gps': 'By movement',
  'navigation.mode.hotCold': 'Start walking',
  'navigation.hint.startWalking': 'Start walking to see the direction',
  'navigation.trend.warmer': 'Warmer',
  'navigation.trend.colder': 'Colder',
  'navigation.trend.steady': 'Walk in any direction',
  'navigation.noCompass': 'Compass unavailable — the arrow will work while you walk',
  'navigation.imprecise': 'Improving accuracy…',
  'navigation.reroll': 'Another place',
  'navigation.giveUp': 'Give up',
  'navigation.enableCompass': 'Enable compass',

  'giveUp.title': 'Give up?',
  'giveUp.body': 'We will reveal the place and end the walk.',
  'giveUp.confirm': 'Reveal the place',
  'giveUp.cancel': 'Keep walking',

  'revealed.title': 'It was',
  'revealed.openOsm': 'Open in OpenStreetMap',
  'revealed.openGoogle': 'Open in Google Maps',

  'arrived.title': 'You are there!',
  'details.photoCredit': 'Photo: {credit}',
  'details.photoSource': 'Photo: Wikimedia Commons',
  'details.readMore': 'Read on Wikipedia',
  'arrived.walkTime': 'The walk took {minutes} min',

  'common.retry': 'Try again',
  'common.loading': 'Loading places…',
  'common.backToStart': 'Back to start',
  'common.newWalk': 'Another walk',

  'error.dataLoad': 'Could not load the list of places. Check your connection and try again.',
  'error.generic': 'Something went wrong. Please try again.',

  'kind.park': 'Park',
  'kind.garden': 'Garden',
  'kind.fountain': 'Fountain',
  'kind.gallery': 'Gallery',
  'kind.mural': 'Mural',
  'kind.sculpture': 'Sculpture',
  'kind.museum': 'Museum',
  'kind.church': 'Church',
  'kind.mosque': 'Mosque',
  'kind.synagogue': 'Synagogue',
  'kind.worship': 'Place of worship',
  'kind.theatre': 'Theatre',
  'kind.cinema': 'Cinema',
  'kind.market': 'Market',
  'kind.viewpoint': 'Viewpoint',
  'kind.monument': 'Monument',
  'kind.historic_site': 'Historic site',

  'category.1': 'Park',
  'category.2': 'Artwork',
  'category.3': 'Landmark',

  'unnamed.1': 'Small park',
  'unnamed.2': 'Mural',
  'unnamed.3': 'Landmark',
};
