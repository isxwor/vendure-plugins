// Sets each workspace's "version" in bun.lock to the one in its package.json. Runs from the root
// `version` script during `lerna version`, so the release commit changes only those lines instead of
// Lerna regenerating the whole lockfile.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const lockfilePath = path.join(root, 'bun.lock');
let lockfile = fs.readFileSync(lockfilePath, 'utf8');

const entry = /("([^"]+)": \{\s*"name": "[^"]+",\s*"version": )"([^"]+)"/g;
lockfile = lockfile.replace(entry, (match, prefix, workspace, version) => {
    const manifestPath = path.join(root, workspace, 'package.json');
    if (!fs.existsSync(manifestPath)) {
        return match;
    }
    const current = JSON.parse(fs.readFileSync(manifestPath, 'utf8')).version;
    return current && current !== version ? `${prefix}"${current}"` : match;
});

fs.writeFileSync(lockfilePath, lockfile);
