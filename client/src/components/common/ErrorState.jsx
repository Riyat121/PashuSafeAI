import { AlertCircle, RefreshCw } from 'lucide-react';
import Button from './Button.jsx';

function ErrorState({
  title = 'Could not load this information',
  message = 'Please check your connection and try again.',
  onRetry,
}) {
  return (
    <div className="flex min-h-48 flex-col items-center justify-center px-6 py-8 text-center">
      <AlertCircle size={22} className="mb-3 text-red-600" aria-hidden="true" />
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      <p className="mt-1 max-w-md text-sm leading-6 text-slate-500">{message}</p>
      {onRetry ? (
        <Button variant="secondary" className="mt-4 min-h-9 px-3" onClick={onRetry}>
          <RefreshCw size={14} aria-hidden="true" />
          Try again
        </Button>
      ) : null}
    </div>
  );
}

export default ErrorState;
