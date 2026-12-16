import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  ChevronLeft, X, SlidersHorizontal, Sparkles, Clock, FileText, 
  Check, Save, Plus, Trash2, Edit3, AlertTriangle, Key, ExternalLink, 
  Eye, EyeOff, Loader2, CheckCircle2, AlertCircle, Download, 
  FileSpreadsheet, Upload, Info, Heart, Bell, RotateCw, Search
} from 'lucide-react';
import { AiProviderLogo } from '../AiProviderLogo';
import SegmentedPolicyTabs, { tabSlideVariants, useTabDirection } from '../SegmentedPolicyTabs';
import ScrollFadeContainer from '../ScrollFadeContainer';
import SlateSelect from '../SlateSelect';
import AppleWheelPicker from '../AppleWheelPicker';
import HolidayManager from '../HolidayManager';
import ConsecutiveLimitControl from '../ConsecutiveLimitControl';
import { getShortform, getLeaveColor, SELECTABLE_LEAVE_PALETTE } from '../../utils/colorUtils';
import { deriveShortCode } from '../../services/leaveConfigService';
import { getSpecialBenefitIcon, BENEFIT_ICON_PRESETS } from '../../utils/specialBenefitUtils';
import { 
  AVAILABLE_MODELS, 
  AI_PROVIDERS,
  OPENSOURCE_PRESETS,
  detectProviderFromKey,
  getStoredAiProvider,
  setStoredAiProvider,
  getStoredCustomBaseUrl,
  setStoredCustomBaseUrl,
  getCachedProviderModels,
  clearCachedProviderModels,
  fetchAvailableModels,
  testAiConnection,
  getStoredGeminiApiKey, 
  setStoredGeminiApiKey, 
  getStoredGeminiModel, 
  setStoredGeminiModel, 
  queryGeminiAssistant,
  LEGACY_CLOUD_AI_ENABLED,
  UNIFIED_AI_MODEL,
  UNIFIED_AI_MODEL_LABEL
} from '../../services/aiAssistantService';
import { exportUserDataToJson, exportUserDataToCsv, importUserDataFromJson } from '../../utils/dataMigration';
import { fetchBookedLeaves, fetchLeavePlans } from '../../services/leaveService';
import { 
  getExistingPushSubscription, 
  subscribeUserToPush, 
  unsubscribeUserFromPush, 
  triggerTestWebPush 
} from '../../utils/notificationService';

export default function MobileSettingsSheet({
  onClose,
  onBack,
  initialTab = 'quotas',
  leaveConfigs = [],
  quotas = {},
  leaveNames = {},
  leaveColors = {},
  wfhPromptHour = '12',
  setWfhPromptHour,
  attendanceCatchupMode = 'multi_day',
  setAttendanceCatchupMode,
  currentHolidays = [],
  selectedYear = null,
  currentCalendarYear = new Date().getFullYear(),
  currentUser = null,
  userName = '',
  companyName = '',
  onSaveSettings,
  onRefreshData
}) {
  const [mobileSettingsTab, setMobileSettingsTab] = useState(initialTab);
  const [mobileLeaveConfigs, setMobileLeaveConfigs] = useState(() => leaveConfigs);
  const [mobileFormQuotas, setMobileFormQuotas] = useState(() => ({ ...quotas }));
  const [mobileFormNames, setMobileFormNames] = useState(() => ({ ...leaveNames }));
  const [mobileFormColors, setMobileFormColors] = useState(() => ({ ...leaveColors }));
  const [mobileQuotasTierTab, setMobileQuotasTierTab] = useState('annual');
  const settingsTabDir = useTabDirection(mobileSettingsTab, ['quotas', 'ai', 'holidays', 'backup']);
  const quotasTierDir = useTabDirection(mobileQuotasTierTab, ['annual', 'remote', 'special']);
  const [editingMobileSpecialId, setEditingMobileSpecialId] = useState(null);
  
  // Custom category addition
  const [showMobileAddAnnual, setShowMobileAddAnnual] = useState(false);
  const [mobileNewAnnualName, setMobileNewAnnualName] = useState('');
  const [showMobileAddSpecial, setShowMobileAddSpecial] = useState(false);
  const [mobileNewSpecialName, setMobileNewSpecialName] = useState('');
  const [mobileNewSpecialQuota, setMobileNewSpecialQuota] = useState('1');
  const [mobileNewSpecialCadence, setMobileNewSpecialCadence] = useState('month');
  const [mobileNewSpecialColor, setMobileNewSpecialColor] = useState('pink');
  const [mobileNewSpecialIcon, setMobileNewSpecialIcon] = useState('heart');

  // AI & Backup state
  const [mobileToast, setMobileToast] = useState('');
  const [mobileAiProvider, setMobileAiProvider] = useState(() => getStoredAiProvider());
  const [mobileCustomBaseUrl, setMobileCustomBaseUrl] = useState(() => getStoredCustomBaseUrl());
  const [mobileGeminiKey, setMobileGeminiKey] = useState(() => getStoredGeminiApiKey());
  const [mobileSelectedModel, setMobileSelectedModel] = useState(() => (getStoredGeminiApiKey() ? getStoredGeminiModel() : ''));
  const [mobileDynamicModels, setMobileDynamicModels] = useState(() => {
    const key = getStoredGeminiApiKey();
    if (!key) return [];
    const p = getStoredAiProvider();
    return getCachedProviderModels(p) || [];
  });
  const [mobileModelsSource, setMobileModelsSource] = useState(() => (getStoredGeminiApiKey() && getCachedProviderModels(getStoredAiProvider()) ? 'live' : 'none'));
  const [mobileLoadingModels, setMobileLoadingModels] = useState(false);
  const [mobileModelsFetchError, setMobileModelsFetchError] = useState('');
  const [mobileModelSearch, setMobileModelSearch] = useState('');
  const [mobileShowKeyPlain, setMobileShowKeyPlain] = useState(false);
  const [mobileTestingGemini, setMobileTestingGemini] = useState(false);
  const [mobileTestGeminiResult, setMobileTestGeminiResult] = useState(null);

  const mobileHasActiveKey = Boolean(mobileGeminiKey.trim() || (mobileAiProvider === 'opensource' && mobileCustomBaseUrl.includes('localhost')));

  const loadMobileModelsForProvider = async (prov, key, base) => {
    const trimmed = (key || '').trim();
    if (!trimmed && !(prov === 'opensource' && base && base.includes('localhost'))) {
      setMobileDynamicModels([]);
      setMobileModelsSource('none');
      setMobileModelsFetchError('');
      setMobileSelectedModel('');
      return;
    }
    setMobileLoadingModels(true);
    setMobileModelsFetchError('');
    const result = await fetchAvailableModels({ provider: prov, apiKey: trimmed, baseUrl: base });
    setMobileDynamicModels(result.models);
    setMobileModelsSource(result.source);
    if (result.error) setMobileModelsFetchError(result.error);
    if (result.models.length > 0 && !result.models.some((m) => m.id === mobileSelectedModel)) {
      setMobileSelectedModel(result.models[0].id);
    } else if (result.models.length === 0) {
      setMobileSelectedModel('');
    }
    setMobileLoadingModels(false);
  };

  useEffect(() => {
    if (mobileSettingsTab !== 'ai') return;
    if (!mobileHasActiveKey) {
      setMobileDynamicModels([]);
      setMobileModelsSource('none');
      setMobileModelsFetchError('');
      return;
    }
    const timer = setTimeout(() => {
      loadMobileModelsForProvider(mobileAiProvider, mobileGeminiKey, mobileCustomBaseUrl);
    }, 350);
    return () => clearTimeout(timer);
  }, [mobileSettingsTab, mobileAiProvider, mobileGeminiKey, mobileCustomBaseUrl]);

  const handleMobileApiKeyChange = (val) => {
    setMobileGeminiKey(val);
    setMobileTestGeminiResult(null);
    if (!val.trim()) {
      setMobileDynamicModels([]);
      setMobileModelsSource('none');
      setMobileModelsFetchError('');
      setMobileSelectedModel('');
      setMobileModelSearch('');
      clearCachedProviderModels();
      return;
    }
    const detected = detectProviderFromKey(val);
    if (detected && (detected.confident || (mobileAiProvider === 'gemini' && val.trim().startsWith('sk-')))) {
      if (detected.provider !== mobileAiProvider) {
        setMobileAiProvider(detected.provider);
        setMobileSelectedModel('');
      }
      if (detected.baseUrl) {
        setMobileCustomBaseUrl(detected.baseUrl);
      }
    }
  };

  const handleMobileProviderSelect = (prov) => {
    setMobileAiProvider(prov);
    setMobileTestGeminiResult(null);
    setMobileModelSearch('');
    setMobileModelsFetchError('');
    if (!mobileGeminiKey.trim() && !(prov === 'opensource' && mobileCustomBaseUrl.includes('localhost'))) {
      setMobileDynamicModels([]);
      setMobileModelsSource('none');
      setMobileSelectedModel('');
      return;
    }
    const cached = getCachedProviderModels(prov) || [];
    setMobileDynamicModels(cached);
    setMobileModelsSource(cached.length > 0 ? 'live' : 'none');
    setMobileSelectedModel(cached[0]?.id || '');
  };
  const [isExportingMobile, setIsExportingMobile] = useState(false);
  const [isExportingCsvMobile, setIsExportingCsvMobile] = useState(false);
  const [isImportingMobile, setIsImportingMobile] = useState(false);
  const [editingAnnualId, setEditingAnnualId] = useState(null);
  const [editingWfh, setEditingWfh] = useState(false);
  const [mobileSaveSuccess, setMobileSaveSuccess] = useState(false);
  const [mobileHolidaysStagingState, setMobileHolidaysStagingState] = useState({
    isStaging: false,
    stagedCount: 0,
    confirmStaging: null,
    discardStaging: null
  });

  // Web Push State (Dual-Surface Parity)
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushLoading, setPushLoading] = useState(false);
  const [testPushStatus, setTestPushStatus] = useState('');

  useEffect(() => {
    getExistingPushSubscription()
      .then(sub => setPushSubscribed(Boolean(sub)))
      .catch(() => {});
  }, []);

  const initialWfhPromptHourRef = useRef(wfhPromptHour);
  const initialCatchupModeRef = useRef(attendanceCatchupMode);

  const isMobileDirty = useMemo(() => {
    if (String(wfhPromptHour) !== String(initialWfhPromptHourRef.current)) return true;
    if (attendanceCatchupMode !== initialCatchupModeRef.current) return true;
    if (JSON.stringify(mobileFormQuotas) !== JSON.stringify(quotas)) return true;
    if (JSON.stringify(mobileFormNames) !== JSON.stringify(leaveNames)) return true;
    if (JSON.stringify(mobileFormColors) !== JSON.stringify(leaveColors)) return true;
    if (JSON.stringify(mobileLeaveConfigs) !== JSON.stringify(leaveConfigs)) return true;
    return false;
  }, [wfhPromptHour, attendanceCatchupMode, mobileFormQuotas, quotas, mobileFormNames, leaveNames, mobileFormColors, leaveColors, mobileLeaveConfigs, leaveConfigs]);

  const mobileAnnualConfigs = (mobileLeaveConfigs || []).filter(c => c.tier === 'annual');
  const mobileSpecialConfigs = (mobileLeaveConfigs || []).filter(c => c.tier === 'special');
  const mobileWfhConfig = (mobileLeaveConfigs || []).find(c => c.id === 'wfh') || {
    id: 'wfh',
    name: leaveNames.wfh || 'Work From Home',
    quota: quotas.wfh ?? 10,
    color: leaveColors.wfh || 'cyan',
    enabled: true
  };

  const handleMobileTestGeminiKey = async () => {
    if (!mobileHasActiveKey) {
      setMobileTestGeminiResult({ success: false, msg: 'Please enter an API Key first.' });
      return;
    }
    setMobileTestingGemini(true);
    setMobileTestGeminiResult(null);
    try {
      const res = await testAiConnection({
        provider: mobileAiProvider,
        apiKey: mobileGeminiKey.trim(),
        model: mobileSelectedModel,
        baseUrl: mobileCustomBaseUrl.trim(),
      });
      if (res.models?.length > 0) {
        setMobileDynamicModels(res.models);
        setMobileModelsSource('live');
        setMobileModelsFetchError('');
      }
      if (res.modelUsed) {
        setMobileSelectedModel(res.modelUsed);
      }
      setMobileTestGeminiResult({
        success: true,
        msg: res.fallbackFrom
          ? `Connected using ${res.modelUsed} (${res.fallbackFrom} unavailable, ${res.latencyMs}ms)`
          : `Connected using ${res.modelUsed} (${res.latencyMs}ms)`,
      });
    } catch (err) {
      setMobileTestGeminiResult({ success: false, msg: err.message || 'Check your key and model.' });
    } finally {
      setMobileTestingGemini(false);
    }
  };

  const updateMobileConfig = (id, updates) => {
    setMobileLeaveConfigs(prev => (prev || []).map(c => {
      if (c.id !== id) return c;
      const next = { ...c, ...updates };
      if (updates.constraints) {
        next.constraints = { ...c.constraints, ...updates.constraints };
      }
      return next;
    }));

    if (['pl', 'el', 'rh', 'wfh'].includes(id)) {
      if (updates.quota !== undefined) {
        setMobileFormQuotas(prev => ({ ...prev, [id]: updates.quota }));
      }
      if (updates.name !== undefined) {
        setMobileFormNames(prev => ({ ...prev, [id]: updates.name }));
      }
      if (updates.color !== undefined) {
        setMobileFormColors(prev => ({ ...prev, [id]: updates.color }));
      }
    }
  };

  const removeMobileConfig = (id) => {
    setMobileLeaveConfigs(prev => (prev || []).filter(c => c.id !== id));
    if (editingMobileSpecialId === id) setEditingMobileSpecialId(null);
  };

  const handleMobileAddAnnual = () => {
    if (!mobileNewAnnualName.trim()) return;
    const nameTrim = mobileNewAnnualName.trim();
    const shortCode = deriveShortCode(nameTrim);
    const newId = `annual_${Date.now()}`;
    const newConf = {
      id: newId,
      name: nameTrim,
      shortCode,
      color: 'indigo',
      quota: 5,
      enabled: true,
      tier: 'annual',
      deductsFromAnnual: true,
      cadence: 'year',
      constraints: { maxConsecutive: 5, requiresNote: false }
    };
    setMobileLeaveConfigs(prev => [...(prev || []), newConf]);
    setMobileNewAnnualName('');
    setShowMobileAddAnnual(false);
  };

  const handleMobileAddSpecial = () => {
    if (!mobileNewSpecialName.trim()) return;
    const nameTrim = mobileNewSpecialName.trim();
    const shortCode = deriveShortCode(nameTrim);
    const quota = Math.max(1, parseInt(mobileNewSpecialQuota, 10) || 1);
    const newId = `special_${Date.now()}`;
    const newConf = {
      id: newId,
      name: nameTrim,
      shortCode,
      color: mobileNewSpecialColor || 'pink',
      quota,
      cadence: mobileNewSpecialCadence || 'month',
      icon: mobileNewSpecialIcon || 'heart',
      enabled: true,
      tier: 'special',
      deductsFromAnnual: false,
      constraints: { maxConsecutive: 3, requiresNote: false }
    };
    setMobileLeaveConfigs(prev => [...(prev || []), newConf]);
    setMobileNewSpecialName('');
    setShowMobileAddSpecial(false);
  };

  return (
    <motion.div 
      key="mobile-settings" 
      initial={{ opacity: 0, y: 12 }} 
      animate={{ opacity: 1, y: 0 }} 
      exit={{ opacity: 0, y: 12 }} 
      transition={{ duration: 0.2, ease: [0.32, 0.72, 0, 1] }} 
      style={{ transformOrigin: 'bottom center' }}
      className="flex flex-col h-[min(72dvh,calc(100dvh-2.5rem-env(safe-area-inset-bottom,0px)))] min-h-0 overflow-hidden origin-bottom"
    >
      {/* Pinned Header */}
      <div className="flex items-center justify-between px-4 pt-1 pb-2 border-b border-border flex-shrink-0">
        <button 
          onClick={onBack} 
          className="w-8 h-8 rounded-full bg-muted/60 hover:bg-muted text-muted-foreground hover:text-foreground flex items-center justify-center transition-colors flex-shrink-0 cursor-pointer"
          title="Back to menu"
        >
          <ChevronLeft size={18} />
        </button>
        <div className="flex-1 min-w-0 flex items-center justify-center gap-1.5 px-2">
          <span className="text-xs font-black uppercase tracking-wider text-foreground font-mono truncate">App Settings</span>
          <span
            data-testid="mobile-app-version"
            className="text-[9px] font-bold font-mono px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground border border-border/60 flex-shrink-0"
          >
            v{typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.9.4'}
          </span>
        </div>
        <button 
          onClick={onClose} 
          className="w-8 h-8 rounded-full bg-muted/60 hover:bg-muted text-muted-foreground hover:text-foreground flex items-center justify-center transition-colors flex-shrink-0 cursor-pointer"
          title="Close"
        >
          <X size={16} />
        </button>
      </div>

      {/* Pinned Tab Switcher */}
      <div className="px-4 pt-2.5 pb-1 flex-shrink-0">
        <SegmentedPolicyTabs
          tabs={[
            { id: 'quotas', label: 'Quotas', icon: SlidersHorizontal },
            ...(LEGACY_CLOUD_AI_ENABLED ? [{ id: 'ai', label: 'AI Integration', icon: Sparkles }] : []),
            { id: 'holidays', label: 'Public Holidays', icon: Clock },
            { id: 'backup', label: 'Data & Alerts', icon: FileText }
          ]}
          activeTab={mobileSettingsTab}
          onChange={setMobileSettingsTab}
          layoutId="mobile-settings-tab-pill"
          size="sm"
        />
      </div>

      {/* Scrollable Tab Content Body */}
      <ScrollFadeContainer
        disabled={mobileSettingsTab === 'holidays'}
        className={`flex-1 min-h-0 ${mobileSettingsTab === 'holidays' ? 'overflow-hidden py-1.5 pb-2.5' : 'overflow-y-auto overflow-x-hidden py-2.5 pb-6'} px-4 flex flex-col gap-3 no-scrollbar overscroll-contain`}
      >
        <AnimatePresence mode="wait" custom={settingsTabDir} initial={false}>
          {mobileSettingsTab === 'quotas' && (
            <motion.div
              key="tab-quotas"
              custom={settingsTabDir}
              variants={tabSlideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              className="flex flex-col gap-3"
            >
              {/* Policy Tier Selector */}
              <SegmentedPolicyTabs
                tabs={[
                  { 
                    id: 'annual', 
                    label: 'Annual Bank', 
                    shortLabel: 'Annual',
                    testId: 'mobile-quotas-tab-annual',
                    count: mobileAnnualConfigs.length 
                  },
                  { 
                    id: 'remote', 
                    label: 'Remote / WFH', 
                    shortLabel: 'Remote',
                    testId: 'mobile-quotas-tab-remote'
                  },
                  { 
                    id: 'special', 
                    label: 'Special Benefits', 
                    shortLabel: 'Special',
                    testId: 'mobile-quotas-tab-special',
                    count: mobileSpecialConfigs.filter(c => c.enabled !== false).length 
                  }
                ]}
                activeTab={mobileQuotasTierTab}
                onChange={setMobileQuotasTierTab}
                layoutId="mobile-quotas-tier-pill"
                size="xs"
              />

              {/* Tier Viewport */}
              <AnimatePresence mode="wait" custom={quotasTierDir} initial={false}>
                {/* TIER 1: ANNUAL LEAVE BANK */}
                {mobileQuotasTierTab === 'annual' && (
                  <motion.div
                    key="tier-annual"
                    custom={quotasTierDir}
                    variants={tabSlideVariants}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    data-capability="annual-policy-edit"
                    className="flex flex-col gap-3"
                  >
                    {/* Dynamic Annual Categories List */}
                    <div className="grid grid-cols-1 gap-2.5">
                      {mobileAnnualConfigs.map(c => (
                        <AppleWheelPicker
                          key={c.id}
                          collapsible={true}
                          isExpanded={editingAnnualId === c.id}
                          onToggleExpand={() => setEditingAnnualId(prev => prev === c.id ? null : c.id)}
                          dimmed={editingAnnualId !== null && editingAnnualId !== c.id}
                          code={c.shortCode || getShortform(c.name, c.id)}
                          label={c.name}
                          value={c.quota}
                          onChange={(val) => updateMobileConfig(c.id, { quota: val })}
                          min={0}
                          max={60}
                          customName={c.name}
                          onCustomNameChange={(val) => updateMobileConfig(c.id, { name: val, shortCode: deriveShortCode(val) })}
                          color={c.color || 'blue'}
                          onColorChange={(val) => updateMobileConfig(c.id, { color: val })}
                          onRemove={mobileAnnualConfigs.length > 1 && !['pl', 'el', 'rh'].includes(c.id) ? () => removeMobileConfig(c.id) : null}
                          maxConsecutive={c.constraints?.maxConsecutive}
                          onMaxConsecutiveChange={(val) => updateMobileConfig(c.id, { constraints: { ...(c.constraints || {}), maxConsecutive: val } })}
                          requiresNote={Boolean(c.constraints?.requiresNote)}
                          onRequiresNoteChange={(val) => updateMobileConfig(c.id, { constraints: { ...(c.constraints || {}), requiresNote: val } })}
                        />
                      ))}
                    </div>

                    {/* Add Custom Annual Category */}
                    <div className={`pt-2 pb-4 transition-opacity duration-200 ${editingAnnualId !== null ? 'opacity-40 pointer-events-none select-none' : ''}`}>
                      {showMobileAddAnnual ? (
                        <div className="p-3 bg-card border border-border rounded-xl flex flex-col gap-2 shadow-lg">
                          <span className="text-[11px] font-bold text-foreground font-mono">New Annual Leave Category</span>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              placeholder="e.g. Sabbatical, Floating"
                              value={mobileNewAnnualName}
                              onChange={(e) => setMobileNewAnnualName(e.target.value)}
                              className="flex-1 bg-muted/40 border border-border rounded-lg px-2.5 py-1.5 text-xs font-bold text-foreground focus:outline-none"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={handleMobileAddAnnual}
                              className="px-3 py-1.5 bg-primary text-primary-foreground text-xs font-bold rounded-lg cursor-pointer active:scale-95 transition-all"
                            >
                              Add
                            </button>
                            <button
                              type="button"
                              onClick={() => setShowMobileAddAnnual(false)}
                              className="px-2.5 py-1.5 bg-muted text-muted-foreground hover:text-foreground text-xs font-bold rounded-lg cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={editingAnnualId !== null}
                          data-capability="add-annual-category"
                          onClick={() => setShowMobileAddAnnual(true)}
                          className="w-full py-2.5 bg-card/90 backdrop-blur-xs border border-dashed border-border/80 hover:border-foreground/40 rounded-xl flex items-center justify-center gap-1.5 text-xs font-bold text-muted-foreground hover:text-foreground transition-all cursor-pointer active:scale-98 shadow-xs"
                        >
                          <Plus size={14} /> Add Custom Annual Category
                        </button>
                      )}
                    </div>
                  </motion.div>
                )}

                {/* TIER 2: REMOTE / WFH */}
                {mobileQuotasTierTab === 'remote' && (
                  <motion.div
                    key="tier-remote"
                    custom={quotasTierDir}
                    variants={tabSlideVariants}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    data-capability="remote-policy-edit"
                    className="flex flex-col gap-3"
                  >
                    {/* WFH Enable Toggle */}
                    <div className={`flex items-center justify-between p-3 bg-muted/30 border border-border/60 rounded-2xl transition-opacity duration-200 ${editingWfh ? 'opacity-40 pointer-events-none select-none' : ''}`}>
                      <div className="flex flex-col">
                        <span className="text-xs font-bold text-foreground">Enable Remote / WFH</span>
                        <span className="text-[10px] text-muted-foreground font-medium">
                          Track monthly Work From Home
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => updateMobileConfig('wfh', { enabled: !mobileWfhConfig.enabled })}
                        className={`w-9 h-5 rounded-full transition-colors relative cursor-pointer ${
                          mobileWfhConfig.enabled !== false ? 'bg-cyan-500' : 'bg-muted border border-border'
                        }`}
                      >
                        <span className={`w-3.5 h-3.5 rounded-full bg-white absolute top-0.5 transition-all ${
                          mobileWfhConfig.enabled !== false ? 'left-4.5' : 'left-0.5'
                        }`} />
                      </button>
                    </div>

                    {mobileWfhConfig.enabled !== false && (
                      <div className="grid grid-cols-1 gap-2">
                        <AppleWheelPicker
                          code="WFH"
                          collapsible={true}
                          isExpanded={editingWfh}
                          onToggleExpand={() => setEditingWfh(prev => !prev)}
                          label="Monthly WFH"
                          value={mobileWfhConfig.quota ?? (parseInt(localStorage.getItem('quota_wfh') || '10', 10))}
                          onChange={(val) => updateMobileConfig('wfh', { quota: val })}
                          min={0}
                          max={31}
                          customName={mobileWfhConfig.name || (leaveNames.wfh || 'Work From Home')}
                          onCustomNameChange={(val) => updateMobileConfig('wfh', { name: val, shortCode: deriveShortCode(val) })}
                          color={mobileWfhConfig.color || leaveColors.wfh || 'cyan'}
                          onColorChange={(val) => updateMobileConfig('wfh', { color: val })}
                        />
                      </div>
                    )}

                    {/* Attendance Check-in Prompt Preference */}
                    <div className={`p-2.5 bg-muted/40 border border-border/80 rounded-xl flex justify-between items-center transition-opacity duration-200 ${editingWfh ? 'opacity-40 pointer-events-none select-none' : ''}`}>
                      <div className="flex flex-col min-w-0 pr-2">
                        <span className="text-xs font-bold text-foreground truncate">Check-in Prompt Time</span>
                        <span className="text-[10px] text-muted-foreground truncate">Daily WFH vs Office prompt</span>
                      </div>
                      <SlateSelect
                        label="Check-in Time"
                        wheel={true}
                        value={String(wfhPromptHour)}
                        onChange={(val) => {
                          setWfhPromptHour(val);
                          localStorage.setItem('wfh_prompt_hour', val);
                        }}
                        menuWidth="w-36"
                        options={[8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18].map(h => {
                          const period = h >= 12 ? 'PM' : 'AM';
                          const displayH = h > 12 ? h - 12 : (h === 0 ? 12 : h);
                          return { value: String(h), label: `${displayH}:00 ${period}` };
                        })}
                      />
                    </div>

                    {/* Attendance Catch-up Prompt Mode */}
                    <div className={`p-2.5 bg-muted/40 border border-border/80 rounded-xl flex justify-between items-center transition-opacity duration-200 ${editingWfh ? 'opacity-40 pointer-events-none select-none' : ''}`}>
                      <div className="flex flex-col min-w-0 pr-2">
                        <span className="text-xs font-bold text-foreground truncate">Catch-up Card Mode</span>
                        <span className="text-[10px] text-muted-foreground truncate">Multi-day stack or Today only</span>
                      </div>
                      <SlateSelect
                        label="Catch-up Mode"
                        value={attendanceCatchupMode}
                        onChange={(val) => {
                          setAttendanceCatchupMode(val);
                          localStorage.setItem('attendance_catchup_mode', val);
                        }}
                        menuWidth="w-44"
                        options={[
                          { value: 'multi_day', label: 'Multi-day Cards' },
                          { value: 'current_day', label: 'Today Only' }
                        ]}
                      />
                    </div>
                  </motion.div>
                )}

                {/* TIER 3: SPECIAL BENEFITS */}
                {mobileQuotasTierTab === 'special' && (
                  <motion.div
                    key="tier-special"
                    custom={quotasTierDir}
                    variants={tabSlideVariants}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    data-capability="special-benefits-edit"
                    className="flex flex-col gap-3"
                  >
                    <div className="p-2.5 bg-pink-500/10 border border-pink-500/30 rounded-xl flex items-start gap-2 text-[11px] text-pink-600 dark:text-pink-400">
                      <Info size={14} className="flex-shrink-0 mt-0.5" />
                      <span>
                        <strong>Independent Balances:</strong> Special benefits do <strong>NOT</strong> deduct from your annual vacation bank.
                      </span>
                    </div>

                    <div className="flex flex-col gap-2">
                      {mobileSpecialConfigs.map((c) => {
                        const Icon = getSpecialBenefitIcon(c);
                        const isEditing = editingMobileSpecialId === c.id;
                        const colorTheme = getLeaveColor(c.color || 'pink');

                        return (
                          <div
                            key={c.id}
                            className={`p-3 rounded-xl border transition-all flex flex-col gap-2.5 ${
                              isEditing
                                ? 'bg-card border-primary/60 shadow-lg ring-1 ring-primary/20'
                                : editingMobileSpecialId !== null
                                  ? 'bg-card border-border/80 opacity-40 pointer-events-none select-none'
                                  : c.enabled !== false
                                    ? 'bg-card border-border/80 shadow-xs'
                                    : 'bg-muted/20 border-border/40 opacity-70'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                <div
                                  className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 transition-colors ${
                                    c.enabled !== false ? colorTheme.badge : 'bg-muted text-muted-foreground'
                                  }`}
                                  style={c.enabled !== false ? { color: colorTheme.hex } : undefined}
                                >
                                  <Icon size={15} />
                                </div>
                                <div className="flex flex-col min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span
                                      className="w-2 h-2 rounded-full flex-shrink-0"
                                      style={{ backgroundColor: colorTheme.hex }}
                                    />
                                    <span className="text-xs font-bold text-foreground truncate">
                                      {c.name}
                                    </span>
                                    <span className="text-[10px] font-mono text-muted-foreground font-medium">
                                      ({c.cadence === 'month' ? `${c.quota}d/mo` : c.cadence === 'year' ? `${c.quota}d/yr` : `${c.quota}d`})
                                    </span>
                                  </div>
                                  {c.subtitle && (
                                    <span className="text-[10px] text-muted-foreground truncate">
                                      {c.subtitle}
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center gap-2 flex-shrink-0">
                                {c.enabled !== false && !isEditing && (
                                  <div className="flex items-center gap-1 bg-muted/60 p-0.5 rounded-lg border border-border/60">
                                    <button
                                      type="button"
                                      onClick={() => updateMobileConfig(c.id, { quota: Math.max(1, (parseInt(c.quota, 10) || 1) - 1) })}
                                      className="w-5 h-5 rounded bg-card hover:bg-muted text-foreground flex items-center justify-center text-xs font-bold font-mono transition-colors cursor-pointer"
                                    >
                                      -
                                    </button>
                                    <input
                                      type="number"
                                      min={1}
                                      max={90}
                                      value={c.quota ?? ''}
                                      onChange={(e) => {
                                        const val = e.target.value === '' ? '' : Math.max(1, parseInt(e.target.value, 10));
                                        updateMobileConfig(c.id, { quota: val });
                                      }}
                                      onBlur={() => {
                                        if (!c.quota || c.quota < 1) updateMobileConfig(c.id, { quota: 1 });
                                      }}
                                      className="w-7 text-center text-xs font-bold font-mono bg-transparent text-foreground focus:outline-none"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => updateMobileConfig(c.id, { quota: (parseInt(c.quota, 10) || 1) + 1 })}
                                      className="w-5 h-5 rounded bg-card hover:bg-muted text-foreground flex items-center justify-center text-xs font-bold font-mono transition-colors cursor-pointer"
                                    >
                                      +
                                    </button>
                                  </div>
                                )}

                                {/* Enable Toggle Checkbox */}
                                <button
                                  type="button"
                                  role="checkbox"
                                  aria-checked={c.enabled !== false}
                                  onClick={() => updateMobileConfig(c.id, { enabled: c.enabled === false ? true : false })}
                                  className={`w-5 h-5 rounded-md border flex items-center justify-center transition-all cursor-pointer ${
                                    c.enabled !== false
                                      ? 'bg-pink-500 border-pink-500 text-white shadow-xs'
                                      : 'border-border bg-muted/40 text-transparent'
                                  }`}
                                  title={c.enabled !== false ? 'Enabled' : 'Disabled'}
                                >
                                  <Check size={12} strokeWidth={3} />
                                </button>

                                {/* Edit / Done Button */}
                                <button
                                  type="button"
                                  onClick={() => setEditingMobileSpecialId(isEditing ? null : c.id)}
                                  className={`p-1.5 rounded-lg border text-xs font-bold transition-all cursor-pointer ${
                                    isEditing
                                      ? 'bg-primary text-primary-foreground border-primary'
                                      : 'bg-muted/60 hover:bg-muted text-muted-foreground hover:text-foreground border-border/60'
                                  }`}
                                  title={isEditing ? 'Done editing' : 'Edit details'}
                                >
                                  {isEditing ? <Check size={13} strokeWidth={3} /> : <Edit3 size={13} />}
                                </button>
                              </div>
                            </div>

                            {/* Inline Editor Drawer for Special Benefit */}
                            {isEditing && (
                              <motion.div
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: 'auto' }}
                                exit={{ opacity: 0, height: 0 }}
                                className="pt-2 border-t border-border flex flex-col gap-2.5"
                              >
                                <div>
                                  <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground font-mono block mb-1">
                                    Display Name
                                  </label>
                                  <input
                                    type="text"
                                    value={c.name}
                                    onChange={(e) => updateMobileConfig(c.id, { name: e.target.value, shortCode: deriveShortCode(e.target.value) })}
                                    className="w-full bg-muted/40 border border-border rounded-lg px-2.5 py-1.5 text-xs font-bold text-foreground focus:outline-none"
                                  />
                                </div>

                                <div className="grid grid-cols-2 gap-2">
                                  <div>
                                    <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground font-mono block mb-1">
                                      Cadence
                                    </label>
                                    <SlateSelect
                                      label="Cadence"
                                      value={c.cadence || 'month'}
                                      onChange={(val) => updateMobileConfig(c.id, { cadence: val })}
                                      className="w-full"
                                      menuWidth="w-44"
                                      options={[
                                        { value: 'month', label: 'Monthly Reset' },
                                        { value: 'year', label: 'Annual Reset' },
                                        { value: 'event', label: 'Per Incident / Event' }
                                      ]}
                                    />
                                  </div>

                                  <div>
                                    <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground font-mono block mb-1">
                                      Max Consecutive
                                    </label>
                                    <ConsecutiveLimitControl
                                      value={c.constraints?.maxConsecutive}
                                      onChange={(val) => updateMobileConfig(c.id, { constraints: { maxConsecutive: val } })}
                                      size="sm"
                                    />
                                  </div>
                                </div>

                                {/* Color and Icon Row */}
                                <div className="flex flex-col gap-1.5">
                                  <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground font-mono block">
                                    Color & Icon
                                  </label>
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5">
                                      {SELECTABLE_LEAVE_PALETTE.slice(0, 7).map((colorObj) => {
                                        const colorKey = colorObj.id;
                                        const theme = colorObj;
                                        const isSelected = (c.color || 'pink') === colorKey;
                                        return (
                                          <button
                                            key={colorKey}
                                            type="button"
                                            onClick={() => updateMobileConfig(c.id, { color: colorKey })}
                                            className={`w-6 h-6 rounded-full flex items-center justify-center transition-all cursor-pointer flex-shrink-0 ${
                                              isSelected ? 'ring-2 ring-inset ring-white' : 'opacity-85 hover:opacity-100'
                                            }`}
                                            style={{ backgroundColor: theme.hex }}
                                          >
                                            {isSelected && <Check size={11} className="text-white" strokeWidth={3} />}
                                          </button>
                                        );
                                      })}
                                    </div>

                                    <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5">
                                      {BENEFIT_ICON_PRESETS.slice(0, 5).map(({ id: iconKey, icon: IconComponent }) => {
                                        const isSelected = (c.icon || 'heart') === iconKey;
                                        return (
                                          <button
                                            key={iconKey}
                                            type="button"
                                            onClick={() => updateMobileConfig(c.id, { icon: iconKey })}
                                            className={`w-6 h-6 rounded-lg border flex items-center justify-center transition-all cursor-pointer ${
                                              isSelected
                                                ? 'bg-primary text-primary-foreground border-primary'
                                                : 'bg-muted/40 text-muted-foreground hover:text-foreground border-border/60'
                                            }`}
                                          >
                                            <IconComponent size={12} />
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>
                                </div>

                                {/* Delete Custom Benefit */}
                                {!c.isSystem && (
                                  <button
                                    type="button"
                                    onClick={() => removeMobileConfig(c.id)}
                                    className="w-full py-1.5 mt-1 bg-red-500/10 hover:bg-red-500/20 text-red-500 text-[11px] font-bold rounded-lg flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                  >
                                    <Trash2 size={12} /> Remove {c.name}
                                  </button>
                                )}
                              </motion.div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* Add Custom Special Benefit */}
                    <div className="pt-2 pb-4">
                      {showMobileAddSpecial ? (
                        <div className="p-3 bg-card border border-border rounded-xl flex flex-col gap-2.5 shadow-lg">
                          <span className="text-[11px] font-bold text-foreground font-mono">New Special Benefit Category</span>
                          
                          <input
                            type="text"
                            placeholder="e.g. Wellness Day, Pet Care, Study"
                            value={mobileNewSpecialName}
                            onChange={(e) => setMobileNewSpecialName(e.target.value)}
                            className="bg-muted/40 border border-border rounded-lg px-2.5 py-1.5 text-xs font-bold text-foreground focus:outline-none"
                            autoFocus
                          />

                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground font-mono block mb-1">
                                Allowance
                              </label>
                              <div className="flex items-center gap-1">
                                <input
                                  type="number"
                                  min={1}
                                  max={90}
                                  value={mobileNewSpecialQuota}
                                  onChange={(e) => setMobileNewSpecialQuota(e.target.value)}
                                  className="w-14 bg-muted/40 border border-border rounded-lg px-2 py-1 text-xs font-bold text-foreground focus:outline-none text-center"
                                />
                                <span className="text-[11px] font-mono text-muted-foreground">days</span>
                              </div>
                            </div>

                            <div>
                              <label className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground font-mono block mb-1">
                                Cadence
                              </label>
                              <select
                                value={mobileNewSpecialCadence}
                                onChange={(e) => setMobileNewSpecialCadence(e.target.value)}
                                className="w-full bg-muted/40 border border-border rounded-lg px-2 py-1 text-xs font-bold text-foreground focus:outline-none cursor-pointer"
                              >
                                <option value="month">Monthly</option>
                                <option value="year">Annual</option>
                                <option value="event">Per Incident</option>
                              </select>
                            </div>
                          </div>

                          <div className="flex gap-2 pt-1">
                            <button
                              type="button"
                              onClick={handleMobileAddSpecial}
                              className="flex-1 py-1.5 bg-primary text-primary-foreground text-xs font-bold rounded-lg cursor-pointer active:scale-95 transition-all"
                            >
                              Add Benefit
                            </button>
                            <button
                              type="button"
                              onClick={() => setShowMobileAddSpecial(false)}
                              className="px-3 py-1.5 bg-muted text-muted-foreground hover:text-foreground text-xs font-bold rounded-lg cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          data-capability="add-special-benefit"
                          onClick={() => setShowMobileAddSpecial(true)}
                          className="w-full py-2.5 bg-card/90 backdrop-blur-xs border border-dashed border-border/80 hover:border-foreground/40 rounded-xl flex items-center justify-center gap-1.5 text-xs font-bold text-muted-foreground hover:text-foreground transition-all cursor-pointer active:scale-98 shadow-xs"
                        >
                          <Plus size={14} /> Add Custom Special Benefit
                        </button>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}

          {/* TAB: CALENDAR AI */}
          {mobileSettingsTab === 'ai' && (
            <motion.div
              key="tab-ai"
              custom={settingsTabDir}
              variants={tabSlideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              data-capability="gemini-api-key-config"
              className="flex flex-col gap-3.5"
            >
              {!LEGACY_CLOUD_AI_ENABLED ? (
                <div className="bg-muted/40 border border-border/80 rounded-2xl p-4 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-card border border-border/70 flex items-center justify-center flex-shrink-0 shadow-md">
                        <Sparkles size={16} className="text-primary" />
                      </div>
                      <div className="min-w-0">
                        <h4 className="text-xs font-bold text-foreground leading-tight truncate">
                          {UNIFIED_AI_MODEL_LABEL}
                        </h4>
                        <p className="text-[10px] text-muted-foreground mt-0.5 truncate">
                          Shared backend model • No API key needed
                        </p>
                      </div>
                    </div>
                    <span className="text-[9px] font-mono font-bold uppercase px-2 py-0.5 rounded-full border flex-shrink-0 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20">
                      Active ✓
                    </span>
                  </div>
                  <div className="rounded-xl bg-card/70 border border-border/60 px-3 py-2 flex items-center justify-between text-[11px]">
                    <span className="text-muted-foreground">Model ID</span>
                    <span className="font-mono font-bold text-foreground">{UNIFIED_AI_MODEL}</span>
                  </div>
                </div>
              ) : (
              <>
              {/* Overview Banner */}
              <div className="bg-gradient-to-r from-blue-500/10 via-purple-500/10 to-pink-500/10 border border-blue-500/20 rounded-2xl p-3 flex items-center justify-between">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-card border border-border/70 flex items-center justify-center flex-shrink-0 shadow-md">
                    <AiProviderLogo provider={mobileAiProvider} size={17} />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-xs font-bold text-foreground leading-tight truncate">
                      BYOK • {AI_PROVIDERS[mobileAiProvider]?.name || 'AI Provider'}
                    </h4>
                    <p className="text-[10px] text-muted-foreground mt-0.5 truncate">
                      Private • Stored locally in browser
                    </p>
                  </div>
                </div>
                <span className={`text-[9px] font-mono font-bold uppercase px-2 py-0.5 rounded-full border flex-shrink-0 ${
                  (mobileGeminiKey.trim() || (mobileAiProvider === 'opensource' && mobileCustomBaseUrl.includes('localhost')))
                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20' 
                    : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
                }`}>
                  {(mobileGeminiKey.trim() || (mobileAiProvider === 'opensource' && mobileCustomBaseUrl.includes('localhost'))) ? 'Active ✓' : 'No Key'}
                </span>
              </div>

              {/* Provider & API Key Input */}
              <div className="bg-muted/40 border border-border/80 rounded-2xl p-3.5 flex flex-col gap-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-black uppercase tracking-wider text-muted-foreground font-mono flex items-center gap-1.5">
                    <Key size={13} className="text-primary" /> API Key
                  </label>
                  <a 
                    href={AI_PROVIDERS[mobileAiProvider]?.keyUrl || 'https://aistudio.google.com/app/apikey'} 
                    target="_blank" 
                    rel="noreferrer"
                    className="text-[10px] font-bold text-primary hover:underline flex items-center gap-1"
                  >
                    {mobileHasActiveKey ? 'Get key' : 'Get free Gemini key'} <ExternalLink size={10} />
                  </a>
                </div>

                <div className="relative flex items-center">
                  <div className="absolute left-2.5 flex items-center pointer-events-none">
                    {mobileHasActiveKey ? (
                      <AiProviderLogo provider={mobileAiProvider} size={14} />
                    ) : (
                      <Sparkles size={13} className="text-muted-foreground/60" />
                    )}
                  </div>
                  <input
                    type={mobileShowKeyPlain ? 'text' : 'password'}
                    value={mobileGeminiKey}
                    onChange={(e) => handleMobileApiKeyChange(e.target.value)}
                    placeholder="Paste any API key (Gemini, OpenAI, Anthropic, etc.)..."
                    className="w-full bg-card border border-border rounded-xl pl-8 pr-16 py-2 text-xs font-mono text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40 shadow-inner"
                  />
                  <div className="absolute right-1.5 flex items-center gap-0.5">
                    {mobileGeminiKey && (
                      <button
                        type="button"
                        onClick={() => handleMobileApiKeyChange('')}
                        title="Clear Key"
                        className="p-1 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                      >
                        <X size={13} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setMobileShowKeyPlain(!mobileShowKeyPlain)}
                      title={mobileShowKeyPlain ? "Hide Key" : "Show Key"}
                      className="p-1 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                    >
                      {mobileShowKeyPlain ? <EyeOff size={13} /> : <Eye size={13} />}
                    </button>
                  </div>
                </div>

                {(mobileAiProvider === 'openai' || mobileAiProvider === 'deepseek') && mobileGeminiKey.trim().startsWith('sk-') && !mobileGeminiKey.trim().startsWith('sk-proj-') && (
                  <div className="flex items-center justify-between text-[10px] text-muted-foreground px-0.5">
                    <span>Detected: <strong>{AI_PROVIDERS[mobileAiProvider]?.shortName}</strong></span>
                    <button
                      type="button"
                      onClick={() => handleMobileProviderSelect(mobileAiProvider === 'openai' ? 'deepseek' : 'openai')}
                      className="text-primary font-bold hover:underline cursor-pointer"
                    >
                      Switch to {mobileAiProvider === 'openai' ? 'DeepSeek' : 'OpenAI'}
                    </button>
                  </div>
                )}

                {mobileAiProvider === 'opensource' && (
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center gap-1 flex-wrap">
                      {OPENSOURCE_PRESETS.map((preset) => {
                        const isPresetActive = preset.baseUrl
                          ? mobileCustomBaseUrl === preset.baseUrl
                          : !OPENSOURCE_PRESETS.some((x) => x.baseUrl && x.baseUrl === mobileCustomBaseUrl);
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              if (preset.baseUrl) setMobileCustomBaseUrl(preset.baseUrl);
                            }}
                            className={`px-2 py-0.5 rounded-lg border text-[9px] font-mono font-bold cursor-pointer ${
                              isPresetActive
                                ? 'bg-primary/10 border-primary text-primary'
                                : 'bg-card border-border/70 text-muted-foreground'
                            }`}
                          >
                            {preset.name}
                          </button>
                        );
                      })}
                    </div>
                    <input
                      type="text"
                      value={mobileCustomBaseUrl}
                      onChange={(e) => setMobileCustomBaseUrl(e.target.value)}
                      placeholder="Base URL (e.g. https://openrouter.ai/api/v1)"
                      className="w-full bg-card border border-border rounded-xl px-3 py-1.5 text-[10px] font-mono text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40"
                    />
                  </div>
                )}

                <div className="flex items-center justify-between pt-0.5">
                  <button
                    type="button"
                    onClick={handleMobileTestGeminiKey}
                    disabled={mobileTestingGemini || !mobileHasActiveKey}
                    className="px-3 py-1.5 bg-card border border-border hover:bg-muted text-foreground disabled:opacity-40 font-bold text-xs rounded-xl flex items-center gap-1.5 transition-all shadow-xs cursor-pointer"
                  >
                    {mobileTestingGemini ? <Loader2 size={12} className="animate-spin text-primary" /> : <Sparkles size={12} className="text-primary" />}
                    {mobileTestingGemini ? 'Testing...' : 'Test Key'}
                  </button>
                  {!mobileGeminiKey.trim() && mobileAiProvider !== 'opensource' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileAiProvider('opensource');
                        setMobileCustomBaseUrl('http://localhost:11434/v1');
                      }}
                      className="text-[10px] font-bold text-primary hover:underline cursor-pointer"
                    >
                      Use Ollama / local URL
                    </button>
                  ) : (
                    <span className="text-[10px] text-muted-foreground">
                      Stored locally
                    </span>
                  )}
                </div>

                {mobileTestGeminiResult && (
                  <div className={`p-2.5 rounded-xl border text-[11px] flex gap-2 items-center ${
                    mobileTestGeminiResult.success ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400' : 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400'
                  }`}>
                    {mobileTestGeminiResult.success ? <CheckCircle2 size={14} className="flex-shrink-0" /> : <AlertCircle size={14} className="flex-shrink-0" />}
                    <span className="font-medium break-words">{mobileTestGeminiResult.msg}</span>
                  </div>
                )}
              </div>

              {/* Dynamic Model Selection — only shown when a key or local endpoint is active */}
              {mobileHasActiveKey && (
              <div className="bg-muted/40 border border-border/80 rounded-2xl p-3.5 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-col min-w-0">
                    <label className="text-xs font-bold text-foreground flex items-center gap-1.5">
                      <SlidersHorizontal size={13} className="text-primary" /> Active Model
                    </label>
                    <span className="text-[10px] text-muted-foreground truncate">
                      {mobileLoadingModels ? 'Fetching models...' : `${mobileDynamicModels.length} available`}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => loadMobileModelsForProvider(mobileAiProvider, mobileGeminiKey, mobileCustomBaseUrl)}
                    disabled={mobileLoadingModels}
                    className="p-1.5 rounded-lg bg-card border border-border text-muted-foreground hover:text-foreground cursor-pointer disabled:opacity-40 flex-shrink-0"
                  >
                    <RotateCw size={12} className={mobileLoadingModels ? 'animate-spin text-primary' : ''} />
                  </button>
                </div>

                {mobileModelsFetchError && (
                  <div className="text-[10px] text-red-600 dark:text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl px-2.5 py-1.5">
                    {mobileModelsFetchError}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-1.5">
                  {mobileDynamicModels.map((m) => {
                    const isSelected = mobileSelectedModel === m.id;
                    return (
                      <div
                        key={m.id}
                        onClick={() => setMobileSelectedModel(m.id)}
                        className={`p-2.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-2.5 ${
                          isSelected
                            ? 'bg-primary/10 border-primary shadow-xs ring-1 ring-primary/20'
                            : 'bg-card hover:bg-muted/60 border-border/70'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <div className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center flex-shrink-0 transition-colors ${
                            isSelected ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground/50'
                          }`}>
                            {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                          </div>
                          <AiProviderLogo provider={mobileAiProvider} size={13} className="flex-shrink-0 opacity-90" />
                          <span className="text-xs font-bold text-foreground truncate">
                            {m.name}
                          </span>
                        </div>
                        <span className="text-[10px] font-mono text-muted-foreground flex-shrink-0 truncate max-w-[130px]">
                          {m.id}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
              )}
              </>
              )}
            </motion.div>
          )}

          {/* TAB: PUBLIC HOLIDAYS */}
          {mobileSettingsTab === 'holidays' && (
            <motion.div
              key="tab-holidays"
              custom={settingsTabDir}
              variants={tabSlideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              className="h-full min-h-0 flex-1 flex flex-col overflow-hidden"
            >
              <HolidayManager 
                showTitle={false} 
                initialHolidays={currentHolidays}
                onStagingChange={setMobileHolidaysStagingState}
                selectedYear={selectedYear}
                currentCalendarYear={currentCalendarYear}
              />
            </motion.div>
          )}

          {/* TAB: BACKUPS */}
          {mobileSettingsTab === 'backup' && (
            <motion.div
              key="tab-backup"
              custom={settingsTabDir}
              variants={tabSlideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              className="flex flex-col gap-3.5"
            >
              {/* Export Account Data Section */}
              <div className="bg-muted/40 border border-border/80 rounded-2xl p-3.5 flex flex-col gap-2.5">
                <div>
                  <span className="text-[11px] font-black uppercase tracking-wider text-foreground block font-mono">EXPORT ACCOUNT DATA</span>
                  <p className="text-[11px] text-muted-foreground mt-0.5 leading-relaxed font-sans">
                    Export your PL/EL/RH leaves, WFH logs, and trip plans into JSON backup or CSV spreadsheets.
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    data-capability="export-json"
                    onClick={async () => {
                      setIsExportingMobile(true);
                      const res = await exportUserDataToJson(currentUser?.id);
                      setIsExportingMobile(false);
                      if (res.success) setMobileToast(`JSON Backup Exported! (${res.count} items)`);
                      else setMobileToast(`Export failed: ${res.error}`);
                      setTimeout(() => setMobileToast(''), 3000);
                    }}
                    disabled={isExportingMobile}
                    className="flex-1 py-2.5 bg-card border border-border text-foreground hover:bg-muted rounded-xl font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-all active:scale-95 cursor-pointer"
                  >
                    <Download size={14} className="text-foreground" /> {isExportingMobile ? 'Exporting...' : 'JSON Backup'}
                  </button>

                  <button
                    type="button"
                    data-capability="export-csv"
                    onClick={async () => {
                      setIsExportingCsvMobile(true);
                      const res = await exportUserDataToCsv(currentUser?.id);
                      setIsExportingCsvMobile(false);
                      if (res.success) setMobileToast(`CSV Exported! (${res.count} records)`);
                      else setMobileToast(`Export failed: ${res.error}`);
                      setTimeout(() => setMobileToast(''), 3000);
                    }}
                    disabled={isExportingCsvMobile}
                    className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-all active:scale-95 cursor-pointer"
                  >
                    <FileSpreadsheet size={14} /> {isExportingCsvMobile ? 'Exporting...' : 'CSV Report'}
                  </button>
                </div>
              </div>

              {/* Import / Restore Section */}
              <div className="bg-muted/40 border border-border/80 rounded-2xl p-3.5 flex flex-col gap-2.5">
                <div>
                  <span className="text-[11px] font-black uppercase tracking-wider text-foreground block font-mono">RESTORE BACKUP</span>
                  <p className="text-[11px] text-muted-foreground mt-0.5 leading-relaxed font-sans">
                    Upload an exported JSON backup to seamlessly restore your leaves and plans.
                  </p>
                </div>
                <label className="w-full py-2.5 bg-card border border-dashed border-border hover:border-foreground/40 text-foreground rounded-xl font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-all active:scale-95 cursor-pointer">
                  <Upload size={14} className="text-primary" /> {isImportingMobile ? 'Restoring...' : 'Upload JSON Backup File'}
                  <input 
                    type="file" 
                    accept=".json" 
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setIsImportingMobile(true);
                      const result = await importUserDataFromJson(file, currentUser?.id);
                      setIsImportingMobile(false);
                      if (result.success) {
                        setMobileToast(`Restored ${result.leavesCount} leaves & ${result.plansCount} plans!`);
                        if (onRefreshData) await onRefreshData();
                      } else {
                        setMobileToast(`Restore Failed: ${result.error}`);
                      }
                      e.target.value = '';
                      setTimeout(() => setMobileToast(''), 4000);
                    }} 
                    className="hidden" 
                    disabled={isImportingMobile} 
                  />
                </label>
              </div>

              {/* Web Push Background Notifications Card */}
              <div className="bg-muted/40 border border-border/80 rounded-2xl p-3.5 flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black uppercase tracking-wider text-foreground font-mono flex items-center gap-1.5">
                    <Bell size={13} className="text-purple-500" /> Web Push Alerts
                  </span>
                  <span className={`text-[9px] font-mono font-bold uppercase px-2 py-0.5 rounded-full border flex-shrink-0 ${
                    pushSubscribed 
                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20' 
                      : 'bg-muted text-muted-foreground border-border/80'
                  }`}>
                    {pushSubscribed ? 'Active ✓' : 'Inactive'}
                  </span>
                </div>
                <p className="text-[11px] text-muted-foreground leading-relaxed font-sans">
                  Receive attendance check-in reminders on your phone even when Leave Vault is completely closed.
                </p>
                {testPushStatus && (
                  <div className="text-[10px] font-mono text-purple-600 dark:text-purple-400 font-semibold px-2 py-1 bg-purple-500/10 rounded-lg border border-purple-500/20">
                    {testPushStatus}
                  </div>
                )}
                <div className="flex items-center gap-2 pt-0.5">
                  {pushSubscribed ? (
                    <>
                      <button
                        type="button"
                        onClick={async () => {
                          setTestPushStatus('Dispatching test push to phone...');
                          const res = await triggerTestWebPush(currentUser?.id);
                          if (res && res.success) {
                            setTestPushStatus('✅ Test push sent! Check notification shade.');
                          } else {
                            setTestPushStatus(res?.error || res?.message || 'Failed to dispatch test push');
                          }
                          setTimeout(() => setTestPushStatus(''), 5000);
                        }}
                        className="flex-1 py-2 bg-purple-500/10 hover:bg-purple-500/20 text-purple-600 dark:text-purple-400 border border-purple-500/20 rounded-xl text-xs font-bold transition-all text-center cursor-pointer"
                      >
                        Send Test Push
                      </button>
                      <button
                        type="button"
                        disabled={pushLoading}
                        onClick={async () => {
                          setPushLoading(true);
                          await unsubscribeUserFromPush();
                          setPushSubscribed(false);
                          setPushLoading(false);
                          setTestPushStatus('Web Push disabled.');
                          setTimeout(() => setTestPushStatus(''), 3000);
                        }}
                        className="px-3 py-2 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 border border-red-500/20 rounded-xl text-xs font-bold transition-all cursor-pointer"
                      >
                        Disable
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={pushLoading}
                      onClick={async () => {
                        setPushLoading(true);
                        setTestPushStatus('Requesting push permission...');
                        const res = await subscribeUserToPush(currentUser?.id);
                        if (res && res.success) {
                          setPushSubscribed(true);
                          setTestPushStatus('✅ Background Web Push enabled!');
                        } else {
                          setTestPushStatus(res?.reason || res?.error || 'Failed to enable push');
                        }
                        setPushLoading(false);
                        setTimeout(() => setTestPushStatus(''), 5000);
                      }}
                      className="w-full py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold shadow-md shadow-purple-600/20 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {pushLoading ? <Loader2 size={13} className="animate-spin" /> : <Bell size={13} />}
                      Enable Background Web Push
                    </button>
                  )}
                </div>
              </div>

              {/* AI & OCR Models */}
              <div className="bg-muted/30 border border-border/60 rounded-2xl p-3.5 flex flex-col gap-2">
                <span className="text-[11px] font-black uppercase tracking-wider text-foreground block">AI &amp; OCR Models</span>
                <div className="flex flex-col divide-y divide-border/50 text-[11px]">
                  <div className="flex items-center justify-between py-1.5">
                    <span className="text-muted-foreground">Assistant &amp; Parsing</span>
                    <span className="font-mono font-semibold text-foreground">{UNIFIED_AI_MODEL}</span>
                  </div>
                  <div className="flex items-center justify-between py-1.5">
                    <span className="text-muted-foreground">Image Sheet OCR</span>
                    <span className="font-mono font-semibold text-foreground">tesseract.js (Local)</span>
                  </div>
                </div>
              </div>

              {/* Legal & Compliance Links */}
              <div className="bg-muted/30 border border-border/60 rounded-2xl p-3.5 flex flex-col gap-2">
                <span className="text-[11px] font-black uppercase tracking-wider text-foreground block">Legal &amp; Compliance</span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <a
                    href="/privacy.html"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1.5 bg-card border border-border hover:bg-muted rounded-xl text-[11px] font-bold text-foreground transition-colors flex items-center gap-1"
                  >
                    Privacy <ExternalLink size={10} className="text-muted-foreground" />
                  </a>
                  <a
                    href="/terms.html"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1.5 bg-card border border-border hover:bg-muted rounded-xl text-[11px] font-bold text-foreground transition-colors flex items-center gap-1"
                  >
                    Terms <ExternalLink size={10} className="text-muted-foreground" />
                  </a>
                  <a
                    href="/cookies.html"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1.5 bg-card border border-border hover:bg-muted rounded-xl text-[11px] font-bold text-foreground transition-colors flex items-center gap-1"
                  >
                    Cookies <ExternalLink size={10} className="text-muted-foreground" />
                  </a>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Toast Message */}
        {mobileToast && (
          <div className="p-2 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-xs font-bold text-emerald-500 text-center animate-in fade-in duration-200">
            {mobileToast}
          </div>
        )}
      </ScrollFadeContainer>

      {/* Pinned Sticky Footer Action Buttons */}
      <div className="px-4 pt-2.5 pb-3.5 border-t border-border bg-card/95 backdrop-blur-md flex-shrink-0">
        {mobileSettingsTab === 'holidays' && mobileHolidaysStagingState.isStaging ? (
          <div className="flex gap-2">
            <button 
              type="button" 
              onClick={() => {
                if (mobileHolidaysStagingState.discardStaging) {
                  mobileHolidaysStagingState.discardStaging();
                }
              }} 
              className="px-4 py-2.5 bg-red-500/10 hover:bg-red-500/20 text-red-500 text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer active:scale-98 transition-all"
            >
              <X size={14} /> Discard
            </button>
            <button 
              type="button" 
              onClick={async () => {
                const commitFn = mobileHolidaysStagingState.confirmStaging || mobileHolidaysStagingState.saveStaging;
                if (commitFn) {
                  await commitFn();
                }
              }} 
              className="flex-1 py-2.5 bg-purple-600 hover:bg-purple-700 text-white text-xs font-black rounded-xl shadow-md shadow-purple-600/25 flex items-center justify-center gap-1.5 cursor-pointer active:scale-98 transition-all"
            >
              <Check size={14} strokeWidth={3} /> Save {mobileHolidaysStagingState.stagedCount ? `${mobileHolidaysStagingState.stagedCount} ` : ''}Holidays
            </button>
          </div>
        ) : (
          <div className="flex gap-2">
            <button 
              type="button" 
              onClick={onBack} 
              className={`flex-1 py-2.5 text-xs font-bold rounded-xl active:scale-98 transition-all cursor-pointer border ${
                isMobileDirty
                  ? 'bg-red-500/15 hover:bg-red-500/25 text-red-500 border-red-500/30'
                  : 'bg-muted hover:bg-muted/80 text-muted-foreground border-border/60'
              }`}
            >
              Cancel
            </button>
            <button 
              type="button" 
              disabled={mobileTestingGemini || (mobileSettingsTab === 'holidays' && mobileHolidaysStagingState.isUploading)}
              onClick={async () => {
                let finalModel = mobileSelectedModel;
                const keyChanged = mobileHasActiveKey && (
                  mobileGeminiKey.trim() !== getStoredGeminiApiKey() ||
                  mobileAiProvider !== getStoredAiProvider() ||
                  mobileCustomBaseUrl.trim() !== getStoredCustomBaseUrl()
                );

                if (keyChanged) {
                  setMobileTestingGemini(true);
                  setMobileTestGeminiResult(null);
                  try {
                    const res = await testAiConnection({
                      provider: mobileAiProvider,
                      apiKey: mobileGeminiKey.trim(),
                      model: mobileSelectedModel,
                      baseUrl: mobileCustomBaseUrl.trim(),
                    });
                    if (res.models?.length > 0) {
                      setMobileDynamicModels(res.models);
                      setMobileModelsSource('live');
                      setMobileModelsFetchError('');
                    }
                    if (res.modelUsed) {
                      finalModel = res.modelUsed;
                      setMobileSelectedModel(res.modelUsed);
                    }
                    setMobileTestGeminiResult({
                      success: true,
                      msg: res.fallbackFrom
                        ? `Connected using ${res.modelUsed} (${res.fallbackFrom} unavailable, ${res.latencyMs}ms)`
                        : `Connected using ${res.modelUsed} (${res.latencyMs}ms)`,
                    });
                  } catch (err) {
                    setMobileSettingsTab('ai');
                    setMobileTestGeminiResult({
                      success: false,
                      msg: err.message || 'API key test failed.',
                    });
                    setMobileTestingGemini(false);
                    return; // Keep sheet open on failure
                  }
                  setMobileTestingGemini(false);
                }

                setStoredAiProvider(mobileAiProvider);
                setStoredCustomBaseUrl(mobileCustomBaseUrl.trim());
                setStoredGeminiApiKey(mobileGeminiKey.trim());
                setStoredGeminiModel(finalModel);
                onSaveSettings({
                  name: userName,
                  companyName: companyName,
                  quotas: mobileFormQuotas,
                  names: mobileFormNames,
                  colors: mobileFormColors,
                  leaveConfigs: mobileLeaveConfigs,
                  wfhPromptHour: wfhPromptHour,
                  attendanceCatchupMode: attendanceCatchupMode
                });
                setMobileSaveSuccess(true);
                setTimeout(() => {
                  setMobileSaveSuccess(false);
                  onBack();
                }, 450);
              }} 
              className={`flex-1 py-2.5 text-xs font-black rounded-xl flex items-center justify-center gap-1.5 active:scale-98 disabled:opacity-80 transition-colors duration-200 cursor-pointer ${
                mobileSettingsTab === 'holidays' && mobileHolidaysStagingState.isUploading
                  ? 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/35 shadow-md shadow-purple-500/10'
                  : mobileSaveSuccess
                    ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/25'
                    : isMobileDirty
                      ? 'bg-primary text-primary-foreground shadow-md'
                      : 'bg-muted text-muted-foreground border border-border/70 opacity-70'
              }`}
            >
              {mobileSettingsTab === 'holidays' && mobileHolidaysStagingState.isUploading ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  <span>Scanning Document...</span>
                </>
              ) : mobileTestingGemini ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  <span>Testing Key...</span>
                </>
              ) : mobileSaveSuccess ? (
                <motion.span
                  key="saved-check"
                  initial={{ scale: 0.5, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 520, damping: 22 }}
                  className="inline-flex items-center gap-1.5"
                >
                  <Check size={14} strokeWidth={3} />
                  <span>Saved</span>
                </motion.span>
              ) : (
                <>
                  <Save size={14} />
                  <span>Save Settings</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </motion.div>
  );
}
