import type { Passkey } from '../graphql';
import { Badge, Button, ConfirmationDialog, toast, useLocalFormat } from '@vendure/dashboard';
import { PencilIcon, Trash2Icon } from 'lucide-react';

import { useDeletePasskey } from '../hooks/use-delete-passkey';

interface PasskeyListItemProps {
  passkey: Passkey;
  onRename: (passkey: Passkey) => void;
}

export function PasskeyListItem({ passkey, onRename }: PasskeyListItemProps) {
  const { formatDate } = useLocalFormat();
  const deletePasskey = useDeletePasskey();

  const handleDelete = () =>
    deletePasskey.mutate(passkey.id, {
      onSuccess: () => toast.success('Passkey deleted'),
      onError: error => toast.error('Could not delete the passkey', { description: error.message }),
    });

  return (
    <li className="grid gap-1 px-3 py-2">
      <div className="flex items-start gap-1">
        <span className="min-w-0 flex-1 break-words font-medium">{passkey.name}</span>
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 shrink-0"
          aria-label={`Rename ${passkey.name}`}
          onClick={() => onRename(passkey)}
        >
          <PencilIcon className="h-3.5 w-3.5" />
        </Button>
        <ConfirmationDialog
          title="Delete this passkey?"
          description={`You will no longer be able to sign in with “${passkey.name}”.`}
          confirmText="Delete"
          destructive
          onConfirm={handleDelete}
        >
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 shrink-0"
            aria-label={`Delete ${passkey.name}`}
            disabled={deletePasskey.isPending}
          >
            <Trash2Icon className="h-3.5 w-3.5" />
          </Button>
        </ConfirmationDialog>
      </div>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
        {passkey.deviceType === 'multiDevice' ? <Badge variant="outline">Synced</Badge> : null}
        <span>Added {formatDate(passkey.createdAt)}</span>
        <span>{passkey.lastUsedAt ? `Last used ${formatDate(passkey.lastUsedAt)}` : 'Never used'}</span>
      </div>
    </li>
  );
}
