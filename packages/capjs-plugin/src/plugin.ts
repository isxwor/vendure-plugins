import { PluginCommonModule, Type, VendurePlugin } from '@vendure/core';

import { CapjsController } from './api/capjs.controller';
import { CAPJS_PLUGIN_OPTIONS } from './constants';
import { CapjsChallenge } from './entities/capjs-challenges.entity';
import { CapjsToken } from './entities/capjs-token.entity';
import { CapjsService } from './services/capjs.service';
import { PluginInitOptions } from './types';

@VendurePlugin({
  imports: [PluginCommonModule],
  providers: [
    { provide: CAPJS_PLUGIN_OPTIONS, useFactory: () => CapjsPlugin.options },
    CapjsService,
  ],
  entities: [CapjsToken, CapjsChallenge],
  controllers: [CapjsController],
  exports: [CapjsService],
  compatibility: '^3.0.0',
})
export class CapjsPlugin {
  static options: PluginInitOptions;

  static init(options: PluginInitOptions): Type<CapjsPlugin> {
    this.options = options;
    return CapjsPlugin;
  }
}
