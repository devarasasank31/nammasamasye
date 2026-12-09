'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Language, IncidentCategory, AttachmentMeta, PriorityAnalysisEnvelope, PriorityLevel } from '@/types';
import { getStoredLanguage, setStoredLanguage, getOrCreateSession, LANGUAGE_EVENT } from '@/services/session';
import { getScenarioById, getScenarioName } from '@/data/scenarios';
import { BANGALORE_AREAS } from '@/data/bengaluru';
import { BMTC_STOPS } from '@/data/bmtc-stops';
import { METRO_STATION_NAMES } from '@/data/metro-stations';
import { detectLocationInfo, LocationInfo } from '@/data/wards';
import { computePriority, severityFor } from '@/lib/priority';
import { classifyIncidentSmart, isEmergencyMessage } from '@/ai/classify';
import { matchTrainedScenario } from '@/lib/trained-scenarios';
import { shouldGuard, guardReply, hasAnyCivicSignal } from '@/lib/chat-guard';
import { exactContext } from '@/lib/exact-context';
import { speechLocale, isLanguage } from '@/lib/ai/language';
import { t } from '@/lib/translations';
import { extractIncidentWhen, buildIncidentWhen, formatIncidentWhen, WhenMode } from '@/lib/incident-when';
import { createIncident, findSimilarIssues, supportIncident } from '@/services/incident';
import type { SimilarMatch } from '@/lib/analytics';
import FileUploader from '@/components/FileUploader';
import dynamic from 'next/dynamic';
import type { PickedLocation } from '@/components/LocationPicker';
const LocationPicker = dynamic(() => import('@/components/LocationPicker'), {
  ssr: false,
  loading: () => <div className="h-[420px] rounded-2xl bg-gray-100 animate-pulse" />,
});
import { Send, Mic, MicOff, ArrowLeft, Globe, ChevronRight, MapPin, X, Square, Link2, Plus, ShieldCheck, Paperclip, Check, Home, Calendar, Clock } from 'lucide-react';

type Step = 'greeting' | 'category_select' | 'free_text' | 'scenario_match' | 'workflow' | 'when' | 'review' | 'safety_review' | 'similar' | 'submitted';

interface ChatMessage {
  id: string;
  role: 'bot' | 'user';
  text: string;
  timestamp: Date;
}

// Calendar day for the WHEN step (local time, no UTC shift).
const dayISO = (offsetDays = 0): string => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const categoryButtons = [
  { id: 'traffic_accident', icon: '🚗', label: 'Traffic / Accident', labelKn: 'ಸಂಚಾರ / ಅಪಘಾತ', labelHi: 'ट्रैफिक / दुर्घटना', labelTe: 'ట్రాఫిక్ / ప్రమాదం' },
  { id: 'traffic_pothole', icon: '🕳️', label: 'Pothole / Road Damage', labelKn: 'ಗುಂಡಿ / ರಸ್ತೆ ಹಾನಿ', labelHi: 'गड्ढा / सड़क क्षति', labelTe: 'గుంత / రోడ్ నష్టం' },
  { id: 'civic_garbage', icon: '🗑️', label: 'Garbage', labelKn: 'ಕಸ', labelHi: 'कचरा', labelTe: 'చెత్త' },
  { id: 'traffic_parking', icon: '🅿️', label: 'Illegal Parking', labelKn: 'ಅಕ್ರಮ ಪಾರ್ಕಿಂಗ್', labelHi: 'अवैध पार्किंग', labelTe: 'చట్టవిరుద్ధ పార్కింగ్' },
  { id: 'civic_streetlight', icon: '💡', label: 'Streetlight', labelKn: 'ಬೀದಿ ದೀಪ', labelHi: 'स्ट्रीटलाइट', labelTe: 'స్ట్రీట్ లైట్' },
  { id: 'civic_footpath', icon: '🚶', label: 'Footpath Issue', labelKn: 'ಫುಟ್‌ಪಾತ್ ಸಮಸ್ಯೆ', labelHi: 'फुटपाथ समस्या', labelTe: 'ఫుట్‌పాత్ సమస్య' },
  { id: 'civic_drainage', icon: '🚰', label: 'Drainage / Water Logging', labelKn: 'ಚರಂಡಿ / ನೀರು ನಿಲ್ಲುವಿಕೆ', labelHi: 'नाली / जलभराव', labelTe: 'డ్రైనేజీ / నీటి నిలుపుదల' },
  { id: 'civic_parks', icon: '🌳', label: 'Parks & Gardens', labelKn: 'ಉದ್ಯಾನ ಮತ್ತು ತೋಟಗಳು', labelHi: 'पार्क और बगीचे', labelTe: 'పార్కులు మరియు తోటలు' },
  { id: 'civic_water_supply', icon: '💧', label: 'Water Supply', labelKn: 'ನೀರು ಸರಬರಾಜು', labelHi: 'जल आपूर्ति', labelTe: 'నీటి సరఫరా' },
  { id: 'civic_stray_animals', icon: '🐕', label: 'Stray Animals', labelKn: 'ಬೀದಿ ಪ್ರಾಣಿಗಳು', labelHi: 'आवारा जानवर', labelTe: 'వీధి జంతువులు' },
  { id: 'traffic_interaction', icon: '👮', label: 'Police / Traffic Interaction', labelKn: 'ಪೊಲೀಸ್ / ಸಂಚಾರ ಸಂವಹನ', labelHi: 'पुलिस / ट्रैफिक', labelTe: 'పోలీసు / ట్రాఫిక్' },
  { id: 'bmtc_service', icon: '🚌', label: 'BMTC Bus', labelKn: 'ಬಿಎಂಟಿಸಿ ಬಸ್', labelHi: 'बीएमटीसी बस', labelTe: 'బీఎంటీసీ బస్సు' },
  { id: 'bmtc_staff', icon: '🧑‍✈️', label: 'Bus Staff', labelKn: 'ಬಸ್ ಸಿಬ್ಬಂದಿ', labelHi: 'बस स्टाफ', labelTe: 'బస్ సిబ్బంది' },
  { id: 'bmtc_fare_ticket', icon: '🎟️', label: 'Bus Fare / Ticket', labelKn: 'ಬಸ್ ದರ / ಟಿಕೆಟ್', labelHi: 'बस किराया / टिकट', labelTe: 'బస్ ఛార్జీ / టికెట్' },
  { id: 'metro_service', icon: '🚇', label: 'Namma Metro', labelKn: 'ನಮ್ಮ ಮೆಟ್ರೋ', labelHi: 'नम्मा मेट्रो', labelTe: 'నమ్మ మెట్రో' },
  { id: 'civic_sense', icon: '🚨', label: 'Civic Sense / Violations', labelKn: 'ಸಿವಿಕ್ ಸೆನ್ಸ್ / ಉಲ್ಲಂಘನೆಗಳು', labelHi: 'सिविक सेंस / उल्लंघन', labelTe: 'సివిక్ సెన్స్ / ఉల్లంఘనలు' },
  { id: 'bribes', icon: '💰', label: 'Bribes', labelKn: 'ಲಂಚ', labelHi: 'रिश्वत', labelTe: 'లంచం' },
  { id: 'safety_harassment', icon: '🛡️', label: 'Safety / Harassment', labelKn: 'ಸುರಕ್ಷತೆ / ಕಿರುಕುಳ', labelHi: 'सुरक्षा / उत्पीड़न', labelTe: 'భద్రత / వేధింపు' },
  { id: 'cybercrime', icon: '💻', label: 'Cybercrime', labelKn: 'ಸೈಬರ್ ಅಪರಾಧ', labelHi: 'साइबर अपराध', labelTe: 'సైబర్ నేరం' },
  { id: 'housing_tenant', icon: '🏠', label: 'Tenant / Landlord', labelKn: 'ಬಾಡಿಗೆದಾರ / ಮಾಲೀಕ', labelHi: 'किरायेदार / मकानमालिक', labelTe: 'అద్దెదారు / యజమాని' },
  { id: 'env_noise', icon: '🔊', label: 'Noise Pollution', labelKn: 'ಶಬ್ದ ಮಾಲಿನ್ಯ', labelHi: 'ध्वनि प्रदूषण', labelTe: 'శబ్ద కాలుష్యం' },
  { id: 'util_power', icon: '⚡', label: 'Power Outage', labelKn: 'ವಿದ್ಯುತ್ ವಿಚ್ಛೇದನ', labelHi: 'बिजली कटौती', labelTe: 'కరెంటు పోవడం' },
  { id: 'access_language', icon: '🌐', label: 'Language Barrier', labelKn: 'ಭಾಷಾ ಅಡೆತಡೆ', labelHi: 'भाषा बाधा', labelTe: 'భాషా అడ్డంకి' },
  { id: 'govt_service', icon: '📄', label: 'Government Service', labelKn: 'ಸರ್ಕಾರಿ ಸೇವೆ', labelHi: 'सरकारी सेवा', labelTe: 'ప్రభుత్వ సేవ' },
  { id: 'something_else', icon: '❓', label: 'Something Else' },
];

function categoryLabel(
  cb: { id: string; label: string; labelKn?: string; labelHi?: string; labelTe?: string },
  lang: Language
): string {
  if (cb.id === 'something_else') return t('bot.something_else', lang);
  if (lang === 'kn' && cb.labelKn) return cb.labelKn;
  if (lang === 'hi' && cb.labelHi) return cb.labelHi;
  if (lang === 'te' && cb.labelTe) return cb.labelTe;
  return cb.label;
}

const supportedPlatforms = [
  { name: 'Google Drive', icon: '📁' },
  { name: 'YouTube', icon: '🎥' },
  { name: 'Imgur', icon: '📷' },
  { name: 'Dropbox', icon: '🪣' },
  { name: 'OneDrive', icon: '☁️' },
  { name: 'MediaFire', icon: '🔥' },
];

const VOICE_LABELS: Record<string, string> = {
  kn: 'ಕನ್ನಡ',
  hi: 'हिन्दी',
  te: 'తెలుగు',
  en: 'English',
};

function voiceLabel(locale: string): string {
  return VOICE_LABELS[locale.split('-')[0]] || VOICE_LABELS.en;
}

function isValidEvidenceLink(url: string): boolean {
  try {
    const parsed = new URL(url);
    const hostname = parsed.hostname.toLowerCase().replace('www.', '');
    const allowed = [
      'drive.google.com', 'docs.google.com', 'photos.google.com',
      'onedrive.live.com', 'onedrive.com', 'dropbox.com',
      'imgur.com', 'i.imgur.com', 'youtube.com', 'youtu.be',
      'live.com', 'sharepoint.com', 'mediafire.com',
      'wetransfer.com', 'file.io', 'streamable.com',
      'v.redd.it', 'i.redd.it',
    ];
    return allowed.some(d => hostname === d || hostname.endsWith('.' + d));
  } catch {
    return false;
  }
}

interface SpeechRecognitionAlternativeLike { transcript: string }
interface SpeechRecognitionResultLike { isFinal: boolean; 0: SpeechRecognitionAlternativeLike }
interface SpeechRecognitionEventLike { results: ArrayLike<SpeechRecognitionResultLike> }
interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

export default function ReportPage() {
  const router = useRouter();
  const chatRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  // True while the current input came from the microphone, so we know to
  // translate it before it goes anywhere near the workflow.
  const voiceTextRef = useRef(false);

  const [lang, setLang] = useState<Language>(() => {
    if (typeof window === 'undefined') return 'en';
    return getStoredLanguage();
  });
  const [step, setStep] = useState<Step>('greeting');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [sessionId, setSessionId] = useState('');
  const [selectedScenario, setSelectedScenario] = useState<IncidentCategory | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [currentQuestionIdx, setCurrentQuestionIdx] = useState(0);
  const [evidenceLinks, setEvidenceLinks] = useState<string[]>([]);
  const [evidenceInput, setEvidenceInput] = useState('');
  const [showEvidenceForm, setShowEvidenceForm] = useState(false);
  const [location, setLocation] = useState('');
  const [scenarioMatches, setScenarioMatches] = useState<{ scenarioId: string; scenarioName: string; confidence: number; reason: string }[]>([]);
  const [isCustomIssue, setIsCustomIssue] = useState(false);
  const [incidentId, setIncidentId] = useState('');
  const [originalText, setOriginalText] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  // Where the microphone is currently listening. It follows the citizen once
  // their speech has been identified, and otherwise tracks the app language.
  const [voiceOverride, setVoiceOverride] = useState<string | null>(null);
  const listeningLocale = voiceOverride ?? speechLocale(lang);
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [customInputValue, setCustomInputValue] = useState('');
  const [showLangSwitch, setShowLangSwitch] = useState(false);
  const [attachments, setAttachments] = useState<AttachmentMeta[]>([]);
  const [safetyChecked, setSafetyChecked] = useState<boolean[]>([false, false, false]);
  const [showEvidenceUploader, setShowEvidenceUploader] = useState(false);
  const [showLocationPicker, setShowLocationPicker] = useState(false);
  const [pickedLocation, setPickedLocation] = useState<PickedLocation | null>(null);
  // Ward + nearest police station, derived offline from the pinned point.
  const [locationInfo, setLocationInfo] = useState<LocationInfo | null>(null);
  // WHEN the incident happened (spec §12) — separate from submission time.
  const [whenMode, setWhenMode] = useState<WhenMode | null>(null);
  const [whenDate, setWhenDate] = useState('');
  const [whenTime, setWhenTime] = useState('');
  const [whenPrefilled, setWhenPrefilled] = useState(false);
  // WHEN opens right after WHERE; the rest of the workflow resumes from here.
  const [whenCaptured, setWhenCaptured] = useState(false);
  const [whenResumeIdx, setWhenResumeIdx] = useState<number | null>(null);
  // What the citizen sees after submitting: place + assigned priority.
  const [submitSummary, setSubmitSummary] = useState<{
    ward: string;
    police: string;
    priority: string;
    sla: number;
    reason: string;
  } | null>(null);
  // What other citizens typed under "Something else", with how many used it.
  const [customSuggestions, setCustomSuggestions] = useState<{ text: string; count: number }[]>([]);
  // Existing report this submission would duplicate — support it instead.
  const [similarMatch, setSimilarMatch] = useState<SimilarMatch | null>(null);
  const [similarSupported, setSimilarSupported] = useState(false);
  const [similarCount, setSimilarCount] = useState(1);
  // Four-line public summary of the report. Generated on the review step so
  // the feed can show context instead of the citizen's raw complaint.
  const [aiContext, setAiContext] = useState<string | null>(null);
  const aiContextTriedRef = useRef(false);
  const aiContextPromiseRef = useRef<Promise<string | null> | null>(null);
  // Review-step priority — the SAME /api/priority pipeline the submission
  // runs, so the citizen sees the real level and its real reason. Tagged with
  // the inputs it was computed for; a stale result never renders.
  const [priorityPreview, setPriorityPreview] = useState<{
    level: PriorityLevel;
    slaDays: number;
    reason: string;
    scenarioId: string;
    text: string;
  } | null>(null);

  useEffect(() => {
    if (chatRef.current) {
      chatRef.current.scrollTop = chatRef.current.scrollHeight;
    }
  }, [messages, showEvidenceForm]);

  // Build the public context as soon as the citizen reaches the review step,
  // so submitting never waits on the AI. Input is redacted server-side.
  useEffect(() => {
    if (step !== 'review' || !selectedScenario || aiContextTriedRef.current) return;
    aiContextTriedRef.current = true;
    const generate = (async (): Promise<string | null> => {
      try {
        const res = await fetch('/api/ai/context', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            language: lang,
            category: selectedScenario.parent,
            subcategory: selectedScenario.id,
            area: locationInfo?.wardLabel || location,
            original_text: originalText || answers.what_happened || '',
            answers,
          }),
        });
        const data: unknown = await res.json();
        const context = (data as { context?: unknown })?.context;
        const text = typeof context === 'string' && context.trim() ? context.trim() : null;
        setAiContext(text);
        return text;
      } catch {
        setAiContext(null);
        return null;
      }
    })();
    aiContextPromiseRef.current = generate;
  }, [step, selectedScenario, lang, locationInfo, location, originalText, answers]);

  // Priority preview — runs the real engine (/api/priority: retrieval + AI
  // validation) with EXACTLY the inputs submission will use, so preview and
  // final priority can never disagree. No description → nothing to judge →
  // no priority shown (never invent one for an empty report).
  useEffect(() => {
    if (step !== 'review' || !selectedScenario) return;
    const text = originalText || answers.what_happened || Object.values(answers).join(' ');
    // No description → the render hides the box entirely (never invent a
    // priority for an empty report), so there is nothing to fetch here.
    if (text.trim().length < 4) return;
    const scenario = selectedScenario;
    let alive = true;
    (async () => {
      try {
        const res = await fetch('/api/priority', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text,
            category: scenario.parent,
            subcategory: scenario.id,
            answers,
            language: lang,
          }),
          signal: AbortSignal.timeout(25000),
        });
        if (res.ok) {
          const p = (await res.json()) as { ok?: boolean; analysis?: PriorityAnalysisEnvelope['analysis'] };
          if (alive && p?.ok && p.analysis) {
            const pv = computePriority({
              category: scenario.parent,
              subcategory: scenario.id,
              text,
              answers,
              analysis: p.analysis,
            });
            setPriorityPreview({ level: pv.level, slaDays: pv.slaDays, reason: pv.reason, scenarioId: scenario.id, text });
            return;
          }
        }
      } catch {
        // Offline / timeout — local engine fallback below.
      }
      if (!alive) return;
      const pv = computePriority({
        category: scenario.parent,
        subcategory: scenario.id,
        text,
        answers,
      });
      setPriorityPreview({ level: pv.level, slaDays: pv.slaDays, reason: pv.reason, scenarioId: scenario.id, text });
    })();
    return () => {
      alive = false;
    };
  }, [step, selectedScenario, originalText, answers, lang]);

  const addBotMessage = useCallback((text: string) => {
    setMessages(prev => [...prev, {
      id: crypto.randomUUID(),
      role: 'bot',
      text,
      timestamp: new Date(),
    }]);
  }, []);

  const addUserMessage = useCallback((text: string) => {
    setMessages(prev => [...prev, {
      id: crypto.randomUUID(),
      role: 'user',
      text,
      timestamp: new Date(),
    }]);
  }, []);

  const initSession = useCallback(async () => {
    const session = await getOrCreateSession();
    setSessionId(session.id);
    addBotMessage(t('bot.greeting', getStoredLanguage()));
    setTimeout(() => setStep('category_select'), 500);
  }, [addBotMessage]);

  const didInitRef = useRef(false);

  useEffect(() => {
    // Guard against React StrictMode's double mount in dev: session + greeting
    // must be created exactly once, otherwise the bot greets twice.
    if (!didInitRef.current) {
      didInitRef.current = true;
      const init = async () => {
        await Promise.resolve();
        setLang(getStoredLanguage());
        await initSession();
      };
      void init();
    }
    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.onend = null;
        recognitionRef.current.onerror = null;
        try { recognitionRef.current.stop(); } catch {}
      }
    };
  }, [initSession]);

  // The language can change while this page is open — from the AI bot adopting
  // the citizen's language, or another tab. Follow it immediately.
  useEffect(() => {
    const sync = () => {
      const next = getStoredLanguage();
      setLang(next);
      setVoiceOverride(speechLocale(next));
    };
    window.addEventListener(LANGUAGE_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(LANGUAGE_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  // Timers that open the map / evidence panel for a question. Cleared whenever
  // the flow moves on, so a slow click on Skip cannot reopen a stale panel.
  const locationOpenTimer = useRef<number | null>(null);
  const evidenceOpenTimer = useRef<number | null>(null);
  const clearQuestionTimers = () => {
    if (locationOpenTimer.current !== null) {
      window.clearTimeout(locationOpenTimer.current);
      locationOpenTimer.current = null;
    }
    if (evidenceOpenTimer.current !== null) {
      window.clearTimeout(evidenceOpenTimer.current);
      evidenceOpenTimer.current = null;
    }
  };

  // Asks workflow question `idx`: the bot line, then auto-opens the map or
  // the evidence panel for that question type (after `delay` ms of typing).
  const askWorkflowQuestion = (scenario: IncidentCategory, idx: number, delay = 300) => {
    const q = scenario.workflow[idx];
    if (!q) return;
    setCurrentQuestionIdx(idx);
    const ask = () => {
      addBotMessage(q.text[lang] || q.text.en);
      if (q.type === 'evidence') {
        evidenceOpenTimer.current = window.setTimeout(() => {
          evidenceOpenTimer.current = null;
          setShowEvidenceForm(true);
        }, 300);
      }
      if (q.type === 'location') {
        addBotMessage(t('bot.map_hint', lang));
        locationOpenTimer.current = window.setTimeout(() => {
          locationOpenTimer.current = null;
          setShowLocationPicker(true);
        }, 300);
      }
    };
    if (delay > 0) setTimeout(ask, delay);
    else ask();
  };

  // WHEN — the date/time chooser. Opens right after WHERE so every report
  // runs what happened -> where -> when -> details -> final check, and the
  // remaining workflow questions resume from `resumeIdx` on Continue.
  const openWhenStep = (resumeIdx: number) => {
    setWhenResumeIdx(resumeIdx);
    addBotMessage(t('bot.when_ask', lang));
    setStep('when');
    // Prefill from the citizen's own words (incl. emergencies → ONGOING),
    // so the common case is one tap — never blocking emergency guidance.
    const described = originalText || Object.values(answers).join(' ');
    const detected = isEmergencyMessage(described)
      ? 'right_now'
      : extractIncidentWhen(described);
    if (detected) {
      setWhenMode(detected);
      setWhenPrefilled(true);
      if (detected === 'today') setWhenDate(dayISO(0));
      else if (detected === 'yesterday') setWhenDate(dayISO(-1));
    }
  };

  const moveToNextQuestion = () => {
    if (!selectedScenario) return;
    clearQuestionTimers();
    setShowEvidenceForm(false);
    setShowLocationPicker(false);
    const scenario = selectedScenario;
    const nextIdx = currentQuestionIdx + 1;
    const answeredQ = scenario.workflow[currentQuestionIdx];
    // After WHERE (answered, skipped or picked) comes WHEN — before details.
    if (answeredQ?.type === 'location' && !whenCaptured) {
      setTimeout(() => openWhenStep(nextIdx), 300);
      return;
    }
    if (nextIdx < scenario.workflow.length) {
      askWorkflowQuestion(scenario, nextIdx);
    } else if (whenCaptured) {
      setTimeout(() => {
        addBotMessage(t('bot.review_before_submit', lang));
        setStep('review');
      }, 300);
    } else {
      // Safety net: a flow without an answered location still gets its WHEN.
      setTimeout(() => openWhenStep(nextIdx), 300);
    }
  };

  // Called when the user confirms a spot on the map (or skips it)
  const handleLocationPicked = (loc: PickedLocation | null) => {
    setShowLocationPicker(false);
    if (loc) {
      setPickedLocation(loc);
      setLocation(loc.address);
      const info = detectLocationInfo(loc.lat, loc.lng);
      setLocationInfo(info);
      if (info) {
        // Auto-detection of the ward and the nearest police station —
        // shown to the citizen now and stored for the admin dashboard.
        addBotMessage(
          t('report.ward_found', lang)
            .replace('{ward}', info.wardLabel)
            .replace('{police}', info.policeStation || t('report.unknown_area', lang))
        );
      } else {
        addBotMessage(t('report.ward_missing', lang));
      }
      if (selectedScenario) {
        const q = selectedScenario.workflow[currentQuestionIdx];
        setAnswers(prev => ({ ...prev, [q.id]: loc.address }));
        addUserMessage(loc.address);
      } else if (currentQuestionIdx === 0) {
        addUserMessage(loc.address);
      }
    } else {
      setLocationInfo(null);
      if (selectedScenario?.workflow[currentQuestionIdx]) addUserMessage(t('report.skip_short', lang).replace(' →', ''));
    }
    setTimeout(() => moveToNextQuestion(), 250);
  };

  const isYesAnswer = (answer: string) => {
    const lower = answer.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
    return [
      'yes', 'yeah', 'yep', 'yup', 'sure', 'ok', 'okay',
      'haan', 'ha', 'han', 'haan ji', 'ha ji', 'ji haan', 'haanji',
      'houdu', 'avunu', 'geniga',
        'ಹೌದು', 'हाँ', 'हां', 'हूँ', 'हूं', 'जी हाँ', 'అవును', 'ఔను',
    ].includes(lower);
  };

  // Starts a scenario's workflow. `knownText` is the description already
  // typed in the free-text step (passed explicitly because React state from
  // the same handler is still stale when the match path calls this).
  const startScenario = (scenario: IncidentCategory, label?: string, knownText?: string) => {
    clearQuestionTimers();
    setSelectedScenario(scenario);
    if (label) addUserMessage(label);
    setWhenCaptured(false);
    setWhenResumeIdx(null);
    let startIdx = 0;
    const described = knownText ?? originalText;
    if (described && scenario.workflow[0]?.id === 'what_happened') {
      // Their own words already are the answer — don't ask it twice.
      setAnswers(prev => ({ ...prev, what_happened: described }));
      startIdx = 1;
    }
    if (scenario.workflow[startIdx]) {
      setStep('workflow');
      askWorkflowQuestion(scenario, startIdx, 0);
    }
  };

  const loadCustomSuggestions = async (): Promise<{ text: string; count: number }[]> => {
    try {
      const res = await fetch('/api/custom-problems?limit=8');
      if (!res.ok) return customSuggestions;
      const d = (await res.json()) as { suggestions?: { text: string; count: number }[] };
      const list = Array.isArray(d.suggestions) ? d.suggestions : [];
      setCustomSuggestions(list);
      return list;
    } catch {
      return customSuggestions;
    }
  };

  const handleCategorySelect = (scenarioId: string) => {
    if (scenarioId === 'something_else') {
      addUserMessage(t('bot.something_else', lang));
      addBotMessage(t('bot.describe_detail', lang));
      setIsCustomIssue(true);
      setStep('free_text');
      // Show what others typed here so it is a tap instead of a retyping job.
      void loadCustomSuggestions();
      return;
    }
    const scenario = getScenarioById(scenarioId);
    if (scenario) {
      setIsCustomIssue(false);
      startScenario(scenario, getScenarioName(scenario, lang));
    } else {
      setIsCustomIssue(true);
      addBotMessage(t('bot.describe_detail', lang));
      setStep('free_text');
      void loadCustomSuggestions();
    }
  };

  // Voice arrives in whichever language the citizen actually spoke. Detect it,
  // switch the microphone over, and hand the workflow the app language.
  const maybeTranslateVoice = async (heard: string, announce = true): Promise<string> => {
    try {
      const res = await fetch('/api/ai/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: heard, target: lang }),
      });
      if (!res.ok) return heard;
      const data = (await res.json()) as { detected?: unknown; translated?: unknown; changed?: boolean };
      // Always follow the citizen's actual language for the microphone.
      if (isLanguage(data.detected)) setVoiceOverride(speechLocale(data.detected));
      if (announce && data.changed && typeof data.translated === 'string' && data.translated.trim()) {
        const translated = data.translated.trim();
        addBotMessage(`${t('bot.voice_translated', lang)}\n\n${translated}`);
        return translated;
      }
      return heard;
    } catch {
      return heard;
    }
  };

  const handleFreeTextSubmit = async () => {
    if (!inputValue.trim()) return;
    const heard = inputValue.trim();
    setInputValue('');
    setOriginalText(heard);
    addUserMessage(heard);

    try {
      // Abuse or off-topic rants never reach the classifier (and are never
      // saved as suggestions) — politely redirect and keep the step open.
      if (shouldGuard(heard)) {
        addBotMessage(guardReply(lang));
        return;
      }
    } catch (err) {
      console.error('Free text submit error:', err);
      setInputValue(heard);
      return;
    }

    // Keep it in the database so the next person sees it as a suggestion —
    // but only real problems: a greeting or a knowledge question must never
    // appear as someone else's "suggestion".
    let reportCount = 1;
    let freshSuggestions = customSuggestions;
    if (isCustomIssue || hasAnyCivicSignal(heard)) {
      try {
        const res = await fetch('/api/custom-problems', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: heard, language: lang }),
        });
        const saved = (await res.json()) as { count?: number };
        if (typeof saved.count === 'number' && saved.count > 0) reportCount = saved.count;
      } catch {}
      freshSuggestions = await loadCustomSuggestions();
    }

    let text = heard;
    if (voiceTextRef.current) {
      voiceTextRef.current = false;
      text = await maybeTranslateVoice(heard);
    }

    // The conversation stays in the language the citizen chose in the app —
    // typing in another script or transliteration never switches it. Only the
    // explicit language selector changes the language.
    const replyLang = lang;

    if (isEmergencyMessage(text)) addBotMessage(t('safety.emergency', replyLang));

    // "Something Else" means the citizen already looked at every category and
    // none fit — take their words as the incident instead of asking them to
    // pick the most relevant scenario again.
    if (isCustomIssue) {
      const custom = getScenarioById('custom_issue');
      if (custom) {
        const countLine = reportCount > 1
          ? t('bot.custom_saved_count', replyLang).replace('{count}', String(reportCount))
          : t('bot.custom_saved_first', replyLang);
        let reply = `${t('bot.custom_saved', replyLang)} ${countLine}`;
        const others = freshSuggestions
          .filter(s => s.text.trim().toLowerCase() !== heard.trim().toLowerCase())
          .slice(0, 3);
        if (others.length > 0) {
          reply += `\n\n${t('bot.also_reported_before', replyLang)}\n${others.map(s => `${s.text} ×${s.count}`).join('\n')}`;
        }
        addBotMessage(reply);
        startScenario(custom, undefined, heard);
        return;
      }
    }

    // A message with no civic content is conversation, not a complaint —
    // answer it honestly instead of forcing a category picker ("president
    // of india" must come back with the answer, not with a scenario list).
    if (!hasAnyCivicSignal(text)) {
      try {
        const history = messages.slice(-8).map(m => ({ role: m.role, text: m.text }));
        const res = await fetch('/api/chatbot', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userInput: text, lang: replyLang, history }),
          // The server may wait out one rate-limit window (≤8s) before
          // answering — the client must outlive that retry.
          signal: AbortSignal.timeout(28000),
        });
        if (res.ok) {
          const chat = (await res.json()) as {
            type?: string;
            reply?: string;
            scenario_id?: string;
            confidence?: number;
            reason?: string;
          };
          const scenario = chat.type === 'classify' && chat.scenario_id
            ? getScenarioById(chat.scenario_id)
            : null;
          if (scenario) {
            // The assistant recognised an actual complaint inside the words.
            const confidence = Math.max(1, Math.min(99, Math.round(chat.confidence || 60)));
            setScenarioMatches([{
              scenarioId: scenario.id,
              scenarioName: getScenarioName(scenario, replyLang),
              confidence,
              reason: chat.reason || '',
            }]);
            let response = `${t('bot.scenario_match', replyLang)}:\n\n`;
            response += `1. ${getScenarioName(scenario, replyLang)} — ${confidence}%\n   ${chat.reason || ''}\n\n`;
            response += `\n${t('bot.disclaimer', replyLang)}\n\n${t('bot.select_scenario', replyLang)}`;
            addBotMessage(response);
            setStep('scenario_match');
            return;
          }
          if (typeof chat.reply === 'string' && chat.reply.trim()) {
            // A question was answered — it must not become the report text.
            setOriginalText('');
            addBotMessage(chat.reply.trim());
            return;
          }
        }
      } catch {
        // Offline — fall through to the normal category picker below.
      }
    }

    const matches = await classifyIncidentSmart(text, replyLang);
    setScenarioMatches(matches);
    if (matches.length > 0 && matches[0].confidence > 50) {
      let response = `${t('bot.scenario_match', replyLang)}:\n\n`;
      matches.forEach((m, i) => { response += `${i + 1}. ${m.scenarioName} — ${m.confidence}%\n   ${m.reason}\n\n`; });
      response += `\n${t('bot.disclaimer', replyLang)}\n\n${t('bot.select_scenario', replyLang)}`;
      addBotMessage(response);
      setStep('scenario_match');
      return;
    }

    // Keyword match was too weak — the trained matcher also understands
    // transliterated Hindi/Kannada and mixed-language phrasing, so give it a
    // shot before dropping the citizen back onto the raw category grid.
    const trained = matchTrainedScenario(text);
    const scenario = trained && trained.confidence >= 70
      ? getScenarioById(trained.scenario_id)
      : null;
    if (scenario) {
      startScenario(scenario, getScenarioName(scenario, replyLang), text);
      return;
    }

    addBotMessage(t('bot.select_category', replyLang));
    setStep('category_select');
  };

  const handleScenarioConfirm = (scenarioId: string) => {
    const scenario = getScenarioById(scenarioId);
    if (scenario) startScenario(scenario, getScenarioName(scenario, lang));
  };

  const handleWorkflowAnswer = async () => {
    if (!inputValue.trim() || !selectedScenario) return;
    const answer = inputValue.trim();
    const question = selectedScenario.workflow[currentQuestionIdx];
    if (!question) {
      // Workflow complete but step not advanced — move on safely.
      moveToNextQuestion();
      return;
    }
    setInputValue('');

    try {
      // Voice answers are kept exactly as spoken (place names and all), but the
      // call still identifies the language so the microphone follows along.
      if (voiceTextRef.current) {
        voiceTextRef.current = false;
        await maybeTranslateVoice(answer, false);
      }

      if (question.type === 'location') setLocation(answer);
      addUserMessage(answer);
      setAnswers(prev => ({ ...prev, [question.id]: answer }));

      // Boolean evidence trigger
      if (question.type === 'boolean' && isYesAnswer(answer)) {
        const evKeywords = ['photo', 'video', 'evidence', 'witness', 'screenshots', 'communication', 'documents', 'notices'];
        if (evKeywords.some(kw => question.id.toLowerCase().includes(kw))) {
          setTimeout(() => {
            addBotMessage(t('bot.evidence_links', lang));
            setShowEvidenceForm(true);
          }, 300);
          return;
        }
      }

      // Evidence type question
      if (question.type === 'evidence') {
        setTimeout(() => {
          addBotMessage(t('bot.evidence_links', lang));
          setShowEvidenceForm(true);
        }, 300);
        return;
      }

      moveToNextQuestion();
    } catch (err) {
      console.error('Workflow answer error:', err);
      // Restore input on error so the citizen can retry.
      setInputValue(answer);
    }
  };

  const handleSkipQuestion = () => {
    if (!selectedScenario) return;
    addUserMessage(t('report.skip_short', lang).replace(' →', ''));
    moveToNextQuestion();
  };

  // Shared by the link field and the large-video fallback inside the
  // uploader — returns true when the link was accepted and stored.
  const addEvidenceLink = (rawInput: string): boolean => {
    const link = rawInput.trim();
    if (!link) return false;
    if (!link.startsWith('http')) {
      addBotMessage(t('bot.link_prompt', lang));
      return false;
    }
    if (!isValidEvidenceLink(link)) {
      addBotMessage(t('bot.link_invalid', lang));
      return false;
    }
    setEvidenceLinks(prev => [...prev, link]);
    setEvidenceInput('');
    addBotMessage(`${t('bot.link_added', lang)} (${evidenceLinks.length + 1})`);
    return true;
  };

  const handleAddEvidenceLink = () => {
    addEvidenceLink(evidenceInput);
  };

  const handleRemoveEvidence = (idx: number) => {
    setEvidenceLinks(prev => prev.filter((_, i) => i !== idx));
  };

  const handleDoneEvidence = () => {
    setShowEvidenceForm(false);
    moveToNextQuestion();
  };

  const handleSubmit = async (forceNew = false) => {
    if (!selectedScenario || !sessionId) return;

    // One problem → many citizens. If the same issue was already reported
    // nearby, show it instead of creating a second complaint.
    if (!forceNew) {
      const text = originalText || answers.what_happened || Object.values(answers).join(' ');
      const matches = await findSimilarIssues({
        lat: pickedLocation?.lat,
        lng: pickedLocation?.lng,
        wardNumber: locationInfo?.wardNumber,
        subcategory: selectedScenario.id,
        text,
      });
      if (matches.length > 0) {
        setSimilarMatch(matches[0]);
        setSimilarCount(matches[0].incident.cluster_citizens || 1);
        setSimilarSupported(false);
        addBotMessage(t('report.similar_found', lang));
        setStep('similar');
        return;
      }
    }

    // If the citizen raced ahead of the context generation, give it a moment.
    let contextForFeed = aiContext;
    if (!contextForFeed && aiContextPromiseRef.current) {
      contextForFeed = await Promise.race([
        aiContextPromiseRef.current,
        new Promise<null>(resolve => window.setTimeout(() => resolve(null), 1500)),
      ]);
    }
    // Every card must carry issue-exact context — if the AI did not answer,
    // build the same four lines locally from the trained scenario.
    const fallbackContext = exactContext({
      categoryId: selectedScenario.parent,
      scenarioId: selectedScenario.id,
      text: originalText || answers.what_happened || '',
      area: locationInfo?.wardLabel || location,
      answers,
      lang,
    });

    // ONE orchestrated priority result: local deterministic engine +
    // KB retrieval + AI validation. Any failure falls back silently to
    // the local engine — a report must never be lost to a network hiccup.
    let priorityAnalysis: PriorityAnalysisEnvelope | undefined;
    const priorityText = originalText || answers.what_happened || Object.values(answers).join(' ');
    try {
      const res = await fetch('/api/priority', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: priorityText,
          category: selectedScenario.parent,
          subcategory: selectedScenario.id,
          answers,
          language: lang,
        }),
        signal: AbortSignal.timeout(25000),
      });
      if (res.ok) {
        const p = (await res.json()) as { ok?: boolean; analysis?: PriorityAnalysisEnvelope['analysis']; source?: string };
        if (p?.ok && p.analysis) {
          priorityAnalysis = { analysis: p.analysis, source: p.source || 'local', created_at: new Date().toISOString() };
        }
      }
    } catch {
      // Local-only path — recomputeDerived re-derives the priority.
    }

    // Captured on the "when" step; UNKNOWN if somehow missing — a report
    // must never be blocked by a missing field.
    const whenInfo = buildIncidentWhen(whenMode, whenDate, whenTime);

    const incident = await createIncident({
      session_id: sessionId,
      category_id: selectedScenario.parent,
      subcategory: selectedScenario.id,
      original_text: originalText || answers.what_happened || '',
      structured_interpretation: '',
      ai_summary: Object.values(answers).join('. '),
      ai_context: contextForFeed || fallbackContext,
      location,
      location_lat: pickedLocation?.lat,
      location_lng: pickedLocation?.lng,
      // Incident time ≠ submission time — both stored separately (spec §12).
      incident_date: whenInfo.incident_date,
      incident_time: whenInfo.incident_time,
      incident_date_time: whenInfo.incident_date_time,
      incident_time_precision: whenInfo.incident_time_precision,
      date_of_incident: whenInfo.date_of_incident,
      language: lang,
      answers,
      evidence_links: evidenceLinks,
      attachments,
      ai_scenario_match: selectedScenario.name,
      ai_confidence: scenarioMatches[0]?.confidence || 0,
      ai_reason: scenarioMatches[0]?.reason || '',
      ward: locationInfo?.wardLabel,
      ward_number: locationInfo?.wardNumber,
      zone: locationInfo?.zone,
      police_station: locationInfo?.policeStation,
      ward_distance_km: locationInfo?.wardDistanceKm,
      priority_analysis: priorityAnalysis,
    });
    if (incident) {
      setIncidentId(incident.incident_id);
      setSubmitSummary({
        ward: incident.ward || '',
        police: incident.police_station || '',
        priority: incident.priority || 'P3',
        sla: incident.sla_days || 21,
        reason: incident.priority_reason || '',
      });
      addBotMessage(`${t('bot.report_created', lang)}\n\n${t('bot.track_id', lang)}: ${incident.incident_id}`);
      setStep('submitted');
    }
  };

  const handleSupportSimilar = async () => {
    if (!similarMatch) return;
    const res = await supportIncident(similarMatch.incident.incident_id);
    if (res) {
      setSimilarCount(res.count);
      setSimilarSupported(res.supported);
    }
  };

  const handleVoiceInput = () => {
    if (isRecording && recognitionRef.current) {
      recognitionRef.current.onend = null;
      recognitionRef.current.onerror = null;
      recognitionRef.current.stop();
      recognitionRef.current = null;
      setIsRecording(false);
      setLiveTranscript('');
      return;
    }
    if (!('webkitSpeechRecognition' in window || 'SpeechRecognition' in window)) {
      addBotMessage(t('bot.voice_unsupported', lang));
      return;
    }
    const w = window as unknown as {
      webkitSpeechRecognition?: SpeechRecognitionCtor;
      SpeechRecognition?: SpeechRecognitionCtor;
    };
    const SR = w.webkitSpeechRecognition || w.SpeechRecognition;
    if (!SR) {
      addBotMessage(t('bot.voice_unsupported', lang));
      return;
    }
    const recognition = new SR();
    recognitionRef.current = recognition;
    recognition.lang = listeningLocale;
    recognition.interimResults = true;
    recognition.continuous = true;
    recognition.maxAlternatives = 1;
    setIsRecording(true);
    setLiveTranscript('');
    setInputValue('');
    voiceTextRef.current = false;
    recognition.start();
    let final = '';
    recognition.onresult = (event: SpeechRecognitionEventLike) => {
      let interim = '';
      for (let i = 0; i < event.results.length; i++) {
        if (event.results[i].isFinal) final += event.results[i][0].transcript;
        else interim += event.results[i][0].transcript;
      }
      if (final.trim()) voiceTextRef.current = true;
      setInputValue(final + interim);
      setLiveTranscript(interim);
    };
    recognition.onerror = (e: { error: string }) => {
      if (e.error === 'not-allowed') {
        setIsRecording(false);
        addBotMessage(t('bot.mic_denied', lang));
      } else if (e.error === 'no-speech') {
        // Auto-restart on no-speech (silence timeout)
        if (recognitionRef.current) {
          try { recognition.start(); } catch {}
        }
      } else if (e.error === 'network') {
        setIsRecording(false);
        recognitionRef.current = null;
        addBotMessage(t('bot.try_again', lang));
      } else if (e.error !== 'aborted') {
        setIsRecording(false);
        addBotMessage(t('bot.try_again', lang));
      }
    };
    recognition.onend = () => {
      // Auto-restart if still recording (browser auto-stops after silence)
      if (recognitionRef.current) {
        try { recognition.start(); } catch {}
      } else {
        setIsRecording(false);
        setLiveTranscript('');
      }
    };
  };

  const currentQuestion = selectedScenario?.workflow[currentQuestionIdx];

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-50 glass border-b border-gray-200">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button onClick={() => router.push('/')} className="text-gray-500 hover:text-gray-700" aria-label="Back to homepage"><ArrowLeft size={20} /></button>
            <button onClick={() => router.push('/')} title="Go to homepage" aria-label="Go to homepage" className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg gradient-bg flex items-center justify-center text-white font-bold text-xs">NS</div>
              <span className="font-semibold text-gray-900">Namma Samasye</span>
            </button>
          </div>
          <div className="flex items-center gap-1">
            <button onClick={() => router.push('/')} title="Go to homepage" aria-label="Go to homepage" className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg hover:bg-gray-100 text-gray-500 transition">
              <Home size={16} />
              <span className="text-xs font-medium">{t('nav.home', lang)}</span>
            </button>
            <button onClick={() => setShowLangSwitch(!showLangSwitch)} className="p-2 rounded-lg hover:bg-gray-100 text-gray-500"><Globe size={18} /></button>
          </div>
        </div>
        {showLangSwitch && (
          <div className="border-t border-gray-100 px-4 py-2 flex gap-2 bg-white">
            {(['kn', 'en', 'hi', 'te'] as Language[]).map(l => (
              <button key={l} onClick={() => { setLang(l); setStoredLanguage(l); setVoiceOverride(speechLocale(l)); setShowLangSwitch(false); }}
                className={`px-3 py-1 rounded-full text-xs font-medium transition ${lang === l ? 'bg-primary text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                {l === 'kn' ? 'ಕನ್ನಡ' : l === 'hi' ? 'हिन्दी' : l === 'te' ? 'తెలుగు' : 'English'}
              </button>
            ))}
          </div>
        )}
      </header>

      {/* Chat Area */}
      <div ref={chatRef} className="flex-1 overflow-y-auto px-4 py-6 max-w-2xl mx-auto w-full space-y-4">
        {messages.map((msg) => (
          <div key={msg.id} className={`chat-bubble flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[85%] px-4 py-3 rounded-2xl text-sm leading-relaxed whitespace-pre-line ${
              msg.role === 'user' ? 'gradient-bg text-white rounded-br-md' : 'bg-white border border-gray-200 text-gray-800 rounded-bl-md shadow-sm'
            }`}>{msg.text}</div>
          </div>
        ))}

        {/* SELECT type options — show clickable buttons */}
        {step === 'workflow' && currentQuestion?.type === 'select' && currentQuestion.options && !showCustomInput && (
          <div className="grid grid-cols-2 gap-2">
            {currentQuestion.options.map(opt => (
              <button key={opt.value} onClick={() => {
                if (opt.value === 'other') {
                  setShowCustomInput(true);
                  return;
                }
                const answer = opt.label[lang] || opt.label.en;
                addUserMessage(answer);
                const q = selectedScenario!.workflow[currentQuestionIdx];
                setAnswers(prev => ({ ...prev, [q.id]: opt.value }));
                moveToNextQuestion();
              }}
                className="text-left p-3 rounded-xl bg-white border border-gray-200 hover:border-primary hover:shadow-md transition text-sm">
                {opt.label[lang] || opt.label.en}
              </button>
            ))}
          </div>
        )}

        {/* CUSTOM INPUT — when Other is selected */}
        {step === 'workflow' && currentQuestion?.type === 'select' && showCustomInput && (
          <div className="flex gap-2">
            <input
              type="text"
              value={customInputValue}
              onChange={e => setCustomInputValue(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter' && customInputValue.trim()) {
                  addUserMessage(customInputValue.trim());
                  const q = selectedScenario!.workflow[currentQuestionIdx];
                  setAnswers(prev => ({ ...prev, [q.id]: customInputValue.trim() }));
                  setCustomInputValue('');
                  setShowCustomInput(false);
                  moveToNextQuestion();
                }
              }}
              placeholder={currentQuestion.id === 'department' ? t('input.department', lang) : t('input.type_answer', lang)}
              className="flex-1 px-4 py-3 rounded-xl border border-gray-200 focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition text-sm"
              autoFocus
            />
            <button onClick={() => {
              if (customInputValue.trim()) {
                addUserMessage(customInputValue.trim());
                const q = selectedScenario!.workflow[currentQuestionIdx];
                setAnswers(prev => ({ ...prev, [q.id]: customInputValue.trim() }));
                setCustomInputValue('');
                setShowCustomInput(false);
                moveToNextQuestion();
              }
            }}
              disabled={!customInputValue.trim()}
              className="px-4 py-3 rounded-xl gradient-bg text-white text-sm font-medium hover:opacity-90 transition disabled:opacity-40">
              <Send size={20} />
            </button>
            <button onClick={() => { setShowCustomInput(false); setCustomInputValue(''); }}
              className="px-3 py-3 rounded-xl bg-gray-100 text-gray-500 text-sm hover:bg-gray-200 transition">
              {t('btn.back', lang)}
            </button>
          </div>
        )}

        {/* BOOLEAN type — show Yes/No buttons */}
        {step === 'workflow' && currentQuestion?.type === 'boolean' && (
          <div className="flex gap-2">
            <button onClick={() => {
              const answer = t('btn.yes', lang);
              addUserMessage(answer);
              const q = selectedScenario!.workflow[currentQuestionIdx];
              setAnswers(prev => ({ ...prev, [q.id]: answer }));
              const evKeywords = ['photo', 'video', 'evidence', 'witness', 'screenshots', 'communication', 'documents', 'notices'];
              if (evKeywords.some(kw => q.id.toLowerCase().includes(kw))) {
                setTimeout(() => {
                  addBotMessage(t('bot.evidence_links_short', lang));
                  setShowEvidenceForm(true);
                }, 300);
                return;
              }
              moveToNextQuestion();
            }}
              className="flex-1 py-2.5 rounded-xl bg-green-50 border border-green-200 text-green-700 font-medium text-sm hover:bg-green-100 transition">
              {t('btn.yes', lang)}
            </button>
            <button onClick={() => {
              const answer = t('btn.no', lang);
              addUserMessage(answer);
              const q = selectedScenario!.workflow[currentQuestionIdx];
              setAnswers(prev => ({ ...prev, [q.id]: answer }));
              moveToNextQuestion();
            }}
              className="flex-1 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 font-medium text-sm hover:bg-red-100 transition">
              {t('btn.no', lang)}
            </button>
          </div>
        )}

        {/* Location picker — map with search, current location and pin drop */}
        {showLocationPicker && step === 'workflow' && (
          <div className="mt-2">
            <LocationPicker
              lang={lang}
              initial={pickedLocation}
              onPick={loc => handleLocationPicked(loc)}
              onCancel={() => handleLocationPicked(null)}
            />
          </div>
        )}

        {/* INLINE Evidence Form — appears right after evidence question */}
        {showEvidenceForm && step === 'workflow' && (
          <div className="bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200 rounded-2xl p-4 space-y-3">
            <div className="flex items-center gap-2">
              <span className="text-lg">📎</span>
              <span className="font-bold text-amber-900 text-sm">{t('evidence.add', lang)}</span>
            </div>

            {/* Evidence type badges */}
            <div className="flex flex-wrap gap-2">
              <span className="flex items-center gap-1 px-2 py-1 rounded-full bg-white border border-amber-200 text-[10px] font-medium text-amber-800">📸 {t('evidence.photo', lang)}</span>
              <span className="flex items-center gap-1 px-2 py-1 rounded-full bg-white border border-amber-200 text-[10px] font-medium text-amber-800">🎥 {t('evidence.video', lang)}</span>
              <span className="flex items-center gap-1 px-2 py-1 rounded-full bg-white border border-amber-200 text-[10px] font-medium text-amber-800">📄 {t('evidence.document', lang)}</span>
            </div>

            {/* Upload from device / gallery */}
            <div className="bg-white rounded-xl p-3 border border-amber-200">
              <div className="flex items-center gap-2 mb-2">
                <span className="text-sm font-semibold text-gray-800">{t('evidence.upload_device', lang)}</span>
                <FileUploader attachments={attachments} onChange={setAttachments} onAddLink={addEvidenceLink} lang={lang} compact />
              </div>
              <p className="text-[10px] text-gray-400 mt-1.5">{t('evidence.formats', lang)}</p>
            </div>

            {/* Link input */}
            <div className="flex gap-2">
              <input
                type="url"
                value={evidenceInput}
                onChange={e => setEvidenceInput(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleAddEvidenceLink()}
                placeholder={t('evidence.link_placeholder', lang)}
                className="flex-1 px-3 py-2.5 rounded-xl border border-amber-200 text-sm focus:border-primary outline-none bg-white"
              />
              <button onClick={handleAddEvidenceLink}
                disabled={!evidenceInput.trim()}
                className="px-3 py-2.5 rounded-xl bg-primary text-white text-sm font-medium hover:opacity-90 transition disabled:opacity-40">
                <Plus size={18} />
              </button>
            </div>

            {/* Added links */}
            {evidenceLinks.length > 0 && (
              <div className="space-y-1.5">
                {evidenceLinks.map((link, i) => (
                  <div key={i} className="flex items-center gap-2 p-2 bg-white rounded-lg border border-green-200">
                    <Link2 size={12} className="text-green-600 flex-shrink-0" />
                    <span className="text-[11px] text-green-700 truncate flex-1">{link}</span>
                    <button onClick={() => handleRemoveEvidence(i)} className="text-green-400 hover:text-red-500"><X size={12} /></button>
                  </div>
                ))}
              </div>
            )}

            {/* Supported platforms */}
            <div className="bg-white rounded-xl p-2.5 border border-amber-100">
              <p className="text-[10px] text-amber-800 font-bold mb-1.5">{t('evidence.supported', lang)}</p>
              <div className="flex flex-wrap gap-x-3 gap-y-1">
                {supportedPlatforms.map(p => (
                  <span key={p.name} className="text-[9px] text-gray-500">{p.icon} {p.name}</span>
                ))}
              </div>
              <p className="text-[9px] text-red-400 mt-1">{t('evidence.blocked_platforms', lang)}</p>
            </div>

            {/* Done button */}
            <button onClick={handleDoneEvidence}
              className="w-full py-2.5 rounded-xl bg-primary text-white text-sm font-semibold hover:opacity-90 transition">
              {(evidenceLinks.length > 0 || attachments.length > 0)
                ? t('evidence.continue_with', lang)
                    .replace('{links}', String(evidenceLinks.length))
                    .replace('{files}', String(attachments.length))
                : t('evidence.skip_none', lang)}
            </button>
          </div>
        )}

        {/* Category Buttons */}
        {step === 'category_select' && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-4">
            {categoryButtons.map(cb => (
              <button key={cb.id} onClick={() => handleCategorySelect(cb.id)}
                className="flex items-center gap-2 p-3 rounded-xl bg-white border border-gray-200 hover:border-primary hover:shadow-md transition text-left text-sm">
                <span className="text-xl">{cb.icon}</span>
                <span className="text-gray-700 text-xs font-medium">{categoryLabel(cb, lang)}</span>
              </button>
            ))}
          </div>
        )}

        {/* Scenario Match */}
        {step === 'scenario_match' && scenarioMatches.length > 0 && (
          <div className="space-y-2 mt-4">
            {scenarioMatches.map(m => (
              <button key={m.scenarioId} onClick={() => handleScenarioConfirm(m.scenarioId)}
                className="w-full flex items-center justify-between p-4 rounded-xl bg-white border border-gray-200 hover:border-primary hover:shadow-md transition">
                <div className="text-left">
                  <div className="font-medium text-gray-900 text-sm">{m.scenarioName}</div>
                  <div className="text-xs text-gray-500 mt-0.5">{t('match.confidence', lang).replace('{count}', String(m.confidence))}</div>
                </div>
                <ChevronRight size={18} className="text-gray-400" />
              </button>
            ))}
          </div>
        )}

        {/* WHEN — date/time chooser, right after WHERE so the flow reads
            what happened -> where -> when -> details -> review (spec §12/§13) */}
        {step === 'when' && (
          <div className="bg-white border border-gray-200 rounded-2xl p-5 space-y-4 shadow-sm">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center">
                <Calendar size={18} />
              </div>
              <div>
                <h3 className="font-bold text-gray-900">{t('report.when_title', lang)}</h3>
                <p className="text-[11px] text-gray-500">{t('bot.when_ask', lang)}</p>
              </div>
            </div>

            {whenPrefilled && whenMode && (
              <p className="text-[11px] text-indigo-700 bg-indigo-50 border border-indigo-100 rounded-lg px-3 py-2">
                {t('report.when_prefill', lang)}
              </p>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setWhenMode('right_now')}
                className={`col-span-2 px-3 py-2.5 rounded-xl text-sm font-semibold border transition ${
                  whenMode === 'right_now'
                    ? 'bg-red-600 border-red-600 text-white'
                    : 'bg-red-50 border-red-200 text-red-700 hover:border-red-400'
                }`}
              >
                🚨 {t('report.when_now', lang)}
              </button>
              {(['today', 'yesterday', 'specific', 'unknown'] as WhenMode[]).map(mode => (
                <button
                  key={mode}
                  onClick={() => {
                    setWhenMode(mode);
                    if (mode === 'today') setWhenDate(dayISO(0));
                    else if (mode === 'yesterday') setWhenDate(dayISO(-1));
                  }}
                  className={`px-3 py-2.5 rounded-xl text-sm font-medium border transition ${
                    whenMode === mode
                      ? 'bg-primary text-white border-primary'
                      : 'bg-gray-50 border-gray-200 text-gray-700 hover:border-primary'
                  }`}
                >
                  {mode === 'today' ? t('report.when_today', lang)
                    : mode === 'yesterday' ? t('report.when_yesterday', lang)
                    : mode === 'specific' ? t('report.when_specific', lang)
                    : t('report.when_unknown', lang)}
                </button>
              ))}
            </div>

            {/* Calendar + time picker — ALWAYS visible on this step (the
                citizen asked "when did this happen", so the date and time
                inputs must be right there). Picking a date or time makes it
                a specific date & time; today/yesterday come prefilled. */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="text-xs text-gray-600 space-y-1">
                <span className="font-medium">{t('report.when_date_label', lang)}</span>
                <input
                  type="date"
                  value={whenDate || dayISO(0)}
                  max={new Date().toISOString().slice(0, 10)}
                  onFocus={() => {
                    if (whenMode === null) {
                      setWhenMode('specific');
                      setWhenDate(prev => prev || dayISO(0));
                    }
                  }}
                  onChange={e => {
                    setWhenDate(e.target.value);
                    // A chosen calendar day is a specific date.
                    if (whenMode !== 'specific') setWhenMode('specific');
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none text-sm"
                />
              </label>
              <label className="text-xs text-gray-600 space-y-1">
                <span className="font-medium">{t('report.when_time_label', lang)}</span>
                <input
                  type="time"
                  value={whenTime}
                  onFocus={() => {
                    if (whenMode === null) {
                      setWhenMode('specific');
                      setWhenDate(prev => prev || dayISO(0));
                    }
                  }}
                  onChange={e => {
                    setWhenTime(e.target.value);
                    // A clock time only counts once a day is known — take the
                    // prefilled day unless the answer was right_now/unknown.
                    if (whenMode === null || whenMode === 'right_now' || whenMode === 'unknown') {
                      setWhenMode('specific');
                      setWhenDate(prev => prev || dayISO(0));
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none text-sm"
                />
              </label>
            </div>

            <button
              onClick={() => {
                setWhenCaptured(true);
                const resume = whenResumeIdx;
                if (selectedScenario && resume !== null && resume < selectedScenario.workflow.length) {
                  // WHERE and WHEN are done — remaining detail questions now.
                  setStep('workflow');
                  askWorkflowQuestion(selectedScenario, resume);
                } else {
                  addBotMessage(t('bot.review_before_submit', lang));
                  setStep('review');
                }
              }}
              disabled={!whenMode || (whenMode === 'specific' && !whenDate)}
              className="w-full gradient-bg text-white py-3 rounded-xl font-semibold hover:opacity-90 transition flex items-center justify-center gap-2 disabled:opacity-40"
            >
              <Check size={18} /> {t('report.when_continue', lang)}
            </button>
          </div>
        )}

        {/* Review */}
        {step === 'review' && (
          <div className="bg-white border border-gray-200 rounded-2xl p-5 space-y-4 shadow-sm">
            <h3 className="font-bold text-gray-900">{t('report.review', lang)}</h3>
            {selectedScenario && <div className="text-sm text-gray-600"><span className="font-medium">{t('report.category', lang)}:</span> {selectedScenario.name}</div>}
            {originalText && <div className="text-sm text-gray-600"><span className="font-medium">{t('report.description', lang)}:</span> {originalText}</div>}
            {location && <div className="text-sm text-gray-600 flex items-center gap-1"><MapPin size={14} /> {location}</div>}
            <div className="text-sm text-gray-600 flex items-center gap-1">
              <Clock size={14} />
              <span className="font-medium">{t('review.when', lang)}:</span>{' '}
              {formatIncidentWhen(buildIncidentWhen(whenMode, whenDate, whenTime)) || t('report.when_unknown', lang)}
            </div>

            {/* Auto-detected ward + nearest police station */}
            {locationInfo && (
              <div className="text-xs bg-sky-50 border border-sky-200 rounded-xl p-3 space-y-1 text-sky-900">
                <div className="flex justify-between gap-3">
                  <span className="font-semibold">{t('report.ward', lang)}</span>
                  <span className="text-right">{locationInfo.wardLabel} ({locationInfo.zone})</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="font-semibold">{t('report.police', lang)}</span>
                  <span className="text-right">{locationInfo.policeStation || t('report.unknown_area', lang)}</span>
                </div>
              </div>
            )}

            {/* Priority preview — the real engine result (same /api/priority
                call as submission) with its actual reason. Nothing described
                yet → nothing to judge → no priority shown. */}
            {selectedScenario && (() => {
              const priorityText = originalText || answers.what_happened || Object.values(answers).join(' ');
              if (priorityText.trim().length < 4) return null;
              const local = computePriority({
                category: selectedScenario.parent,
                subcategory: selectedScenario.id,
                text: priorityText,
                answers,
              });
              const shown = priorityPreview &&
                priorityPreview.scenarioId === selectedScenario.id &&
                priorityPreview.text === priorityText
                ? priorityPreview
                : { level: local.level, slaDays: local.slaDays, reason: local.reason };
              const color = shown.level === 'P1' ? 'bg-red-100 text-red-700 border-red-300'
                : shown.level === 'P2' ? 'bg-orange-100 text-orange-700 border-orange-300'
                : shown.level === 'P3' ? 'bg-amber-100 text-amber-800 border-amber-300'
                : 'bg-gray-100 text-gray-700 border-gray-300';
              return (
                <div className={`text-xs rounded-xl border p-3 ${color}`}>
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-semibold">{t('report.priority', lang)}: {shown.level}</span>
                    <span>{t('report.sla', lang)}: {shown.slaDays} {t('report.days', lang)}</span>
                  </div>
                  <p className="mt-1 opacity-80">{severityFor(shown.level) === 'critical' ? t('report.priority_critical', lang)
                    : severityFor(shown.level) === 'high' ? t('report.priority_high', lang)
                    : severityFor(shown.level) === 'medium' ? t('report.priority_medium', lang)
                    : t('report.priority_low', lang)}</p>
                  {shown.reason && <p className="mt-1 text-[11px] leading-snug opacity-90">{shown.reason}</p>}
                </div>
              );
            })()}
            {Object.entries(answers)
              .filter(([k, v]) => !(k === 'what_happened' && v === originalText))
              .map(([k, v]) => {
              const q = selectedScenario?.workflow.find(w => w.id === k);
              const label = q ? (q.text[lang] || q.text.en).replace(/\?+$/, '') : k.replace(/_/g, ' ');
              return (
                <div key={k} className="text-sm text-gray-600"><span className="font-medium">{label}</span>: {v}</div>
              );
            })}
            {evidenceLinks.length > 0 && (
              <div className="text-sm text-gray-600">
                <span className="font-medium">{t('review.evidence_links', lang)} ({evidenceLinks.length}):</span>
                <div className="mt-1 space-y-1">
                  {evidenceLinks.map((link, i) => (
                    <a key={i} href={link} target="_blank" rel="noopener noreferrer" className="block text-xs text-primary hover:underline truncate">{link}</a>
                  ))}
                </div>
              </div>
            )}

            {/* Photo / video attachments */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-gray-700">{t('review.photos_videos', lang)} ({attachments.length})</span>
                <button onClick={() => setShowEvidenceUploader(!showEvidenceUploader)} className="text-xs text-primary hover:underline flex items-center gap-1">
                  <Paperclip size={12} /> {showEvidenceUploader ? t('btn.done', lang) : t('review.attach_file', lang)}
                </button>
              </div>
              {showEvidenceUploader ? (
                <FileUploader attachments={attachments} onChange={setAttachments} onAddLink={addEvidenceLink} lang={lang} />
              ) : (
                <p className="text-[11px] text-gray-400">
                  {attachments.length === 0
                    ? t('review.no_files', lang)
                    : t('review.files_attached', lang).replace('{count}', String(attachments.length))}
                </p>
              )}
            </div>

            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">{t('evidence.warning', lang)}</div>
            <button
              onClick={() => {
                addBotMessage(t('bot.final_step', lang));
                setStep('safety_review');
              }}
              className="w-full gradient-bg text-white py-3 rounded-xl font-semibold hover:opacity-90 transition flex items-center justify-center gap-2"
            >
              <ShieldCheck size={18} /> {t('review.continue_safety', lang)}
            </button>
          </div>
        )}

        {/* SAFETY FINAL REVIEW — required before the report is submitted */}
        {step === 'safety_review' && (
          <div className="bg-white border border-gray-200 rounded-2xl p-5 space-y-4 shadow-sm">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <ShieldCheck size={18} />
              </div>
              <div>
                <h3 className="font-bold text-gray-900">{lang === 'kn' ? 'ಸುರಕ್ಷಾ ಅಂತಿಮ ಪರಿಶೀಲನೆ' : lang === 'hi' ? 'सुरक्षा अंतिम समीक्षा' : lang === 'te' ? 'భద్రతా తుది సమీక్ష' : 'Safety Final Review'}</h3>
                <p className="text-[11px] text-gray-500">
                  {lang === 'kn' ? 'ವರದಿ ಸಲ್ಲಿಸುವ ಮೊದಲು ಕೆಳಗಿನ ಮೂರು ಪಾಯಿಂಟ್‌ಗಳನ್ನು ಪರಿಶೀಲಿಸಿ' : lang === 'hi' ? 'रिपोर्ट भेजने से पहले तीनों बिंदुओं की जाँच करें' : lang === 'te' ? 'నివేదిక పంపే ముందు మూడు అంశాలు తనిఖీ చేయండి' : 'Check all three before your report is submitted'}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              {[
                {
                  en: 'Photos and videos do not show my personal details (Aadhaar, bank card, phone number, address).',
                  kn: 'ಚಿತ್ರ/ವೀಡಿಯೊಗಳಲ್ಲಿ ನನ್ನ ವೈಯಕ್ತಿಕ ವಿವರಗಳಿಲ್ಲ (ಆಧಾರ್, ಬ್ಯಾಂಕ್, ಫೋನ್).',
                  hi: 'फोटो/वीडियो में मेरी निजी जानकारी नहीं है (आधार, बैंक, फ़ोन).',
                  te: 'ఫోటో/వీడియోలో నా వ్యక్తిగత వివరాలు లేవు (ఆధార్, బ్యాంక్, ఫోన్).',
                },
                {
                  en: 'This report is true to the best of my knowledge — I have not exaggerated or invented anything.',
                  kn: 'ಈ ವರದಿ ನನಗೆ ತಿಳಿದಂತೆ ಸತ್ಯ — ನಾನು ಏನನ್ನೂ ಅತಿಶಯೋಕ್ತಿ ಮಾಡಿಲ್ಲ.',
                  hi: 'यह रिपोर्ट मेरी जानकारी के अनुसार सच है — मैंने कुछ भी बढ़ा-चढ़ाकर या गलत नहीं लिखा।',
                  te: 'ఈ నివేదిక నాకు తెలిసినంత వరకు నిజం — ఏదీ అతిశయోక్తి లేదా అబద్ధం కాదు.',
                },
                {
                  en: 'I understand the evidence I attached will be reviewed by a human moderator.',
                  kn: 'ನಾನು ಸಂಲಗ್ಳಿಸಿದ ಸಾಕ್ಷ್ಯವನ್ನು ಮಾನವ ಪರಿಶೀಲಕರು ನೋಡುತ್ತಾರೆ ಎಂದು ತಿಳಿದಿದೆ.',
                  hi: 'मैं समझता/समझती हूँ कि मेरा सबूत एक इंसानी मॉडरेटर देखेगा।',
                  te: 'నేను జోడించిన ఆధారాన్ని మానవ సమీక్షకుడు చూస్తాడని అర్థం చేసుకున్నాను.',
                },
              ].map((item, i) => {
                const label = item[lang] || item.en;
                const checked = safetyChecked[i];
                return (
                  <button
                    key={i}
                    onClick={() => setSafetyChecked(prev => prev.map((v, idx) => idx === i ? !v : v))}
                    className={`w-full flex items-start gap-3 p-3 rounded-xl border text-left transition ${
                      checked ? 'bg-emerald-50 border-emerald-300' : 'bg-gray-50 border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <span className={`w-5 h-5 mt-0.5 flex-shrink-0 rounded-md border-2 flex items-center justify-center transition ${
                      checked ? 'bg-emerald-500 border-emerald-500 text-white' : 'bg-white border-gray-300'
                    }`}>
                      {checked && <Check size={13} strokeWidth={3} />}
                    </span>
                    <span className="text-[13px] leading-snug text-gray-700">{label}</span>
                  </button>
                );
              })}
            </div>

            {isEmergencyMessage(originalText || answers.what_happened || '') && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                ⚠️ {t('safety.emergency', lang)}
              </div>
            )}

            <div className="text-[11px] text-gray-500 bg-gray-50 border border-gray-200 rounded-lg p-2.5">
              {attachments.length > 0 && <div className="mb-1">{t('safety.attached_count', lang).replace('{count}', String(attachments.length))}</div>}
              {evidenceLinks.length > 0 && <div className="mb-1">{t('safety.links_count', lang).replace('{count}', String(evidenceLinks.length))}</div>}
              {Object.keys(answers).length > 0 && <div>{t('safety.answers_count', lang).replace('{count}', String(Object.keys(answers).length))}</div>}
              {!location && <div>{t('safety.no_location', lang)}</div>}
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => setStep('review')}
                className="px-4 py-3 rounded-xl border border-gray-300 text-gray-600 text-sm font-medium hover:bg-gray-50 transition"
              >
                {t('btn.back', lang)}
              </button>
              <button
                onClick={() => void handleSubmit()}
                disabled={!safetyChecked.every(Boolean)}
                className="flex-1 gradient-bg text-white py-3 rounded-xl font-semibold hover:opacity-90 transition disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                <ShieldCheck size={17} />
                {safetyChecked.every(Boolean)
                  ? (lang === 'kn' ? 'ವರದಿ ಸಲ್ಲಿಸಿ' : lang === 'hi' ? 'रिपोर्ट भेजें' : lang === 'te' ? 'నివేదిక పంపండి' : 'Submit Report')
                  : (lang === 'kn' ? 'ಮೂರೂ ಪಾಯಿಂಟ್ ಪರಿಶೀಲಿಸಿ' : lang === 'hi' ? 'तीनों जाँचें' : lang === 'te' ? 'మూడు తనిఖీ చేయండి' : 'Confirm all 3 items')}
              </button>
            </div>
          </div>
        )}

        {/* Submitted */}
        {step === 'submitted' && (
          <div className="bg-white border border-green-200 rounded-2xl p-6 text-center shadow-sm">
            <div className="text-4xl mb-3">✅</div>
            <h3 className="font-bold text-gray-900 text-lg mb-2">{t('report.report_submitted', lang)}</h3>
            <div className="text-2xl font-mono font-bold text-primary mb-2">{incidentId}</div>
            <p className="text-sm text-gray-500 mb-4">{t('report.save_id', lang)}</p>

            {submitSummary && (
              <div className="mb-4 text-left space-y-2">
                {submitSummary.ward && (
                  <div className="flex justify-between gap-3 text-xs bg-sky-50 border border-sky-200 rounded-lg px-3 py-2">
                    <span className="font-semibold text-sky-900">{t('report.ward', lang)}</span>
                    <span className="text-sky-800 text-right">{submitSummary.ward}</span>
                  </div>
                )}
                {submitSummary.police && (
                  <div className="flex justify-between gap-3 text-xs bg-sky-50 border border-sky-200 rounded-lg px-3 py-2">
                    <span className="font-semibold text-sky-900">{t('report.police', lang)}</span>
                    <span className="text-sky-800 text-right">{submitSummary.police}</span>
                  </div>
                )}
                <div className={`text-xs rounded-lg border px-3 py-2 flex justify-between gap-3 ${
                  submitSummary.priority === 'P1' ? 'bg-red-50 border-red-200 text-red-700'
                  : submitSummary.priority === 'P2' ? 'bg-orange-50 border-orange-200 text-orange-700'
                  : submitSummary.priority === 'P3' ? 'bg-amber-50 border-amber-200 text-amber-800'
                  : 'bg-gray-50 border-gray-200 text-gray-700'
                }`}>
                  <span className="font-semibold">{t('report.priority', lang)}: {submitSummary.priority}</span>
                  <span>{t('report.sla', lang)}: {submitSummary.sla} {t('report.days', lang)}</span>
                </div>
                {submitSummary.reason && (
                  <p className="text-[11px] text-gray-500 leading-snug">{submitSummary.reason}</p>
                )}
              </div>
            )}

            <button onClick={() => router.push(`/track/${incidentId}`)} className="px-6 py-2 rounded-xl border border-primary text-primary font-medium hover:bg-primary hover:text-white transition text-sm">{t('report.track_incident', lang)}</button>
            <div className="mt-3">
              <button onClick={() => router.push('/feed')} className="text-xs text-gray-500 hover:text-primary underline underline-offset-2">{t('report.see_public_feed', lang)}</button>
            </div>
          </div>
        )}
        {/* Similar issue nearby — support it instead of filing a duplicate */}
        {step === 'similar' && similarMatch && (
          <div className="bg-white border border-amber-300 rounded-2xl p-5 shadow-sm">
            <div className="flex items-start gap-2">
              <span className="text-xl">⚠️</span>
              <div>
                <h3 className="font-bold text-amber-900 text-sm">{t('report.similar_title', lang)}</h3>
                <p className="text-xs text-gray-600 mt-1 leading-relaxed">{t('report.similar_found', lang)}</p>
              </div>
            </div>

            <div className="mt-3 border border-amber-200 bg-amber-50/60 rounded-xl p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-sm text-gray-900">
                  {getScenarioName(getScenarioById(similarMatch.incident.subcategory) || selectedScenario!, lang)}
                  {' — '}
                  {similarMatch.incident.ward || similarMatch.incident.location_area || ''}
                </span>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full border border-amber-400 text-amber-700">
                  {similarMatch.incident.priority}
                </span>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-gray-600">
                <span className="font-semibold text-indigo-700">
                  {t('report.similar_citizens', lang).replace('{count}', String(similarCount))}
                </span>
                {similarMatch.distanceKm !== null && (
                  <span>{t('report.similar_distance', lang).replace('{km}', String(similarMatch.distanceKm))}</span>
                )}
                <span className="font-mono text-gray-400">{similarMatch.incident.incident_id}</span>
              </div>

              <button
                onClick={() => void handleSupportSimilar()}
                title={t('report.support_hint', lang)}
                className={`mt-3 w-full px-4 py-2.5 rounded-xl text-sm font-bold transition ${
                  similarSupported
                    ? 'bg-indigo-100 border border-indigo-300 text-indigo-700 hover:bg-indigo-150'
                    : 'gradient-bg text-white hover:opacity-90'
                }`}
              >
                {similarSupported ? t('report.supported_done', lang) : t('report.support_this', lang)}
                <span className="ml-2 font-black">{similarCount}</span>
              </button>
              <div className="mt-2 flex items-center justify-between text-xs">
                <button onClick={() => router.push('/feed')} className="text-primary hover:underline">
                  {t('report.view_issue', lang)}
                </button>
                <span className="text-gray-400">
                  {similarMatch.incident.sla_days
                    ? `${t('report.sla', lang)}: ${similarMatch.incident.sla_days} ${t('report.days', lang)}`
                    : ''}
                </span>
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-2">
              <button
                onClick={() => void handleSubmit(true)}
                className="w-full px-4 py-2.5 rounded-xl border border-gray-300 text-gray-700 text-sm font-medium hover:bg-gray-50 transition"
              >
                {t('report.report_anyway', lang)}
              </button>
              <button onClick={() => setStep('review')} className="w-full text-xs text-gray-500 hover:text-primary underline underline-offset-2">
                {t('btn.back', lang)}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Input Area */}
      {step !== 'submitted' && step !== 'when' && step !== 'review' && step !== 'similar' && step !== 'safety_review' && !showEvidenceForm && !showLocationPicker && (
        <div className="sticky bottom-0 glass border-t border-gray-200">
          <div className="max-w-2xl mx-auto px-4 py-3">
            {isRecording && (
              <div className="mb-2 p-3 rounded-xl bg-red-50 border-2 border-red-300 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" />
                    <span className="text-xs text-red-600 font-medium">{t('bot.listening', lang)}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-100 text-red-700 font-medium">
                      🎤 {voiceLabel(listeningLocale)}
                    </span>
                  </div>
                  <button onClick={handleVoiceInput}
                    className="px-3 py-1.5 rounded-lg bg-red-500 text-white text-xs font-medium hover:bg-red-600 transition flex items-center gap-1.5">
                    <Square size={10} fill="currentColor" /> {t('btn.stop', lang)}
                  </button>
                </div>
                {liveTranscript && (
                  <div className="text-sm text-red-800 italic bg-red-100 rounded-lg px-3 py-2 border border-red-200">
                    {liveTranscript}
                  </div>
                )}
              </div>
            )}

            {step === 'workflow' && currentQuestion?.type === 'location' && (
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[10px] text-gray-400">{t('report.location_optional', lang)}</span>
                <div className="flex items-center gap-2">
                  <button onClick={handleSkipQuestion} className="text-[10px] text-primary hover:underline font-medium">{t('report.skip_short', lang)}</button>
                  <button onClick={moveToNextQuestion}
                    disabled={!pickedLocation && !location}
                    className="p-2 rounded-xl gradient-bg text-white hover:opacity-90 transition disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5">
                    <span className="text-xs font-medium">{t('btn.continue', lang)}</span>
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            )}

            {step === 'free_text' && customSuggestions.length > 0 && (
              <div className="mb-2">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-gray-400 mb-1.5">
                  {t('bot.people_also_reported', lang)}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {customSuggestions.map(s => (
                    <button
                      key={s.text}
                      onClick={() => { setInputValue(s.text); inputRef.current?.focus(); }}
                      className="max-w-full truncate text-xs px-3 py-1.5 rounded-full bg-white border border-gray-200 text-gray-700 hover:border-primary hover:text-primary transition"
                    >
                      {s.text}
                      <span className="ml-1.5 text-[10px] font-semibold text-gray-400">×{s.count}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center gap-2">
              <button onClick={handleVoiceInput}
                className={`p-3 rounded-xl transition ${isRecording ? 'bg-red-500 text-white animate-pulse' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'}`}>
                {isRecording ? <MicOff size={20} /> : <Mic size={20} />}
              </button>
              {step === 'workflow' && currentQuestion?.suggest && (
                <datalist id={`suggest-${currentQuestion.suggest}`}>
                  {(currentQuestion.suggest === 'bengaluru'
                    ? BANGALORE_AREAS
                    : currentQuestion.suggest === 'bmtc_stops'
                      ? BMTC_STOPS
                      : METRO_STATION_NAMES
                  ).map(name => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              )}
              <input ref={inputRef} type="text" value={inputValue}
                onChange={e => { voiceTextRef.current = false; setInputValue(e.target.value); }}
                onKeyDown={e => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    try {
                      if (step === 'free_text') handleFreeTextSubmit();
                      else if (step === 'workflow') handleWorkflowAnswer();
                      else if (inputValue.trim()) handleFreeTextSubmit();
                    } catch (err) {
                      console.error('Enter key handler error:', err);
                    }
                  }
                }}
                placeholder={
                  step === 'free_text' ? t('bot.ask_what_happened', lang) :
                  step === 'workflow' && currentQuestion ? (currentQuestion.text[lang] || currentQuestion.text.en) :
                  t('input.type_message', lang)
                }
                list={step === 'workflow' && currentQuestion?.suggest ? `suggest-${currentQuestion.suggest}` : undefined}
                className="flex-1 px-4 py-3 rounded-xl border border-gray-200 focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition text-sm"
              />
              {(() => {
                const q = step === 'workflow' ? currentQuestion : null;
                const hasCustomInput = step === 'workflow' && q && ['select', 'boolean', 'location', 'evidence'].includes(q.type);
                const isCustomInputOpen = step === 'workflow' && q?.type === 'select' && showCustomInput;
                
                const gradientStyle = {
                  background: 'linear-gradient(135deg, #B3262D 0%, #1E624B 100%)',
                  color: 'white',
                };
                const isLocationDisabled = step === 'workflow' && q?.type === 'location' && !pickedLocation && !location;
                const isSendDisabled = !inputValue.trim();
                const isContinueDisabled = !!(hasCustomInput && !isCustomInputOpen && isLocationDisabled);
                
                if (hasCustomInput && !isCustomInputOpen) {
                  // For select/boolean/location/evidence questions, show Continue button
                  return (
                    <button onClick={moveToNextQuestion}
                      disabled={isContinueDisabled}
                      data-gradient="primary"
                      className={`p-3 rounded-xl text-white hover:opacity-90 transition flex items-center justify-center gap-2 ${isContinueDisabled ? 'opacity-40 cursor-not-allowed' : 'hover:opacity-90'}`}
                      style={{ opacity: isContinueDisabled ? 0.4 : 1, cursor: isContinueDisabled ? 'not-allowed' : 'pointer' }}
                    >
                    <span className="text-sm font-medium">{t('btn.continue', lang)}</span>
                    <ChevronRight size={18} />
                    </button>
                  );
                }
                
                // For free_text, workflow with text/date input, or custom input open - show Send button
                return (
                  <button onClick={() => {
                      if (step === 'free_text') handleFreeTextSubmit();
                      else if (step === 'workflow') handleWorkflowAnswer();
                      else if (inputValue.trim()) handleFreeTextSubmit();
                    }}
                    disabled={isSendDisabled}
                    data-gradient="primary"
                    className={`p-3 rounded-xl text-white hover:opacity-90 transition ${isSendDisabled ? 'opacity-40 cursor-not-allowed' : 'hover:opacity-90'}`}
                    style={{ opacity: isSendDisabled ? 0.4 : 1, cursor: isSendDisabled ? 'not-allowed' : 'pointer' }}
                  >
                    <Send size={20} />
                  </button>
                );
              })()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
