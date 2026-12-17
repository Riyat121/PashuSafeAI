import { useRef, useState } from 'react';
import { FileImage, ImagePlus, RefreshCw, Trash2, UploadCloud } from 'lucide-react';
import Button from '../common/Button.jsx';

const MAX_MB = import.meta.env.PROD ? 4 : 10;
const MAX_FILE_BYTES = MAX_MB * 1024 * 1024;

function ImageUploader({ file, previewUrl, onSelect, onRemove, disabled = false }) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);

  const validateAndSelect = (nextFile) => {
    if (!nextFile) return;
    if (!['image/jpeg', 'image/png'].includes(nextFile.type)) {
      onSelect(null, 'Choose a JPEG or PNG image.');
      return;
    }
    if (nextFile.size > MAX_FILE_BYTES) {
      onSelect(null, 'The image must be ' + MAX_MB + ' MB or smaller.');
      return;
    }
    onSelect(nextFile);
  };

  const handleDrop = (event) => {
    event.preventDefault();
    setDragging(false);
    if (!disabled) validateAndSelect(event.dataTransfer.files?.[0]);
  };

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Image evidence</h2>
          <p className="mt-1 text-xs text-slate-500">Upload a clear roadside image for analysis.</p>
        </div>
        <span className="rounded bg-slate-100 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-600">JPG / PNG · {MAX_MB} MB max{import.meta.env.PROD && " · up to 2.1 MP, 2560 px per side"}</span>
      </div>

      {previewUrl ? (
        <div className="mt-4">
          <div className="relative overflow-hidden rounded-md border border-slate-200 bg-slate-50">
            <img
              src={previewUrl}
              alt={`Preview of ${file?.name || 'uploaded image'}`}
              className="mx-auto max-h-[360px] max-w-full object-contain"
            />
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2 text-xs text-slate-600">
              <FileImage size={15} className="shrink-0 text-brand" />
              <span className="max-w-[240px] truncate font-medium">{file?.name}</span>
              <span className="shrink-0 text-slate-400">{(file?.size / (1024 * 1024)).toFixed(2)} MB</span>
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="secondary"
                className="min-h-9 px-3 text-xs"
                disabled={disabled}
                onClick={() => inputRef.current?.click()}
              >
                <RefreshCw size={14} /> Replace
              </Button>
              <Button
                type="button"
                variant="subtle"
                className="min-h-9 px-3 text-xs text-red-600 hover:bg-red-50 hover:text-red-700"
                disabled={disabled}
                onClick={onRemove}
              >
                <Trash2 size={14} /> Remove
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div
          className={`mt-4 flex min-h-56 flex-col items-center justify-center rounded-md border border-dashed px-5 py-8 text-center transition-colors ${
            dragging ? 'border-brand bg-indigo-50' : 'border-slate-300 bg-slate-50/70'
          } ${disabled ? 'opacity-60' : ''}`}
          onDragOver={(event) => {
            event.preventDefault();
            if (!disabled) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
        >
          <div className="flex size-11 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500">
            <UploadCloud size={20} />
          </div>
          <p className="mt-4 text-sm font-semibold text-slate-800">Drop an image here</p>
          <p className="mt-1 text-xs text-slate-500">or browse from your device</p>
          <Button
            type="button"
            variant="secondary"
            className="mt-4 min-h-9 px-3 text-xs"
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
          >
            <ImagePlus size={14} /> Browse files
          </Button>
        </div>
      )}
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,.jpg,.jpeg,.png"
        className="sr-only"
        aria-label="Choose a JPEG or PNG image"
        disabled={disabled}
        onChange={(event) => {
          validateAndSelect(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
      <p className="mt-3 text-[11px] leading-5 text-slate-400">
        Uploaded image data is forwarded for detection and is not saved by this page.
      </p>
    </section>
  );
}

export default ImageUploader;
