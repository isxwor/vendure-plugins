import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import type { RegistrationResponseJSON } from '@simplewebauthn/server';
import { Allow, Ctx, ForbiddenError, ID, Permission, RequestContext, Transaction } from '@vendure/core';

import { PasskeyCredential } from '../entities/passkey-credential.entity';
import { PasskeyService } from '../services/passkey.service';

/**
 * Every operation except sign-in options acts on the signed-in User's own passkeys. The User
 * comes from the session, never from an argument.
 */
@Resolver()
export class PasskeyAdminResolver {
    constructor(private passkeyService: PasskeyService) {}

    @Query()
    @Allow(Permission.Authenticated)
    activeAdministratorPasskeys(@Ctx() ctx: RequestContext): Promise<PasskeyCredential[]> {
        return this.passkeyService.findAllByUserId(ctx, activeUserId(ctx));
    }

    @Mutation()
    @Transaction()
    @Allow(Permission.Authenticated)
    generatePasskeyRegistrationOptions(@Ctx() ctx: RequestContext) {
        return this.passkeyService.generateRegistrationOptions(ctx, activeUserId(ctx));
    }

    @Mutation()
    @Transaction()
    @Allow(Permission.Authenticated)
    verifyPasskeyRegistration(
        @Ctx() ctx: RequestContext,
        @Args()
        args: { response: RegistrationResponseJSON; name?: string | null; currentPassword?: string | null },
    ): Promise<PasskeyCredential> {
        return this.passkeyService.register(ctx, activeUserId(ctx), args);
    }

    @Mutation()
    @Transaction()
    @Allow(Permission.Authenticated)
    renamePasskey(
        @Ctx() ctx: RequestContext,
        @Args() args: { id: ID; name: string },
    ): Promise<PasskeyCredential> {
        return this.passkeyService.update(ctx, activeUserId(ctx), args);
    }

    @Mutation()
    @Transaction()
    @Allow(Permission.Authenticated)
    async deletePasskey(@Ctx() ctx: RequestContext, @Args() args: { id: ID }): Promise<boolean> {
        await this.passkeyService.delete(ctx, activeUserId(ctx), args.id);
        return true;
    }

    @Mutation()
    @Transaction()
    @Allow(Permission.Public)
    generatePasskeyAuthenticationOptions(@Ctx() ctx: RequestContext) {
        return this.passkeyService.generateAuthenticationOptions(ctx);
    }
}

function activeUserId(ctx: RequestContext): ID {
    if (ctx.activeUserId == null) {
        throw new ForbiddenError();
    }
    return ctx.activeUserId;
}
