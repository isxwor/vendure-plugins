import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  PasswordInput,
  toast,
} from '@vendure/dashboard';
import { useId, useState } from 'react';

import { MAX_PASSKEY_NAME_LENGTH } from '../constants';
import { useAddPasskey } from '../hooks/use-add-passkey';
import { defaultPasskeyName } from '../utils/default-passkey-name';
import { onDialogSubmit } from '../utils/form';
import { passkeyErrorMessage } from '../utils/webauthn';

interface AddPasskeyDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Asks for a name and the current password, then runs the browser's passkey prompt. */
export function AddPasskeyDialog({ open, onOpenChange }: AddPasskeyDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {/* Content unmounts when the dialog closes, so the form (and the password) starts empty each time. */}
        <AddPasskeyForm onAdded={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function AddPasskeyForm({ onAdded }: { onAdded: () => void }) {
  const nameId = useId();
  const passwordId = useId();
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const addPasskey = useAddPasskey();
  const placeholder = defaultPasskeyName();

  const submit = () =>
    addPasskey.mutate(
      { name: name.trim() || placeholder, currentPassword: password },
      {
        onSuccess: () => {
          toast.success('Passkey added');
          onAdded();
        },
        onError: error => {
          const message = passkeyErrorMessage(error);
          if (message) {
            toast.error('Could not add the passkey', { description: message });
          }
        },
      },
    );

  return (
    <form className="grid gap-4" onSubmit={onDialogSubmit(submit)}>
      <DialogHeader>
        <DialogTitle>Add a passkey</DialogTitle>
        <DialogDescription>
          Enter your password, then follow your browser's prompt to create the passkey.
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-2">
        <Label htmlFor={nameId}>Name</Label>
        <Input
          id={nameId}
          placeholder={placeholder}
          value={name}
          maxLength={MAX_PASSKEY_NAME_LENGTH}
          onChange={event => setName(event.target.value)}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={passwordId}>Current password</Label>
        <PasswordInput
          id={passwordId}
          autoComplete="current-password"
          value={password}
          onChange={event => setPassword(event.target.value)}
        />
      </div>
      <DialogFooter>
        <Button type="submit" disabled={!password || addPasskey.isPending}>
          {addPasskey.isPending ? 'Waiting for your device…' : 'Continue'}
        </Button>
      </DialogFooter>
    </form>
  );
}
