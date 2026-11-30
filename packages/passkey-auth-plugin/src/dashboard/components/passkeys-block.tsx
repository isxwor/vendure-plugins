import type { Passkey } from '../graphql';
import { Button } from '@vendure/dashboard';
import { PlusIcon } from 'lucide-react';
import { useState } from 'react';

import { usePasskeys } from '../hooks/use-passkeys';
import { passkeysSupported } from '../utils/webauthn';

import { AddPasskeyDialog } from './add-passkey-dialog';
import { PasskeyListItem } from './passkey-list-item';
import { RenamePasskeyDialog } from './rename-passkey-dialog';

/** Profile page block: the signed-in Administrator's passkeys, with add, rename and delete. */
export function PasskeysBlock() {
  const { data: passkeys, isPending, isError } = usePasskeys();
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState<Passkey>();

  return (
    <div className="grid gap-3 text-sm">
      <p className="text-muted-foreground">
        Sign in with your fingerprint, face or device PIN instead of your password. Your password keeps
        working.
      </p>
      {isPending ? null : isError ? (
        <p className="text-destructive">Could not load your passkeys.</p>
      ) : passkeys.length ? (
        <ul className="divide-y rounded-md border">
          {passkeys.map(passkey => (
            <PasskeyListItem key={passkey.id} passkey={passkey} onRename={setRenaming} />
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">No passkeys yet.</p>
      )}
      {passkeysSupported() ? (
        <Button variant="outline" className="justify-self-start" onClick={() => setAdding(true)}>
          <PlusIcon className="mr-2 h-4 w-4" />
          Add a passkey
        </Button>
      ) : (
        <p className="text-muted-foreground">This browser does not support passkeys.</p>
      )}
      <AddPasskeyDialog open={adding} onOpenChange={setAdding} />
      <RenamePasskeyDialog passkey={renaming} onClose={() => setRenaming(undefined)} />
    </div>
  );
}
