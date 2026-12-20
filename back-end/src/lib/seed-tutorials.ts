import { readFile, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';

/** Import existing repository content explicitly; never overwrite edited entries on startup. */
export async function seedTutorials(strapi: any, repositoryRoot: string) {
  const seedRoot = path.resolve(repositoryRoot, 'back-end/seed-data/tutorials');
  const publicRoot = path.resolve(repositoryRoot, 'front-end/public');
  const parts = JSON.parse(await readFile(path.join(seedRoot, 'parts.json'), 'utf8')).content;
  const steps = JSON.parse(await readFile(path.join(seedRoot, 'steps.json'), 'utf8')).content;
  const playtestRevisions = JSON.parse(
    await readFile(path.join(seedRoot, 'playtest-revisions.json'), 'utf8')
  );
  const sources = [
    { cubeType: '3x3', parts, steps },
    ...(await Promise.all(
      ['4x4', '5x5'].map(async cubeType => ({
        cubeType,
        ...JSON.parse(await readFile(path.join(seedRoot, `${cubeType}.json`), 'utf8')),
      }))
    )),
  ];
  const documents = strapi.documents('api::tutorial.tutorial');
  const files = strapi.db.query('plugin::upload.file');
  const mediaCache = new Map<string, number>();
  const legacyStepImages = new Set<string>(
    Object.values(steps).flatMap((localizedSteps: any[]) =>
      localizedSteps.flatMap(step =>
        step.parts.map(part => path.basename(part.image ?? part.imgURL))
      )
    )
  );
  legacyStepImages.delete('3x3-yellow-face-situation-6-corrected.png');
  legacyStepImages.add('yellow-face-situation-6.png');
  const fingerprint = (value: string) => createHash('sha256').update(value).digest('hex');

  async function importImage(relativeUrl: string) {
    if (mediaCache.has(relativeUrl)) return mediaCache.get(relativeUrl);

    const file = path.resolve(publicRoot, `.${relativeUrl}`);
    if (!file.startsWith(`${publicRoot}${path.sep}`)) throw new Error('Imagem fora de public.');

    const name = `rubiks-seed-${path.basename(file)}`;
    let media = await files.findOne({ where: { name } });
    if (!media) {
      const info = await stat(file);
      [media] = await strapi
        .plugin('upload')
        .service('upload')
        .upload({
          data: { fileInfo: { name, alternativeText: path.basename(file, path.extname(file)) } },
          files: {
            filepath: file,
            originalFilename: path.basename(file),
            mimetype: 'image/png',
            size: info.size,
          },
        });
    }

    mediaCache.set(relativeUrl, media.id);
    return media.id;
  }

  async function tutorialData(
    sourceKey: string,
    kind: string,
    number?: number,
    content = sources[0]
  ) {
    const english = sourceKey === 'en-us';
    const { cubeType, parts, steps } = content;
    if (kind === 'overview') {
      const size = cubeType.replace('x', '×');
      return {
        title:
          (english ? 'Game Commands' : 'Comandos do Jogo') +
          (cubeType === '3x3' ? '' : ` - ${size}`),
        description: english
          ? `Practice with the interactive ${size} cube. Follow the current controls below and customize your keyboard and appearance in settings.`
          : `Pratique com o cubo ${size} interativo. Consulte os comandos atuais abaixo e personalize o teclado e a aparência nas configurações.`,
        cubeType,
        kind,
        displayOrder: 0,
        parts: [],
        videos: [],
      };
    }

    const source =
      kind === 'parts' ? parts[sourceKey] : steps[sourceKey].find(step => step.id === number);
    if (!source) throw new Error(`Conteúdo não encontrado: ${sourceKey}/${number}`);

    const importedParts = [];
    for (const part of source.parts) {
      importedParts.push({
        title: part.title,
        description: part.partDescription ?? part.description,
        image: await importImage(part.imgURL ?? part.image),
        imageAlt: part.title,
      });
    }

    return {
      title: source.title,
      description: source.description,
      cubeType,
      kind,
      displayOrder: kind === 'parts' ? 1 : number + 1,
      stepNumber: kind === 'step' ? number : null,
      parts: importedParts,
      videos: (source.videos ?? [source.videoURLOne, source.videoURLTwo])
        .filter(Boolean)
        .map((url, index) => ({
          title: `${english ? 'Video' : 'Vídeo'} ${index + 1}`,
          embedUrl: url,
        })),
    };
  }

  async function updateLegacyOverview(
    existing: { description: string; documentId: string },
    sourceKey: string,
    locale: string
  ) {
    const legacyDescription =
      sourceKey === 'en-us'
        ? 'Use W, A, S, D, Q and E to move the cube faces. Hold Shift for inverse moves. Use the arrow keys to rotate the cube view.'
        : 'Use W, A, S, D, Q e E para mover as faces do cubo. Segure Shift para os movimentos inversos. Use as setas para girar a visualização do cubo.';

    if (existing.description !== legacyDescription) return false;

    const { documentId } = existing;
    const populate = { parts: true, videos: true };
    const draft = await documents.findOne({ documentId, locale, status: 'draft', populate });
    const published = await documents.findOne({
      documentId,
      locale,
      status: 'published',
      populate,
    });

    const fields = [
      'title',
      'slug',
      'description',
      'kind',
      'cubeType',
      'displayOrder',
      'stepNumber',
    ];
    const hasUntouchedContent =
      draft &&
      published &&
      fields.every(key => draft[key] === published[key]) &&
      !draft.parts.length &&
      !draft.videos.length &&
      !published.parts.length &&
      !published.videos.length;

    if (!hasUntouchedContent) return false;

    const source = await tutorialData(sourceKey, 'overview');
    if (draft.title !== source.title) return false;

    await documents.update({
      documentId,
      locale,
      status: 'published',
      data: { description: source.description },
    });

    return true;
  }

  async function refreshTutorial(
    documentId: string,
    locale: string,
    cubeType: string,
    sourceKey: string,
    source: any,
    stepNumber?: number
  ) {
    const populate = { parts: { populate: { image: true } } };
    const revision = playtestRevisions[cubeType]?.[sourceKey]?.[stepNumber];
    let refreshed = 0;

    for (const status of ['draft', 'published']) {
      const entry = await documents.findOne({ documentId, locale, status, populate });
      if (!entry) continue;

      const changes: { id: number; data: { image?: number; description?: string } }[] = [];
      for (const part of entry.parts ?? []) {
        const target = source?.parts.find(item => item.title === part.title);
        const prior = revision?.parts?.find(item => item.title === part.title);
        const data: { image?: number; description?: string } = {};
        const targetDescription = target?.partDescription ?? target?.description;
        if (
          targetDescription !== undefined &&
          targetDescription !== part.description &&
          prior?.description === fingerprint(part.description)
        ) {
          data.description = targetDescription;
        }

        const name = part.image?.name;
        if (name?.startsWith('rubiks-seed-')) {
          const original = name.slice('rubiks-seed-'.length);
          if (
            target &&
            prior?.image === original &&
            path.basename(target.image ?? target.imgURL) !== original
          ) {
            data.image = await importImage(target.image ?? target.imgURL);
          } else if (cubeType !== '3x3' && legacyStepImages.has(original)) {
            const replacement =
              original === 'yellow-face-situation-6.png'
                ? `${cubeType}-yellow-face-situation-6-corrected.png`
                : `${cubeType}-${original}`;
            data.image = await importImage(`/images/${replacement}`);
          }
        }
        if (Object.keys(data).length) changes.push({ id: part.id, data });
      }

      const reducedDescription =
        cubeType === '3x3'
          ? entry.description
          : entry.description
              .replace(
                'As figuras do 3x3 representam o cubo reduzido',
                `As figuras mostram o cubo ${cubeType} após a redução`
              )
              .replace(
                'The 3x3 illustrations represent the reduced cube',
                `The illustrations show the ${cubeType} cube after reduction`
              );
      const description =
        revision?.description === fingerprint(reducedDescription)
          ? source.description
          : reducedDescription;

      if (!changes.length && description === entry.description) continue;

      // Change both versions in place. Republishing via the Document Service
      // would also publish any unrelated edits currently saved in the draft.
      await strapi.db.transaction(async () => {
        for (const change of changes) {
          await strapi.db.query('tutorial.part').update({
            where: { id: change.id },
            data: change.data,
          });
        }
        if (description !== entry.description) {
          await strapi.db.query('api::tutorial.tutorial').update({
            where: { id: entry.id },
            data: { description },
          });
        }
      });
      refreshed++;
    }

    return refreshed;
  }

  let created = 0;
  let updated = 0;
  let refreshed = 0;

  for (const content of sources) {
    for (const item of [
      { key: 'overview', kind: 'overview' },
      { key: 'cube-parts', kind: 'parts' },
      ...content.steps['pt-br'].map(step => ({
        key: `step-${step.id}`,
        kind: 'step',
        number: step.id,
      })),
    ]) {
      let documentId: string | undefined;

      for (const [sourceKey, locale] of [
        ['pt-br', 'pt-BR'],
        ['en-us', 'en-US'],
      ]) {
        const slug = `${content.cubeType === '3x3' ? '' : content.cubeType + '-'}${item.key}-${sourceKey}`;
        const existing = await documents.findFirst({ locale, filters: { slug } });

        if (existing) {
          documentId ??= existing.documentId;

          if (
            content.cubeType === '3x3' &&
            item.kind === 'overview' &&
            (await updateLegacyOverview(existing, sourceKey, locale))
          ) {
            updated++;
          }

          if (item.kind !== 'overview') {
            const source =
              item.kind === 'parts'
                ? content.parts[sourceKey]
                : content.steps[sourceKey].find(step => step.id === item.number);
            refreshed += await refreshTutorial(
              existing.documentId,
              locale,
              content.cubeType,
              sourceKey,
              source,
              item.number
            );
          }

          continue;
        }

        const data = { ...(await tutorialData(sourceKey, item.kind, item.number, content)), slug };
        const result = documentId
          ? await documents.update({ documentId, locale, status: 'published', data })
          : await documents.create({ locale, status: 'published', data });

        documentId = result.documentId;
        created++;
      }
    }
  }

  return { created, updated, refreshed, images: mediaCache.size };
}
