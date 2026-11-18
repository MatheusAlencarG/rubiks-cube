import { cubeTypes, trivialStarts } from '@rubiks/cube-engine';
import type { CubeType } from '@rubiks/cube-engine';
import type { Core } from '@strapi/strapi';
import type { Context } from 'koa';
import { MIN_RANKED_SCRAMBLE_MOVES, TRIVIAL_STARTS } from '../../../lib/contracts';
import { isLocalDevelopmentRequest } from '../../../lib/local-request';

const pageSize = 10;
const excludedStarts: Record<CubeType, string[]> = {
  '3x3': TRIVIAL_STARTS,
  '4x4': trivialStarts(4),
  '5x5': trivialStarts(5),
};

export default ({ strapi }: { strapi: Core.Strapi }) => ({
  async list(ctx: Context) {
    const type = ctx.query.cubeType ?? '3x3';
    const sort = ctx.query.sort ?? 'time';
    const page = Number(ctx.query.page ?? 1);
    if (
      typeof type !== 'string' ||
      !cubeTypes.includes(type as CubeType) ||
      (sort !== 'time' && sort !== 'moves') ||
      Array.isArray(ctx.query.page) ||
      !Number.isSafeInteger(page) ||
      page < 1 ||
      page > 1_000_000
    ) {
      return ctx.badRequest('Filtro, ordenação ou página inválida.');
    }

    const starts = excludedStarts[type as CubeType];
    const attempts = strapi.db.metadata.get('api::solve-attempt.solve-attempt');
    const users = strapi.db.metadata.get('plugin::users-permissions.user');
    const owner = attempts.attributes.user;

    if (owner.type !== 'relation' || owner.relation !== 'manyToOne' || !owner.joinTable) {
      throw new Error('Relação de usuário das tentativas indisponível.');
    }

    const { name, joinColumn, inverseJoinColumn } = owner.joinTable;
    const { columnName } = strapi.db.metadata.naming;
    const duration = `attempt.${columnName('durationMs')}`;
    const moves = `attempt.${columnName('moves')}`;
    const cubeType = `attempt.${columnName('cubeType')}`;
    const db = strapi.db.getConnection();
    const query = db({ attempt: attempts.tableName })
      .join({ owner: name }, `owner.${joinColumn.name}`, `attempt.${joinColumn.referencedColumn}`)
      .join(
        { player: users.tableName },
        `player.${inverseJoinColumn.referencedColumn}`,
        `owner.${inverseJoinColumn.name}`
      )
      .where(cubeType, type)
      .where('player.blocked', false);

    if (!isLocalDevelopmentRequest(ctx)) {
      const devOnly = `attempt.${columnName('devOnly')}`;
      query
        .where(builder => builder.where(devOnly, false).orWhereNull(devOnly))
        .whereRaw('JSON_LENGTH(??) >= ?', ['attempt.scramble', MIN_RANKED_SCRAMBLE_MOVES])
        .whereRaw(
          `JSON_UNQUOTE(JSON_EXTRACT(??, '$.facelets')) NOT IN (${starts.map(() => '?').join(', ')})`,
          [`attempt.${columnName('initialState')}`, ...starts]
        );
    }

    const totalQuery = query.clone().countDistinct({ total: 'player.id' }).first();
    const moveCount = db.raw('JSON_LENGTH(??)', [moves]);
    const attemptOrder =
      sort === 'moves'
        ? db.raw('PARTITION BY ?? ORDER BY JSON_LENGTH(??), ??, ??', [
            'player.id',
            moves,
            duration,
            'attempt.id',
          ])
        : db.raw('PARTITION BY ?? ORDER BY ??, ??', ['player.id', duration, 'attempt.id']);
    const rankedAttempts = query
      .select({ playerId: 'player.id', username: 'player.username', durationMs: duration })
      .select({ moveCount })
      .rowNumber('attemptRank', attemptOrder);

    const playerQuery = db
      .from(rankedAttempts.as('ranked'))
      .where('attemptRank', 1)
      .select('username', 'durationMs', 'moveCount');
    if (sort === 'moves') playerQuery.orderBy('moveCount');
    const offset = (page - 1) * pageSize;
    const [players, count] = await Promise.all([
      playerQuery
        .orderBy('durationMs')
        .orderBy('username')
        .orderBy('playerId')
        .offset(offset)
        .limit(pageSize),
      totalQuery,
    ]);
    const total = Number(count?.total ?? 0);

    ctx.set('Cache-Control', 'no-store');
    ctx.body = {
      data: players.map(({ username, durationMs, moveCount }, index) => ({
        position: offset + index + 1,
        username,
        durationMs: Number(durationMs),
        moveCount: Number(moveCount),
      })),
      meta: { pagination: { page, pageCount: Math.max(1, Math.ceil(total / pageSize)), total } },
    };
  },
});
