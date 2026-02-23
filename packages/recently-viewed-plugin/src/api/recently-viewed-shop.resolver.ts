import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import { DeletionResponse, Permission } from '@vendure/common/lib/generated-types';
import {
    Allow,
    Ctx,
    Customer,
    CustomerService,
    ForbiddenError,
    InternalServerError,
    PaginatedList,
    RequestContext,
} from '@vendure/core';

import {
    MutationCreateRecentlyViewedProductArgs,
    MutationDeleteRecentlyViewedProductArgs,
    QueryRecentlyViewedProductsArgs,
} from '../codegen/generated-shop-types';
import { RecentlyViewed } from '../entities/recently-viewed.entity';
import { RecentlyViewedService } from '../services/recently-viewed.service';

@Resolver()
export class RecentlyViewedShopResolver {
    constructor(
        private customerService: CustomerService,
        private recentlyViewedService: RecentlyViewedService,
    ) {}

    @Query()
    @Allow(Permission.Owner)
    async recentlyViewedProducts(
        @Ctx() ctx: RequestContext,
        @Args() args: QueryRecentlyViewedProductsArgs,
    ): Promise<PaginatedList<RecentlyViewed>> {
        try {
            const customer = await this.getCustomerForOwner(ctx);
            return this.recentlyViewedService.findAllByCustomerId(ctx, customer.id, args.options);
        } catch (err) {
            if (err instanceof ForbiddenError) {
                // If the user is not authenticated, we don't want to throw an error, but simply return an empty list
                return { items: [], totalItems: 0 };
            }
            throw err;
        }
    }

    @Mutation()
    @Allow(Permission.Owner)
    async createRecentlyViewedProduct(
        @Ctx() ctx: RequestContext,
        @Args() args: MutationCreateRecentlyViewedProductArgs,
    ): Promise<RecentlyViewed> {
        const customer = await this.getCustomerForOwner(ctx);
        return this.recentlyViewedService.create(ctx, customer.id, args.productVariantId);
    }

    @Mutation()
    @Allow(Permission.Owner)
    async deleteRecentlyViewedProduct(
        @Ctx() ctx: RequestContext,
        @Args() args: MutationDeleteRecentlyViewedProductArgs,
    ): Promise<DeletionResponse> {
        const customer = await this.getCustomerForOwner(ctx);
        return this.recentlyViewedService.delete(ctx, customer.id, args.id, args.productVariantId);
    }

    @Mutation()
    @Allow(Permission.Owner)
    async deleteAllRecentlyViewedProducts(@Ctx() ctx: RequestContext): Promise<DeletionResponse> {
        const customer = await this.getCustomerForOwner(ctx);
        return this.recentlyViewedService.deleteAllByCustomerId(ctx, customer.id);
    }

    /**
     * Returns the Customer entity associated with the current user.
     */
    private async getCustomerForOwner(ctx: RequestContext): Promise<Customer> {
        const userId = ctx.activeUserId;
        if (!userId) {
            throw new ForbiddenError();
        }
        const customer = await this.customerService.findOneByUserId(ctx, userId);
        if (!customer) {
            throw new InternalServerError('error.no-customer-found-for-current-user');
        }
        return customer;
    }
}
