import { Inject, Injectable } from '@nestjs/common';
import { DeletionResponse, DeletionResult } from '@vendure/common/lib/generated-types';
import { ID, PaginatedList } from '@vendure/common/lib/shared-types';
import {
    ListQueryBuilder,
    ListQueryOptions,
    RelationPaths,
    RequestContext,
    TransactionalConnection,
    UserInputError,
    assertFound,
    patchEntity,
} from '@vendure/core';

import { RECENTLY_VIEWED_PLUGIN_OPTIONS } from '../constants';
import { RecentlyViewed } from '../entities/recently-viewed.entity';
import { PluginInitOptions } from '../types';

@Injectable()
export class RecentlyViewedService {
    constructor(
        private connection: TransactionalConnection,
        private listQueryBuilder: ListQueryBuilder,
        @Inject(RECENTLY_VIEWED_PLUGIN_OPTIONS) private options: PluginInitOptions,
    ) {}

    async findAllByCustomerId(
        ctx: RequestContext,
        customerId: ID,
        options?: ListQueryOptions<RecentlyViewed>,
        relations?: RelationPaths<RecentlyViewed>,
    ): Promise<PaginatedList<RecentlyViewed>> {
        return this.listQueryBuilder
            .build(RecentlyViewed, options, {
                where: { customerId },
                relations: ['productVariant', ...(relations || [])],
                ctx,
                orderBy: { lastViewedAt: 'DESC' },
            })
            .getManyAndCount()
            .then(([items, totalItems]) => {
                return {
                    items,
                    totalItems,
                };
            });
    }

    findOne(
        ctx: RequestContext,
        id: ID,
        relations?: RelationPaths<RecentlyViewed>,
    ): Promise<RecentlyViewed | null> {
        return this.connection.getRepository(ctx, RecentlyViewed).findOne({
            where: { id },
            relations: ['productVariant', ...(relations || [])],
        });
    }

    async create(ctx: RequestContext, customerId: ID, productVariantId: ID): Promise<RecentlyViewed> {
        const existing = await this.connection.getRepository(ctx, RecentlyViewed).findOne({
            where: { customerId, productVariantId },
        });
        if (existing) {
            const patchedEntity = patchEntity(existing, {
                lastViewedAt: new Date(),
            });
            // eslint-disable-next-line @typescript-eslint/no-shadow
            const entity = await this.connection.getRepository(ctx, RecentlyViewed).save(patchedEntity);
            return assertFound(this.findOne(ctx, entity.id));
        }

        const recentlyViewed = new RecentlyViewed({ customerId, productVariantId, lastViewedAt: new Date() });
        const entity = await this.connection.getRepository(ctx, RecentlyViewed).save(recentlyViewed);
        return assertFound(this.findOne(ctx, entity.id));
    }

    async delete(
        ctx: RequestContext,
        customerId: ID,
        id?: ID,
        productVariantId?: ID,
    ): Promise<DeletionResponse> {
        if (!id && !productVariantId) {
            throw new UserInputError('Either id or productVariantId must be provided.');
        }
        let whereClause = {};
        if (id) {
            whereClause = { id };
        }
        if (productVariantId) {
            whereClause = { productVariantId };
        }

        const entity = await this.connection.getRepository(ctx, RecentlyViewed).findOneOrFail({
            where: { customerId, ...whereClause },
        });
        try {
            await this.connection.getRepository(ctx, RecentlyViewed).remove(entity);
            return {
                result: DeletionResult.DELETED,
            };
        } catch (e: any) {
            return {
                result: DeletionResult.NOT_DELETED,
                message: e.toString(),
            };
        }
    }

    async deleteAllByCustomerId(ctx: RequestContext, customerId: ID): Promise<DeletionResponse> {
        const entities = await this.connection.getRepository(ctx, RecentlyViewed).find({
            where: { customerId },
        });
        try {
            await this.connection.getRepository(ctx, RecentlyViewed).remove(entities);
            return {
                result: DeletionResult.DELETED,
            };
        } catch (e: any) {
            return {
                result: DeletionResult.NOT_DELETED,
                message: e.toString(),
            };
        }
    }
}
