import { useCallback, useState } from 'react';
import { ApiError } from '../api/client.ts';

type SubmitState = {
  pending: boolean;
  error: string | null;
  // First message for each field the API rejected, to show it next to its input.
  fieldErrors: Record<string, string>;
};

const idle: SubmitState = { pending: false, error: null, fieldErrors: {} };

const toFieldErrors = (details: unknown): Record<string, string> => {
  if (typeof details !== 'object' || details === null) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(details).flatMap(([field, messages]) =>
      Array.isArray(messages) && typeof messages[0] === 'string' ? [[field, messages[0]]] : [],
    ),
  );
};

export const errorMessage = (err: unknown) =>
  err instanceof ApiError ? err.message : 'Something went wrong. Try again';

// Runs one write to the API and keeps what a form shows about it.
// Resolves to true when it worked, so the caller can close a dialog or move on.
export const useSubmit = () => {
  const [state, setState] = useState(idle);

  const submit = useCallback(async (action: () => Promise<unknown>): Promise<boolean> => {
    setState({ ...idle, pending: true });
    try {
      await action();
      setState(idle);
      return true;
    } catch (err) {
      setState({
        pending: false,
        error: errorMessage(err),
        fieldErrors: err instanceof ApiError ? toFieldErrors(err.details) : {},
      });
      return false;
    }
  }, []);

  return { ...state, submit };
};
