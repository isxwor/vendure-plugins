import { ID, RequestContext, VendureEntityEvent } from '@vendure/core';

import { PasskeyCredential } from './entities/passkey-credential.entity';

/**
 * What a {@link PasskeyEvent} was published for: the new name for `'created'` and `'updated'`,
 * the passkey's id for `'deleted'`.
 *
 * @category Events
 */
export type PasskeyEventInput = { name: string } | ID;

/**
 * Published when a User adds (`'created'`), renames (`'updated'`) or deletes (`'deleted'`) one of
 * their passkeys. Use it to tell the User about changes to how they sign in, e.g. with the
 * EmailPlugin. `entity.userId` is the owner.
 *
 * Signing in with a passkey publishes the core `AttemptedLoginEvent` (strategy `'passkey'`) and
 * `LoginEvent`. Passkeys removed because their Administrator was deleted publish no event.
 *
 * @example
 * ```ts
 * eventBus.ofType(PasskeyEvent).subscribe(event => {
 *     if (event.type === 'created') {
 *         // notify event.entity.userId that a passkey was added
 *     }
 * });
 * ```
 *
 * @category Events
 */
export class PasskeyEvent extends VendureEntityEvent<PasskeyCredential, PasskeyEventInput> {
    constructor(
        ctx: RequestContext,
        entity: PasskeyCredential,
        type: 'created' | 'updated' | 'deleted',
        input?: PasskeyEventInput,
    ) {
        super(entity, type, ctx, input);
    }
}
