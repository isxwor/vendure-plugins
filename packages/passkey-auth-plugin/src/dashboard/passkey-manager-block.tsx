import { startRegistration } from '@simplewebauthn/browser';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  api,
  Badge,
  Button,
  ConfirmationDialog,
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
  useLocalFormat,
} from '@vendure/dashboard';
import { PencilIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import { useState } from 'react';

import {
  activeAdministratorPasskeysDocument,
  deletePasskeyDocument,
  generatePasskeyRegistrationOptionsDocument,
  Passkey,
  renamePasskeyDocument,
  verifyPasskeyRegistrationDocument,
} from './graphql';
import { passkeyErrorMessage, passkeysSupported } from './webauthn-support';

const QUERY_KEY = ['activeAdministratorPasskeys'];

/** Profile page block: the signed-in Administrator's passkeys, with add, rename and delete. */
export function PasskeyManagerBlock() {
  const queryClient = useQueryClient();
  const { formatDate } = useLocalFormat();
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState<Passkey | undefined>();

  const { data, isLoading } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: () => api.query(activeAdministratorPasskeysDocument, {}),
  });
  const refresh = () => void queryClient.invalidateQueries({ queryKey: QUERY_KEY });

  const remove = useMutation({
    mutationFn: (id: string) => api.mutate(deletePasskeyDocument, { id }),
    onSuccess: () => {
      toast.success('Passkey deleted');
      refresh();
    },
    onError: error => toast.error('Could not delete the passkey', { description: (error).message }),
  });

  const passkeys = data?.activeAdministratorPasskeys ?? [];
  const supported = passkeysSupported();

  return (
    <div className="grid gap-3 text-sm">
      <p className="text-muted-foreground">
        Sign in with your fingerprint, face or device PIN instead of your password. Your password keeps
        working.
      </p>
      {isLoading ? null : passkeys.length === 0 ? (
        <p className="text-muted-foreground">No passkeys yet.</p>
      ) : (
        <ul className="divide-y rounded-md border">
          {passkeys.map(passkey => (
            <li key={passkey.id} className="grid gap-1 px-3 py-2">
              <div className="flex items-start gap-1">
                <span className="min-w-0 flex-1 break-words font-medium">{passkey.name}</span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 shrink-0"
                  aria-label="Rename"
                  onClick={() => setRenaming(passkey)}
                >
                  <PencilIcon className="h-3.5 w-3.5" />
                </Button>
                <ConfirmationDialog
                  title="Delete this passkey?"
                  description={`You will no longer be able to sign in with “${passkey.name}”.`}
                  confirmText="Delete"
                  destructive
                  onConfirm={() => remove.mutate(passkey.id)}
                >
                  <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" aria-label="Delete">
                    <Trash2Icon className="h-3.5 w-3.5" />
                  </Button>
                </ConfirmationDialog>
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                {passkey.deviceType === 'multiDevice' ? <Badge variant="outline">Synced</Badge> : null}
                <span>Added {formatDate(passkey.createdAt)}</span>
                <span>
                  {passkey.lastUsedAt ? `Last used ${formatDate(passkey.lastUsedAt)}` : 'Never used'}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
      {supported ? (
        <Button variant="outline" className="justify-self-start" onClick={() => setAdding(true)}>
          <PlusIcon className="mr-2 h-4 w-4" />
          Add a passkey
        </Button>
      ) : (
        <p className="text-muted-foreground">This browser does not support passkeys.</p>
      )}
      <AddPasskeyDialog open={adding} onOpenChange={setAdding} onAdded={refresh} />
      <RenamePasskeyDialog passkey={renaming} onClose={() => setRenaming(undefined)} onRenamed={refresh} />
    </div>
  );
}

function AddPasskeyDialog({
  open,
  onOpenChange,
  onAdded,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdded: () => void;
}) {
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');

  const add = useMutation({
    mutationFn: async () => {
      const { generatePasskeyRegistrationOptions: options } = await api.mutate(
        generatePasskeyRegistrationOptionsDocument,
        {},
      );
      const response = await startRegistration({ optionsJSON: options as any });
      return api.mutate(verifyPasskeyRegistrationDocument, {
        response,
        name: name.trim() || defaultPasskeyName(),
        currentPassword: password,
      });
    },
    onSuccess: () => {
      toast.success('Passkey added');
      setName('');
      setPassword('');
      onOpenChange(false);
      onAdded();
    },
    onError: error => {
      const message = passkeyErrorMessage(error);
      if (message) {
        toast.error('Could not add the passkey', { description: message });
      }
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form
          className="grid gap-4"
          onSubmit={event => {
            // The dialog renders in a portal, but React still bubbles the submit to the profile form.
            event.preventDefault();
            event.stopPropagation();
            add.mutate();
          }}
        >
          <DialogHeader>
            <DialogTitle>Add a passkey</DialogTitle>
            <DialogDescription>
              Enter your password, then follow your browser's prompt to create the passkey.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="passkey-name">Name</Label>
            <Input
              id="passkey-name"
              placeholder={defaultPasskeyName()}
              value={name}
              maxLength={100}
              onChange={event => setName(event.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="passkey-password">Current password</Label>
            <PasswordInput
              id="passkey-password"
              autoComplete="current-password"
              value={password}
              onChange={event => setPassword(event.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={!password || add.isPending}>
              {add.isPending ? 'Waiting for your device…' : 'Continue'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RenamePasskeyDialog({
  passkey,
  onClose,
  onRenamed,
}: {
  passkey: Passkey | undefined;
  onClose: () => void;
  onRenamed: () => void;
}) {
  const [name, setName] = useState('');

  const rename = useMutation({
    mutationFn: async () => {
      if (!passkey) {
        return;
      }
      await api.mutate(renamePasskeyDocument, { id: passkey.id, name });
    },
    onSuccess: () => {
      onClose();
      onRenamed();
    },
    onError: error => toast.error('Could not rename the passkey', { description: (error).message }),
  });

  return (
    <Dialog
      open={!!passkey}
      onOpenChange={open => {
        if (!open) {
          onClose();
        } else if (passkey) {
          setName(passkey.name);
        }
      }}
    >
      <DialogContent>
        <form
          className="grid gap-4"
          onSubmit={event => {
            event.preventDefault();
            event.stopPropagation();
            rename.mutate();
          }}
        >
          <DialogHeader>
            <DialogTitle>Rename passkey</DialogTitle>
          </DialogHeader>
          <Input
            aria-label="Name"
            defaultValue={passkey?.name}
            maxLength={100}
            onChange={event => setName(event.target.value)}
          />
          <DialogFooter>
            <Button type="submit" disabled={!name.trim() || rename.isPending}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** "Chrome on macOS", from the browser's own description of itself. */
function defaultPasskeyName(): string {
  const ua = navigator.userAgent;
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /Firefox\//.test(ua)
      ? 'Firefox'
      : /Chrome\//.test(ua)
        ? 'Chrome'
        : /Safari\//.test(ua)
          ? 'Safari'
          : 'Browser';
  const os = /iPhone|iPad/.test(ua)
    ? 'iOS'
    : /Android/.test(ua)
      ? 'Android'
      : /Mac OS X/.test(ua)
        ? 'macOS'
        : /Windows/.test(ua)
          ? 'Windows'
          : /Linux/.test(ua)
            ? 'Linux'
            : '';
  return os ? `${browser} on ${os}` : browser;
}
