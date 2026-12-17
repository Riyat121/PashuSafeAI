import { useState } from 'react';
import { LocateFixed, MapPin } from 'lucide-react';
import Button from '../common/Button.jsx';

const fields = [
  { name: 'latitude', label: 'Latitude', placeholder: 'e.g. 12.9716', required: true, inputMode: 'decimal' },
  { name: 'longitude', label: 'Longitude', placeholder: 'e.g. 77.5946', required: true, inputMode: 'decimal' },
  { name:'roadId', label:'Road segment ID', placeholder:'Optional segment code' },
  { name:'roadDirection', label:'Direction', placeholder:'e.g. northbound' },
  { name: 'roadName', label: 'Road name', placeholder: 'e.g. Outer Ring Road' },
  { name: 'address', label: 'Address / nearby landmark', placeholder: 'Village, junction or landmark' },
];

function LocationForm({ values, onChange, errors = {}, disabled = false }) {
  const [locationState, setLocationState] = useState({ loading: false, error: '' });

  const useCurrentLocation = () => {
    if (!navigator.geolocation) {
      setLocationState({ loading: false, error: 'Location services are not supported by this browser.' });
      return;
    }

    setLocationState({ loading: true, error: '' });
    try {
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
          onChange('latitude', coords.latitude.toFixed(6));
          onChange('longitude', coords.longitude.toFixed(6));
          setLocationState({ loading: false, error: '' });
        },
        (error) => {
          const message =
            error.code === error.PERMISSION_DENIED
              ? 'Location permission was denied. You can enter coordinates manually.'
              : 'Could not read the current location. Please enter coordinates manually.';
          setLocationState({ loading: false, error: message });
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
      );
    } catch {
      setLocationState({
        loading: false,
        error: 'Browser location access could not be started. You can enter coordinates manually.',
      });
    }
  };

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <div>
          <div className="flex items-center gap-2">
            <MapPin size={16} className="text-brand" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-slate-900">Report location</h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">Pinpoint where the animal was seen.</p>
        </div>
        <Button
          type="button"
          variant="secondary"
          className="min-h-9 px-3 text-xs"
          disabled={disabled || locationState.loading}
          onClick={useCurrentLocation}
        >
          <LocateFixed size={14} />
          {locationState.loading ? 'Locating…' : 'Use current location'}
        </Button>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {fields.map((field) => (
          <label key={field.name} className="block">
            <span className="mb-1.5 block text-xs font-medium text-slate-700">
              {field.label}{field.required ? <span className="text-red-600"> *</span> : null}
            </span>
            <input
              type="text"
              inputMode={field.inputMode || 'text'}
              autoComplete="off"
              value={values[field.name]}
              placeholder={field.placeholder}
              disabled={disabled}
              aria-invalid={Boolean(errors[field.name])}
              aria-describedby={errors[field.name] ? `${field.name}-error` : undefined}
              onChange={(event) => onChange(field.name, event.target.value)}
              className={`h-10 w-full rounded-md border bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 disabled:bg-slate-50 ${
                errors[field.name] ? 'border-red-400' : 'border-slate-200'
              }`}
            />
            {errors[field.name] ? (
              <span id={`${field.name}-error`} className="mt-1 block text-xs text-red-600">{errors[field.name]}</span>
            ) : null}
          </label>
        ))}
        <label className="block sm:col-span-2">
          <span className="mb-1.5 block text-xs font-medium text-slate-700">Description</span>
          <textarea
            rows={3}
            value={values.description}
            placeholder="Optional details about the sighting"
            disabled={disabled}
            onChange={(event) => onChange('description', event.target.value)}
            className="w-full resize-y rounded-md border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 disabled:bg-slate-50"
          />
        </label>
      </div>

      <p className="mt-3 rounded-md bg-amber-50 px-3 py-2.5 text-xs leading-5 text-amber-800">
        Device location may differ from where the photo was captured. Review the coordinates and use the image location when known.
      </p>
      {locationState.error ? <p className="mt-2 text-xs text-red-600" role="status">{locationState.error}</p> : null}
    </section>
  );
}

export default LocationForm;
