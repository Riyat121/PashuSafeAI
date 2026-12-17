import PendingIncidents from './PendingIncidents.jsx';

export default function ActiveIncidents({ expired, ...props }) {
  return <>
    <p className="border-y border-slate-100 bg-indigo-50 px-4 py-3 text-xs text-indigo-900">
      {expired ? 'Warnings have ended. Reconfirm only after a fresh check, or resolve the report.' :
        'Active warnings expire automatically. Team assignment is simulated and does not extend warning time.'}
    </p>
    <PendingIncidents {...props}/>
  </>;
}
