import { Lock, X } from 'lucide-react';

interface PrivacyModalProps {
  open: boolean;
  onClose: () => void;
}

export function PrivacyModal({ open, onClose }: PrivacyModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="privacy-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-teal-700" aria-hidden="true" />
            <h2 id="privacy-modal-title" className="text-base font-semibold text-slate-900">
              Privacy, Data Sources &amp; Security
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close privacy information"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 px-6 py-5 text-sm leading-relaxed text-slate-700">
          <div>
            <h3 className="text-xs font-semibold text-slate-900">Local-First Household Storage</h3>
            <p className="mt-1 text-xs text-slate-600">
              Your household profile, indoor checklist progress, and environmental impact log are saved solely in your browser’s local storage. SmogShield AI does not collect account credentials, names, emails, or personal identifiers.
            </p>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-slate-900">Location &amp; Open-Meteo Telemetry</h3>
            <p className="mt-1 text-xs text-slate-600">
              If you grant browser geolocation permission, coordinates are used strictly to fetch live air quality readings from the Open-Meteo Air Quality API and identify the nearest city name. You can decline location access at any time and search any city manually.
            </p>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-slate-900">Server-Side AI Integration</h3>
            <p className="mt-1 text-xs text-slate-600">
              Gemini AI requests are routed securely through the application server so API keys never enter browser code. Recommendations are informational environmental guidance and never constitute medical diagnosis.
            </p>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-slate-900">Live Data vs. Estimates &amp; Demo Mode</h3>
            <p className="mt-1 text-xs text-slate-600">
              Live air quality readings come directly from Open-Meteo and are never fabricated if an API call fails. Demo Mode uses a clearly labelled sample winter inversion scenario, and Impact Tracker carbon figures are explicitly marked as estimates based on DEFRA/EPA averages.
            </p>
          </div>
        </div>

        <div className="flex justify-end border-t border-slate-200 px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="whitespace-nowrap rounded-lg bg-[#0B192C] px-4 py-2 text-xs font-medium text-white hover:bg-[#132945]"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
