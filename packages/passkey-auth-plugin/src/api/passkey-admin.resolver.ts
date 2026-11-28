import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import type { RegistrationResponseJSON } from '@simplewebauthn/server';
import { Allow, Ctx, ID, Permission, RequestContext, Transaction } from '@vendure/core';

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
        return this.passkeyService.findOwn(ctx);
    }

    @Mutation()
    @Transaction()
    @Allow(Permission.Authenticated)
    generatePasskeyRegistrationOptions(@Ctx() ctx: RequestContext) {
        return this.passkeyService.generateRegistrationOptions(ctx);
    }

    @Mutation()
    @Transaction()
    @Allow(Permission.Authenticated)
    verifyPasskeyRegistration(
        @Ctx() ctx: RequestContext,
        @Args()
        args: { response: RegistrationResponseJSON; name?: string | null; currentPassword?: string | null },
    ): Promise<PasskeyCredential> {
        return this.passkeyService.verifyRegistration(ctx, args.response, args.name, args.currentPassword);
    }

    @Mutation()
    @Transaction()
    @Allow(Permission.Authenticated)
    renamePasskey(
        @Ctx() ctx: RequestContext,
        @Args() args: { id: ID; name: string },
    ): Promise<PasskeyCredential> {
        return this.passkeyService.rename(ctx, args.id, args.name);
    }

    @Mutation()
    @Transaction()
    @Allow(Permission.Authenticated)
    deletePasskey(@Ctx() ctx: RequestContext, @Args() args: { id: ID }): Promise<boolean> {
        return this.passkeyService.delete(ctx, args.id);
    }

    @Mutation()
    @Transaction()
    @Allow(Permission.Public)
    generatePasskeyAuthenticationOptions(@Ctx() ctx: RequestContext) {
        return this.passkeyService.generateAuthenticationOptions(ctx);
    }
}
