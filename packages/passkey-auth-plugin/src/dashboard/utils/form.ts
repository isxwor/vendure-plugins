import type { FormEvent } from 'react';

/**
 * A submit handler for forms inside dialogs. A dialog renders in a portal, but React still bubbles
 * the submit event to the page's own form (the profile form), which would save it too.
 */
export function onDialogSubmit(submit: () => void) {
    return (event: FormEvent) => {
        event.preventDefault();
        event.stopPropagation();
        submit();
    };
}
