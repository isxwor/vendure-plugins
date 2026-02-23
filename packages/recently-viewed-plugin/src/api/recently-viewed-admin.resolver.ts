import { Args, Query, Resolver } from '@nestjs/graphql';
import { Ctx, PaginatedList, RequestContext } from '@vendure/core';

import { QueryRecentlyViewedProductsArgs } from '../codegen/generated-admin-types';
import { RecentlyViewed } from '../entities/recently-viewed.entity';
import { RecentlyViewedService } from '../services/recently-viewed.service';

@Resolver()
export class RecentlyViewedAdminResolver {
    constructor(private recentlyViewedService: RecentlyViewedService) {}

    @Query()
    async recentlyViewedProducts(
        @Ctx() ctx: RequestContext,
        @Args() args: QueryRecentlyViewedProductsArgs,
    ): Promise<PaginatedList<RecentlyViewed>> {
        return this.recentlyViewedService.findAllByCustomerId(ctx, args.customerId, args.options);
    }
}
