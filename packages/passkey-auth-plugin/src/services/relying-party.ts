import { Request } from 'express';

/**
 * The relying party a passkey ceremony runs for.
 *
 * @category Services
 */
export interface RelyingParty {
    /** The host name passkeys are bound to. */
    rpId: string;
    /** The exact origin the browser reports in `clientDataJSON`. */
    origin: string;
}

/** The relying party for an origin: its host name is the relying party ID. */
export function relyingPartyFromOrigin(origin: string): RelyingParty {
    return { rpId: new URL(origin).hostname, origin };
}

/**
 * Works out which relying party a request is for, from its `Origin` header.
 *
 * With `allowedOrigins`, the origin must be one of them. Without, the origin must have the same
 * host name as the request, which holds when the Dashboard is served by this server.
 * Returns `undefined` when the request may not use passkeys.
 */
export function resolveRelyingParty(
    req: Request | undefined,
    allowedOrigins?: string[],
): RelyingParty | undefined {
    const originHeader = req?.get('origin');
    if (!req || !originHeader) {
        return undefined;
    }
    const origin = safeOrigin(originHeader);
    if (!origin) {
        return undefined;
    }
    const rp = relyingPartyFromOrigin(origin);
    if (allowedOrigins?.length) {
        const allowed = allowedOrigins.map(safeOrigin).filter((o): o is string => !!o);
        return allowed.includes(origin) ? rp : undefined;
    }
    return rp.rpId === req.hostname ? rp : undefined;
}

function safeOrigin(value: string): string | undefined {
    try {
        return new URL(value).origin;
    } catch {
        return undefined;
    }
}
