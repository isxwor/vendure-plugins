import type { Passkey } from '../graphql';
import {
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  toast,
} from '@vendure/dashboard';
import { useId, useState } from 'react';

import { MAX_PASSKEY_NAME_LENGTH } from '../constants';
import { useRenamePasskey } from '../hooks/use-rename-passkey';
import { onDialogSubmit } from '../utils/form';

interface RenamePasskeyDialogProps {
  /** The passkey to rename; the dialog is open while it is set. */
  passkey: Passkey | undefined;
  onClose: () => void;
}

export function RenamePasskeyDialog({ passkey, onClose }: RenamePasskeyDialogProps) {
  return (
    <Dialog open={!!passkey} onOpenChange={open => !open && onClose()}>
      <DialogContent>
        {passkey ? <RenamePasskeyForm key={passkey.id} passkey={passkey} onRenamed={onClose} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function RenamePasskeyForm({ passkey, onRenamed }: { passkey: Passkey; onRenamed: () => void }) {
  const nameId = useId();
  const [name, setName] = useState(passkey.name);
  const renamePasskey = useRenamePasskey();

  const submit = () =>
    renamePasskey.mutate(
      { id: passkey.id, name },
      {
        onSuccess: onRenamed,
        onError: error => toast.error('Could not rename the passkey', { description: error.message }),
      },
    );

  return (
    <form className="grid gap-4" onSubmit={onDialogSubmit(submit)}>
      <DialogHeader>
        <DialogTitle>Rename passkey</DialogTitle>
      </DialogHeader>
      <div className="grid gap-2">
        <Label htmlFor={nameId}>Name</Label>
        <Input
          id={nameId}
          value={name}
          maxLength={MAX_PASSKEY_NAME_LENGTH}
          onChange={event => setName(event.target.value)}
        />
      </div>
      <DialogFooter>
        <Button type="submit" disabled={!name.trim() || renamePasskey.isPending}>
          Save
        </Button>
      </DialogFooter>
    </form>
  );
}
