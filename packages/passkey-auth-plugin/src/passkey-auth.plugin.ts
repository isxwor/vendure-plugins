import { OnApplicationBootstrap } from '@nestjs/common';
import { AdministratorEvent, EventBus, Logger, PluginCommonModule, Type, VendurePlugin } from '@vendure/core';

import { adminApiExtensions } from './api/api-extensions';
import { PasskeyAdminResolver } from './api/passkey-admin.resolver';
import {
    DEFAULT_CHALLENGE_TTL_MS,
    DEFAULT_RP_NAME,
    loggerCtx,
    PASSKEY_AUTH_PLUGIN_OPTIONS,
    PASSKEY_STRATEGY_NAME,
} from './constants';
import { PasskeyChallenge } from './entities/passkey-challenge.entity';
import { PasskeyCredential } from './entities/passkey-credential.entity';
import { PasskeyChallengeService } from './services/passkey-challenge.service';
import { PasskeyService } from './services/passkey.service';
import { PasskeyAuthenticationStrategy } from './strategy/passkey-authentication-strategy';
import { PasskeyAuthPluginOptions, ResolvedPasskeyAuthPluginOptions } from './types';

/**
 * Passkey (WebAuthn) sign-in for Administrators. Adds a `passkey` authentication strategy
 * to the Admin API next to password sign-in, an API for Administrators to manage their own
 * passkeys, and a Dashboard extension: a sign-in button on the login page and a passkeys
 * block on the profile page.
 *
 * @category Plugin
 */
@VendurePlugin({
    imports: [PluginCommonModule],
    entities: [PasskeyCredential, PasskeyChallenge],
    providers: [
        { provide: PASSKEY_AUTH_PLUGIN_OPTIONS, useFactory: () => PasskeyAuthPlugin.options },
        PasskeyService,
        PasskeyChallengeService,
    ],
    exports: [PasskeyService],
    adminApiExtensions: {
        schema: adminApiExtensions,
        resolvers: [PasskeyAdminResolver],
    },
    configuration: config => {
        // Vendure may run this more than once in a process: add the strategy only once.
        const strategies = config.authOptions.adminAuthenticationStrategy;
        if (!strategies.some(s => s.name === PASSKEY_STRATEGY_NAME)) {
            strategies.push(new PasskeyAuthenticationStrategy());
        }
        return config;
    },
    dashboard: './dashboard/index.tsx',
    compatibility: '^3.8.0',
})
export class PasskeyAuthPlugin implements OnApplicationBootstrap {
    /** @internal */
    static options: ResolvedPasskeyAuthPluginOptions = PasskeyAuthPlugin.resolveOptions({});

    /** @internal */
    constructor(
        private eventBus: EventBus,
        private passkeyService: PasskeyService,
    ) {}

    /**
     * Configures the plugin. Every option has a default, so `init()` is optional.
     *
     * @example
     * ```ts
     * PasskeyAuthPlugin.init({
     *     rpName: 'My Shop',
     *     origins: ['https://admin.example.com'],
     * }),
     * ```
     */
    static init(options: PasskeyAuthPluginOptions): Type<PasskeyAuthPlugin> {
        this.options = this.resolveOptions(options);
        return PasskeyAuthPlugin;
    }

    private static resolveOptions(options: PasskeyAuthPluginOptions): ResolvedPasskeyAuthPluginOptions {
        return {
            rpName: options.rpName ?? DEFAULT_RP_NAME,
            origins: options.origins,
            requirePasswordToRegister: options.requirePasswordToRegister ?? true,
            challengeTtlMs: options.challengeTtlMs ?? DEFAULT_CHALLENGE_TTL_MS,
        };
    }

    /** @internal */
    onApplicationBootstrap() {
        // Administrators are soft-deleted, so the user row (and its cascade) stays.
        this.eventBus.ofType(AdministratorEvent).subscribe(event => {
            if (event.type !== 'deleted' || event.entity.user?.id == null) {
                return;
            }
            this.passkeyService
                .deleteAllByUserId(event.ctx, event.entity.user.id)
                .catch(e =>
                    Logger.error(`Could not delete passkeys of a deleted administrator`, loggerCtx, e?.stack),
                );
        });
    }
}
