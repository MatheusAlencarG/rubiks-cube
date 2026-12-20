import type { Page } from '@playwright/test';
import parts from '../../../back-end/seed-data/tutorials/parts.json';
import steps from '../../../back-end/seed-data/tutorials/steps.json';
import four from '../../../back-end/seed-data/tutorials/4x4.json';
import five from '../../../back-end/seed-data/tutorials/5x5.json';

interface SourcePart {
  title: string;
  description?: string;
  partDescription?: string;
  image?: string;
  imgURL?: string;
}

interface SourcePage {
  title: string;
  description: string;
  parts: SourcePart[];
  videos?: string[];
  videoURLOne?: string;
  videoURLTwo?: string;
}

export function tutorials(locale: 'pt-br' | 'en-us', size = '3x3') {
  const en = locale === 'en-us';
  const source = size === '4x4' ? four : size === '5x5' ? five : null;
  const sourceParts: SourcePage = source?.parts[locale] ?? parts.content[locale];
  const sourceSteps: (SourcePage & { id: number })[] =
    source?.steps[locale] ?? steps.content[locale];
  const mappedParts = (items: SourcePart[]) =>
    items.map((part, i) => ({
      id: i,
      title: part.title,
      description: part.partDescription ?? part.description,
      imageAlt: part.title,
      image: { url: `http://127.0.0.1:4173${part.imgURL ?? part.image}` },
    }));
  const mappedVideos = (item: SourcePage) =>
    (item.videos ?? [item.videoURLOne, item.videoURLTwo])
      .filter(Boolean)
      .map((embedUrl, i) => ({ id: i, title: `Video ${i + 1}`, embedUrl }));
  return [
    {
      documentId: 'overview',
      title:
        (en ? 'Game Commands' : 'Comandos do Jogo') +
        (source ? ` - ${size.replace('x', '×')}` : ''),
      description: en ? 'Learn the controls' : 'Aprenda os comandos',
      kind: 'overview',
      displayOrder: 0,
      stepNumber: null,
      parts: [],
      videos: [],
    },
    {
      documentId: 'parts',
      title: sourceParts.title,
      description: sourceParts.description,
      kind: 'parts',
      displayOrder: 1,
      stepNumber: null,
      parts: mappedParts(sourceParts.parts),
      videos: mappedVideos(sourceParts),
    },
    ...sourceSteps.map(step => ({
      documentId: `step-${step.id}`,
      title: step.title,
      description: step.description,
      kind: 'step',
      displayOrder: step.id + 1,
      stepNumber: step.id,
      parts: mappedParts(step.parts),
      videos: mappedVideos(step),
    })),
  ];
}
export async function mockStrapi(page: Page) {
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/tutorials') {
      const data = tutorials(
        url.searchParams.get('locale') === 'en-US' ? 'en-us' : 'pt-br',
        url.searchParams.get('filters[cubeType][$eq]') ?? '3x3'
      );
      await route.fulfill({
        json: { data, meta: { pagination: { page: 1, pageCount: 1, total: data.length } } },
      });
    } else await route.fulfill({ status: 403, json: { error: { message: 'Forbidden' } } });
  });
}
