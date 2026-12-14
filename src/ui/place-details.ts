import type { I18n } from '../i18n';
import {
  articleFor,
  commonsFilePageUrl,
  commonsImageUrl,
  wikipediaUrl,
  type PoiDetails,
  type PoiImage,
} from '../poi';
import { h, link } from './dom';

const PHOTO_WIDTH_PX = 640;

function photo(image: PoiImage, placeName: string, i18n: I18n): HTMLElement {
  const credit = image.credit
    ? i18n.t('details.photoCredit', { credit: image.credit })
    : i18n.t('details.photoSource');
  const img = h('img', {
    class: 'place-photo',
    src: commonsImageUrl(image.file, PHOTO_WIDTH_PX),
    alt: placeName,
    loading: 'lazy',
    decoding: 'async',
    referrerpolicy: 'no-referrer',
  });
  const figure = h(
    'figure',
    { class: 'place-figure' },
    img,
    h('figcaption', {}, link(credit, commonsFilePageUrl(image.file), 'credit-link')),
  );
  img.addEventListener('error', () => {
    figure.remove();
  });
  return figure;
}

export function placeDetailsView(details: PoiDetails, placeName: string, i18n: I18n): Node[] {
  const nodes: Node[] = [];
  if (details.image) {
    nodes.push(photo(details.image, placeName, i18n));
  }
  const found = articleFor(details, i18n.language);
  if (found) {
    nodes.push(
      h('p', { class: 'place-extract', lang: found.language }, found.article.extract),
      link(
        i18n.t('details.readMore'),
        wikipediaUrl(found.language, found.article.title),
        'text-link',
      ),
    );
  }
  return nodes;
}
