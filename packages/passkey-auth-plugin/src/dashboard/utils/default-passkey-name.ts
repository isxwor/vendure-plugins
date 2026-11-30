const BROWSERS: Array<[RegExp, string]> = [
    [/Edg\//, 'Edge'],
    [/Firefox\//, 'Firefox'],
    [/Chrome\//, 'Chrome'],
    [/Safari\//, 'Safari'],
];

const SYSTEMS: Array<[RegExp, string]> = [
    [/iPhone|iPad/, 'iOS'],
    [/Android/, 'Android'],
    [/Mac OS X/, 'macOS'],
    [/Windows/, 'Windows'],
    [/Linux/, 'Linux'],
];

function match(userAgent: string, table: Array<[RegExp, string]>): string | undefined {
    return table.find(([pattern]) => pattern.test(userAgent))?.[1];
}

/** A name for a new passkey from the browser's own description, e.g. "Chrome on macOS". */
export function defaultPasskeyName(userAgent = navigator.userAgent): string {
    const browser = match(userAgent, BROWSERS) ?? 'Browser';
    const system = match(userAgent, SYSTEMS);
    return system ? `${browser} on ${system}` : browser;
}
