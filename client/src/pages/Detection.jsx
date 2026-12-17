import api from '../services/api.js';
import { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { AlertTriangle, ScanLine } from 'lucide-react';
import toast from 'react-hot-toast';
import Button from '../components/common/Button.jsx';
import DetectionResults from '../components/detection/DetectionResults.jsx';
import ImageUploader from '../components/detection/ImageUploader.jsx';
import LocationForm from '../components/detection/LocationForm.jsx';
import { clearDetection, submitDetection } from '../redux/slices/detectionSlice.js';

const initialLocation = {
  latitude: '',
  longitude: '',
  roadName: '',roadId:'',roadDirection:'',
  address: '',
  description: '',
};

function getDetectionError(error) {
  const status = error?.status;
  const fallbackMessage = error?.message || 'The detection request could not be completed.';

  if (status === 0) {
    return { title: 'Backend connection unavailable', message: fallbackMessage };
  }
  if (status === 413) {
    return { title: 'Image is too large', message: fallbackMessage };
  }
  if (status === 415) {
    return { title: 'Unsupported image format', message: fallbackMessage };
  }
  if (status === 422) {
    return { title: 'Image could not be read', message: fallbackMessage };
  }
  if (status === 502) {
    return { title: 'Invalid AI service response', message: fallbackMessage };
  }
  if (status === 503) {
    return { title: 'AI service unavailable', message: fallbackMessage };
  }
  if (status === 504) {
    return { title: 'Detection timed out', message: fallbackMessage };
  }
  if (status >= 500) {
    return { title: 'Report could not be saved', message: fallbackMessage };
  }
  return { title: 'Detection request failed', message: fallbackMessage };
}

function Detection() {
  const dispatch = useDispatch();
  const { detectionResults, loading, error, createdIncidents } = useSelector((state) => state.detection);
  const [file, setFile] = useState(null);
  const [location, setLocation] = useState(initialLocation);
  const [policy,setPolicy]=useState(null);
  const [consent,setConsent]=useState(false);
  const requestId=useMemo(()=>crypto.randomUUID?.() || crypto.getRandomValues(new Uint32Array(4)).join('-'),[file,location,consent]);
  useEffect(()=>{api.get('/incidents/evidence-policy').then(r=>setPolicy(r.data)).catch(()=>{});},[]);
  const [previewUrl, setPreviewUrl] = useState('');
  const [coordinateErrors, setCoordinateErrors] = useState({});

  useEffect(() => {
    if (!file) {
      setPreviewUrl('');
      return undefined;
    }

    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const displayError = useMemo(() => (error ? getDetectionError(error) : null), [error]);

  const handleFileSelect = (nextFile, validationMessage) => {
    if (!nextFile) {
      if (validationMessage) toast.error(validationMessage);
      return;
    }
    setConsent(false);
    setFile(nextFile);
    dispatch(clearDetection());
  };

  const handleRemoveImage = () => {
    setFile(null);
    dispatch(clearDetection());
  };

  const handleLocationChange = (field, value) => {
    setLocation((current) => ({ ...current, [field]: value }));
    if (field === 'latitude' || field === 'longitude') {
      setCoordinateErrors((current) => ({ ...current, [field]: '' }));
    }
  };

  const validateCoordinates = () => {
    const errors = {};
    const latitudeText = location.latitude.trim();
    const longitudeText = location.longitude.trim();
    const latitude = Number(latitudeText);
    const longitude = Number(longitudeText);

    if (!latitudeText || !Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
      errors.latitude = 'Enter a latitude between -90 and 90.';
    }
    if (!longitudeText || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      errors.longitude = 'Enter a longitude between -180 and 180.';
    }
    setCoordinateErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!file) {
      toast.error('Choose an image before starting detection.');
      return;
    }
    if (!validateCoordinates()) return;

    const formData = new FormData();
    formData.append('file', file, file.name);
    formData.append('latitude', location.latitude.trim());
    formData.append('longitude', location.longitude.trim());
    formData.append('requestId',requestId);
    if (consent) formData.append('consent','yes');
    ['roadId','roadDirection','roadName', 'address', 'description'].forEach((field) => {
      const value = location[field].trim();
      if (value) formData.append(field, value);
    });

    try {
      const result = await dispatch(submitDetection(formData)).unwrap();
      if (result.animalDetected) {
        toast.success(
          result.incidents.length
            ? 'Detection complete. Sighting recorded.'
            : 'Detection complete.',
        );
      } else {
        toast('No supported animal was detected.', { icon: 'i' });
      }
    } catch {
      // The rejected action stores a user-safe message for the results panel.
    }
  };

  const handleDetectAnother = () => {
    setFile(null);
    setLocation(initialLocation);
    setCoordinateErrors({});
    dispatch(clearDetection());
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand">AI-assisted reporting</p>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">Detect animals on the road</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">
          Analyze a still image and submit a location-aware report. AI results are suggestions for human review, not proof of a road obstruction.
        </p>
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.02fr)_minmax(0,0.98fr)]">
        <form className="space-y-4" onSubmit={handleSubmit} noValidate>
          <ImageUploader
            file={file}
            previewUrl={previewUrl}
            onSelect={handleFileSelect}
            onRemove={handleRemoveImage}
            disabled={loading}
          />
          <LocationForm
            values={location}
            onChange={handleLocationChange}
            errors={coordinateErrors}
            disabled={loading}
          />
          <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-700" aria-hidden="true" />
              <p className="text-xs leading-5 text-amber-900">
                Detected animals do not automatically become verified hazards. Nearby reports can join an existing case without extending its warning.
              </p>
            </div>
          </div>
          {policy?.enabled && <label className="block rounded-lg bg-slate-50 p-3 text-sm">
            <input type="checkbox" checked={consent} disabled={loading} onChange={e=>setConsent(e.target.checked)}/> I authorize officers to view a cropped animal image for up to {policy.hours} hours. Only pre-approved demo images qualify.
          </label>}
          <Button type="submit" className="w-full" disabled={loading}>
            <ScanLine size={16} aria-hidden="true" />
            {loading ? 'Analyzing image…' : 'Detect Animals & Report'}
          </Button>
        </form>

        <DetectionResults
          result={detectionResults}
          incidents={createdIncidents}
          previewUrl={previewUrl}
          loading={loading}
          error={displayError}
          onRetry={handleSubmit}
          onDetectAnother={handleDetectAnother}
        />
      </div>
    </div>
  );
}

export default Detection;
