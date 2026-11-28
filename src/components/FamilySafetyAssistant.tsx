import { useState, useRef, useEffect } from 'react';
import {
  AlertCircle,
  Check,
  Send,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import type {
  AirQualityData,
  AnalyticsTimeRange,
  AssistantMessage,
  FamilyProfile,
  LocationInfo,
} from '../types/smogshield';
import { formatLocationLabel, getAqiSeverityMeta } from '../utils/airQuality';
import { askSafetyAssistant } from '../services/api';

const VULNERABLE_GROUP_OPTIONS = [
  'Infants or children (under 12)',
  'Older adults (65+)',
  'Asthma or respiratory conditions',
  'Heart or cardiovascular sensitivity',
  'Pregnant household member',
];

const OUTDOOR_ACTIVITY_OPTIONS = [
  'School drop-off & children outdoor play',
  'Morning walk or outdoor jogging',
  'Outdoor work or frequent site visits',
  'Daily errands & short local travel',
  'Mostly indoors / remote schedule',
];

const COMMUTE_OPTIONS = [
  'Personal petrol / diesel car',
  'Two-wheeler / motorbike',
  'Public transit (metro / bus / rail)',
  'Walking or cycling',
  'Electric vehicle / carpool',
  'Work from home / hybrid',
];

const PURIFIER_OPTIONS = [
  'None',
  'Single True HEPA unit (main bedroom)',
  'Multiple True HEPA units across home',
  'Central HVAC with MERV-13+ filtration',
];

interface FamilySafetyAssistantProps {
  profile: FamilyProfile;
  location: LocationInfo | null;
  airQuality: AirQualityData | null;
  selectedRange?: AnalyticsTimeRange;
  messages: AssistantMessage[];
  onUpdateProfile: (profile: FamilyProfile) => void;
  onAddMessage: (msg: AssistantMessage) => void;
  onClearChat: () => void;
}

export function FamilySafetyAssistant({
  profile,
  location,
  airQuality,
  selectedRange = '24h',
  messages,
  onUpdateProfile,
  onAddMessage,
  onClearChat,
}: FamilySafetyAssistantProps) {
  const [draftProfile, setDraftProfile] = useState<FamilyProfile>(profile);
  const [profileSavedFlash, setProfileSavedFlash] = useState(false);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setDraftProfile(profile);
  }, [profile]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length, isSending]);

  const toggleVulnerableGroup = (group: string) => {
    setDraftProfile((prev) => {
      const exists = prev.vulnerableGroups.includes(group);
      return {
        ...prev,
        vulnerableGroups: exists
          ? prev.vulnerableGroups.filter((g) => g !== group)
          : [...prev.vulnerableGroups, group],
      };
    });
  };

  const handleSaveProfile = (triggerPlan: boolean) => {
    const configuredProfile: FamilyProfile = {
      ...draftProfile,
      isConfigured: true,
      city: draftProfile.city.trim() || location?.name || '',
    };
    onUpdateProfile(configuredProfile);
    setProfileSavedFlash(true);
    setTimeout(() => setProfileSavedFlash(false), 2400);

    if (triggerPlan) {
      void sendPrompt(
        'Generate a personalized safety and daily air quality protection plan for my household based on our saved profile and current air quality readings.',
        configuredProfile
      );
    }
  };

  const sendPrompt = async (questionText: string, activeProfile: FamilyProfile = profile) => {
    const trimmed = questionText.trim();
    if (!trimmed || isSending) return;

    setRequestError(null);
    const userMsg: AssistantMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      timestamp: new Date().toISOString(),
      text: trimmed,
    };
    onAddMessage(userMsg);
    setInput('');
    setIsSending(true);

    try {
      const history = messages.slice(-8).map((m) => ({
        role: m.role,
        text: m.structured ? m.structured.reply : m.text,
      }));

      const result = await askSafetyAssistant({
        message: trimmed,
        history,
        profile: activeProfile,
        location,
        airQuality,
        selectedRange,
      });

      const assistantMsg: AssistantMessage = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        timestamp: new Date().toISOString(),
        text: result.data.reply,
        structured: result.data,
        source: result.status,
        aiError: result.aiError,
      };
      onAddMessage(assistantMsg);
    } catch (err) {
      setRequestError(
        err instanceof Error
          ? err.message
          : 'Could not complete request. Please try again.'
      );
    } finally {
      setIsSending(false);
    }
  };

  const severity = getAqiSeverityMeta(airQuality?.current.usAqi ?? null);

  const starterQuestions = [
    'Is it safe for children and seniors to go outside today?',
    'How should we adjust our commute and errands during today’s air quality?',
    'What is the safest indoor ventilation and HEPA purifier routine tonight?',
    'What low-cost steps can protect our bedroom air overnight?',
  ];

  return (
    <div className="grid gap-6 lg:grid-cols-12 items-start">
      {/* Left Column: Household Safety Profile Form */}
      <section
        aria-label="Household safety profile"
        className="rounded-xl border border-slate-200 bg-white lg:col-span-5"
      >
        <div className="border-b border-slate-200 px-6 py-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">Household Profile</h2>
            <span className="text-xs text-slate-500">
              {profile.isConfigured ? 'Saved locally in browser' : 'Not yet configured'}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Enter your actual household details to personalize Gemini recommendations. No household data is assumed or pre-filled.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSaveProfile(true);
          }}
          className="space-y-4 p-6"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="profile-city" className="block text-xs font-medium text-slate-700">
                City / Location
              </label>
              <input
                id="profile-city"
                type="text"
                value={draftProfile.city}
                onChange={(e) => setDraftProfile({ ...draftProfile, city: e.target.value })}
                placeholder={location ? location.name : 'Enter your city'}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="profile-size" className="block text-xs font-medium text-slate-700">
                Family Members
              </label>
              <input
                id="profile-size"
                type="number"
                min={1}
                max={20}
                value={draftProfile.householdSize ?? ''}
                onChange={(e) => {
                  const val = e.target.value;
                  setDraftProfile({
                    ...draftProfile,
                    householdSize:
                      val === '' ? null : Math.max(1, Math.min(20, Number(val) || 1)),
                  });
                }}
                placeholder="Optional"
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 placeholder:text-slate-400 tabular-nums focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>

          <fieldset>
            <legend className="text-xs font-medium text-slate-700">
              Vulnerable Household Members
            </legend>
            <div className="mt-2 space-y-2">
              {VULNERABLE_GROUP_OPTIONS.map((group) => {
                const checked = draftProfile.vulnerableGroups.includes(group);
                return (
                  <label
                    key={group}
                    className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleVulnerableGroup(group)}
                      className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                    />
                    <span>{group}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div>
            <label htmlFor="profile-outdoor" className="block text-xs font-medium text-slate-700">
              Daily Outdoor Activity
            </label>
            <select
              id="profile-outdoor"
              value={draftProfile.outdoorActivity}
              onChange={(e) =>
                setDraftProfile({ ...draftProfile, outdoorActivity: e.target.value })
              }
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
            >
              <option value="">Select primary outdoor activity (optional)</option>
              {OUTDOOR_ACTIVITY_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="profile-commute" className="block text-xs font-medium text-slate-700">
              Primary Commuting Method
            </label>
            <select
              id="profile-commute"
              value={draftProfile.commuteMethod}
              onChange={(e) => setDraftProfile({ ...draftProfile, commuteMethod: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
            >
              <option value="">Select primary commute method (optional)</option>
              {COMMUTE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="profile-purifier" className="block text-xs font-medium text-slate-700">
              Indoor Air Purifier Availability
            </label>
            <select
              id="profile-purifier"
              value={draftProfile.airPurifier}
              onChange={(e) => setDraftProfile({ ...draftProfile, airPurifier: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
            >
              <option value="">Select purifier availability (optional)</option>
              {PURIFIER_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="profile-lifestyle"
              className="block text-xs font-medium text-slate-700"
            >
              Lifestyle Preferences &amp; Constraints
            </label>
            <textarea
              id="profile-lifestyle"
              rows={2}
              maxLength={240}
              value={draftProfile.lifestylePreferences}
              onChange={(e) =>
                setDraftProfile({ ...draftProfile, lifestylePreferences: e.target.value })
              }
              placeholder="e.g., Gas stove kitchen, looking for budget-friendly low-smoke habits"
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <button
              type="submit"
              disabled={isSending}
              className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-[#0F766E] px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-[#115E59] disabled:opacity-60"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Save &amp; Generate Safety Plan
            </button>

            <button
              type="button"
              onClick={() => handleSaveProfile(false)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {profileSavedFlash ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                  Saved
                </>
              ) : (
                'Save Profile Only'
              )}
            </button>
          </div>
        </form>
      </section>

      {/* Right Column: Conversational Gemini Assistant */}
      <section
        aria-label="AI Family Safety Assistant conversation"
        className="flex flex-col rounded-xl border border-slate-200 bg-white lg:col-span-7 min-h-[620px]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              AI Family Safety Assistant
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Grounded in{' '}
              {airQuality
                ? `${location ? formatLocationLabel(location) : 'active location'} · US AQI ${
                    airQuality.current.usAqi !== null ? Math.round(airQuality.current.usAqi) : 'N/A'
                  } (${severity.shortLabel})${airQuality.isDemo ? ' · Demo' : ''}`
                : 'currently unavailable live air quality feed'}
            </p>
          </div>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={onClearChat}
              className="whitespace-nowrap shrink-0 text-xs font-medium text-slate-500 hover:text-slate-900"
            >
              Clear conversation
            </button>
          )}
        </div>

        {/* Messages Area */}
        <div className="flex-1 space-y-5 overflow-y-auto p-6 max-h-[560px]">
          {messages.length === 0 ? (
            <div className="space-y-5 py-4">
              <div className="max-w-lg">
                <p className="text-sm font-medium text-slate-900">
                  Ask a practical air-quality question for your household.
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  SmogShield AI combines your actual Open-Meteo readings and any household preferences you save on the left—without fabricating pollutant numbers, household details, or clinical diagnoses.
                </p>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-500">Suggested questions</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {starterQuestions.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => void sendPrompt(q)}
                      className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-3 text-left text-xs font-medium leading-relaxed text-slate-800 transition-colors hover:border-teal-600/50 hover:bg-teal-50/40"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={msg.role === 'user' ? 'flex justify-end' : 'space-y-3'}
              >
                {msg.role === 'user' ? (
                  <div className="max-w-[85%] rounded-xl bg-[#0B192C] px-4 py-3 text-sm leading-relaxed text-white">
                    {msg.text}
                  </div>
                ) : (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1.5 font-medium text-slate-900">
                        <ShieldCheck className="h-4 w-4 text-teal-700" aria-hidden="true" />
                        SmogShield Guidance
                      </span>
                      <span>
                        {msg.source === 'gemini'
                          ? 'Gemini 4 Hydrogen'
                          : 'Fallback Rule-Based Guidance'}
                        {' · '}
                        <span className="font-mono tabular-nums">
                          {new Date(msg.timestamp).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </span>
                    </div>

                    {msg.source === 'fallback' && msg.aiError && (
                      <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                        <strong>Live Gemini AI unavailable:</strong> {msg.aiError}
                      </div>
                    )}

                    <p className="text-sm leading-relaxed text-slate-800">
                      {msg.structured ? msg.structured.reply : msg.text}
                    </p>

                    {msg.structured && msg.structured.recommendations.length > 0 && (
                      <div className="divide-y divide-slate-200 border-t border-slate-200 pt-2">
                        {msg.structured.recommendations.map((rec, i) => (
                          <div key={`${rec.title}-${i}`} className="py-3 first:pt-2 last:pb-1">
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                              <h4 className="text-sm font-semibold text-slate-900">
                                {i + 1}. {rec.title}
                              </h4>
                              <span
                                className={`text-xs font-medium ${
                                  rec.priority.toLowerCase() === 'high'
                                    ? 'text-red-700'
                                    : rec.priority.toLowerCase() === 'medium'
                                      ? 'text-amber-800'
                                      : 'text-emerald-700'
                                }`}
                              >
                                {rec.priority} priority
                              </span>
                            </div>
                            <p className="mt-1 text-sm leading-relaxed text-slate-700">
                              {rec.action}
                            </p>
                            <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                              <strong className="font-medium text-slate-700">Why it matters: </strong>
                              {rec.reasoning}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}

                    {msg.structured?.vulnerableGuidance && (
                      <div className="border-t border-slate-200 pt-3">
                        <div className="flex items-start gap-2 text-xs leading-relaxed text-slate-700">
                          <UserCheck
                            className="mt-0.5 h-4 w-4 shrink-0 text-teal-700"
                            aria-hidden="true"
                          />
                          <div>
                            <strong className="font-semibold text-slate-900">
                              Vulnerable Household Guidance:{' '}
                            </strong>
                            {msg.structured.vulnerableGuidance}
                          </div>
                        </div>
                      </div>
                    )}

                    {msg.structured?.disclaimer && (
                      <p className="border-t border-slate-200/80 pt-2.5 text-[11px] leading-relaxed text-slate-500">
                        {msg.structured.disclaimer}
                      </p>
                    )}
                  </div>
                )}
              </div>
            ))
          )}

          {isSending && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 text-xs text-slate-600">
              Analyzing current pollutant metrics and household profile...
            </div>
          )}

          {requestError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{requestError}</span>
            </div>
          )}

          <div ref={chatEndRef} />
        </div>

        {/* Input Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendPrompt(input);
          }}
          className="border-t border-slate-200 p-4"
        >
          <div className="flex items-center gap-2.5">
            <label htmlFor="assistant-message-input" className="sr-only">
              Ask the AI Family Safety Assistant
            </label>
            <input
              id="assistant-message-input"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={isSending}
              placeholder="Ask about outdoor walks, masks, school commutes, indoor air..."
              className="flex-1 rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={isSending || !input.trim()}
              className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-[#0B192C] px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-[#132945] disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              Send
            </button>
          </div>
          <p className="mt-2 text-[11px] text-slate-400">
            Environmental health guidance only — never a substitute for clinical diagnosis or emergency care.
          </p>
        </form>
      </section>
    </div>
  );
}
