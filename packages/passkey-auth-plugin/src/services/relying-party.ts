import { Request } from 'express';

export interface RelyingParty {
    /** The host name passkeys are bound to. */
    rpId: string;
    /** The exact origin the browser reports in `clientDataJSON`. */
    origin: string;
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
    let url: URL;
    try {
        url = new URL(originHeader);
    } catch {
        return undefined;
    }
    const origin = url.origin;
    if (allowedOrigins?.length) {
        const allowed = allowedOrigins.map(o => safeOrigin(o)).filter((o): o is string => !!o);
        if (!allowed.includes(origin)) {
            return undefined;
        }
    } else if (url.hostname !== req.hostname) {
        return undefined;
    }
    return { rpId: url.hostname, origin };
}

function safeOrigin(value: string): string | undefined {
    try {
        return new URL(value).origin;
    } catch {
        return undefined;
    }
}
