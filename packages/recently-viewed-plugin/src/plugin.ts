import { PluginCommonModule, Type, VendurePlugin } from '@vendure/core';

import { adminApiExtensions, shopApiExtensions } from './api/api-extensions';
import { RecentlyViewedAdminResolver } from './api/recently-viewed-admin.resolver';
import { RecentlyViewedShopResolver } from './api/recently-viewed-shop.resolver';
import { RECENTLY_VIEWED_PLUGIN_OPTIONS } from './constants';
import { RecentlyViewed } from './entities/recently-viewed.entity';
import { RecentlyViewedService } from './services/recently-viewed.service';
import { PluginInitOptions } from './types';

@VendurePlugin({
    imports: [PluginCommonModule],
    providers: [
        { provide: RECENTLY_VIEWED_PLUGIN_OPTIONS, useFactory: () => RecentlyViewedPlugin.options },
        RecentlyViewedService,
    ],
    shopApiExtensions: {
        schema: shopApiExtensions,
        resolvers: [RecentlyViewedShopResolver],
    },
    adminApiExtensions: {
        schema: adminApiExtensions,
        resolvers: [RecentlyViewedAdminResolver],
    },
    compatibility: '^3.0.0',
    entities: [RecentlyViewed],
})
export class RecentlyViewedPlugin {
    static options: PluginInitOptions;

    static init(options: PluginInitOptions): Type<RecentlyViewedPlugin> {
        this.options = options;
        return RecentlyViewedPlugin;
    }
}
