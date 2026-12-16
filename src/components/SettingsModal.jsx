import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Settings, X, Save, FileText, CheckCircle2, User, SlidersHorizontal, 
  LogIn, LogOut, Download, Upload, Table, AlertCircle, ShieldCheck, 
  RotateCw, Trash2, AlertTriangle, ChevronRight, Camera, Building2, 
  Globe, Image as ImageIcon, Clock, Sparkles, Key, ExternalLink, Eye, EyeOff, Loader2, Bell,
  Plus, ChevronDown, ChevronUp, Shield, Info, Check, Edit3, Heart, Moon, Umbrella, Baby, BookOpen, HandHeart, Activity, Search
} from 'lucide-react';
import { AiProviderLogo } from './AiProviderLogo';
import ScrollFadeContainer from './ScrollFadeContainer';
import AppleWheelPicker from './AppleWheelPicker';
import CompanyInput from './CompanyInput';
import HolidayManager from './HolidayManager';
import { getStoredHolidays } from '../data/holidays';
import { getCompanyLogoUrl } from '../utils/companyLogoUtils';
import { COLOR_PALETTE, SELECTABLE_LEAVE_PALETTE, getLeaveColor } from '../utils/colorUtils';
import { getSpecialBenefitIcon, BENEFIT_ICON_PRESETS } from '../utils/specialBenefitUtils';
import { SegmentedPolicyTabs, MorphingTabContent } from './SegmentedPolicyTabs';
import ConsecutiveLimitControl from './ConsecutiveLimitControl';
import { exportUserDataToJson, importUserDataFromJson, exportUserDataToCsv } from '../utils/dataMigration';
import { 
  subscribeUserToPush, 
  unsubscribeUserFromPush, 
  getExistingPushSubscription, 
  triggerTestWebPush 
} from '../utils/notificationService';
import { 
  getStoredGeminiApiKey, 
  setStoredGeminiApiKey, 
  hasGeminiApiKey, 
  queryGeminiAssistant,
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
  getStoredGeminiModel,
  setStoredGeminiModel,
  LEGACY_CLOUD_AI_ENABLED,
  UNIFIED_AI_MODEL,
  UNIFIED_AI_MODEL_LABEL
} from '../services/aiAssistantService';
import { buildInitialLeaveConfigs, deriveShortCode, DEFAULT_LEAVE_CONFIGS } from '../services/leaveConfigService';

const SettingsModal = ({ 
  isOpen, 
  onClose, 
  userName = 'User', 
  companyName: propCompanyName = '',
  avatarUrl: propAvatarUrl = '',
  quotas = { pl: 15, el: 10, rh: 1, wfh: 10 },
  leaveNames = { pl: 'Planned Leave', el: 'Emergency Leave', rh: 'Extra Leave', wfh: 'Work From Home' },
  leaveColors = { pl: 'blue', el: 'orange', rh: 'green', wfh: 'cyan' },
  leaveConfigs: propLeaveConfigs = null,
  wfhPromptHour: propWfhPromptHour = '12',
  attendanceCatchupMode: propCatchupMode = 'multi_day',
  onSaveSettings,
  currentUser = null,
  onOpenAuthModal,
  onResetData,
  onDeleteAccount,
  onSignOut,
  onImportSuccess,
  onReplayTutorial,
  leavesQuota,
  initialTab = 'profile',
  selectedYear = null,
  currentCalendarYear = new Date().getFullYear()
}) => {
  const [activeTab, setActiveTab] = useState(initialTab); // 'profile' | 'ai' | 'holidays' | 'quotas' | 'backup'
  const [name, setName] = useState(userName);
  const [companyName, setCompanyName] = useState(propCompanyName);
  const [avatarUrl, setAvatarUrl] = useState(propAvatarUrl);
  const [wfhPromptHour, setWfhPromptHour] = useState(propWfhPromptHour || localStorage.getItem('wfh_prompt_hour') || '12');
  const [attendanceCatchupMode, setAttendanceCatchupMode] = useState(propCatchupMode || localStorage.getItem('attendance_catchup_mode') || 'multi_day');

  useEffect(() => {
    if (isOpen && initialTab) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  const [currentQuotas, setCurrentQuotas] = useState({ ...quotas });
  const [currentNames, setCurrentNames] = useState({ ...leaveNames });
  const [currentColors, setCurrentColors] = useState({ ...leaveColors });
  const [currentConfigs, setCurrentConfigs] = useState(() => {
    return buildInitialLeaveConfigs({
      storedConfigs: propLeaveConfigs,
      legacyQuotas: quotas,
      legacyNames: leaveNames,
      legacyColors: leaveColors,
    });
  });
  const [quotasTierTab, setQuotasTierTab] = useState('annual'); // 'annual' | 'remote' | 'special'
  const [expandedConfigId, setExpandedConfigId] = useState(null);
  const [newAnnualCategoryName, setNewAnnualCategoryName] = useState('');
  const [newSpecialCategoryName, setNewSpecialCategoryName] = useState('');
  const [newSpecialQuota, setNewSpecialQuota] = useState('1');
  const [newSpecialCadence, setNewSpecialCadence] = useState('month');
  const [newSpecialSubtitle, setNewSpecialSubtitle] = useState('');
  const [newSpecialIcon, setNewSpecialIcon] = useState('heart');
  const [newSpecialColor, setNewSpecialColor] = useState('pink');
  const [editingSpecialId, setEditingSpecialId] = useState(null);
  const [showAddAnnualForm, setShowAddAnnualForm] = useState(false);
  const [showAddSpecialForm, setShowAddSpecialForm] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setCurrentConfigs(buildInitialLeaveConfigs({
        storedConfigs: propLeaveConfigs,
        legacyQuotas: quotas,
        legacyNames: leaveNames,
        legacyColors: leaveColors,
      }));
    }
  }, [isOpen, propLeaveConfigs, quotas, leaveNames, leaveColors]);

  // Mutator helpers for 3-tier configurations
  const updateConfig = (id, updates) => {
    setCurrentConfigs(prev => prev.map(c => {
      if (c.id !== id) return c;
      const next = { ...c, ...updates };
      if (updates.constraints) {
        next.constraints = { ...c.constraints, ...updates.constraints };
      }
      return next;
    }));
  };

  const removeConfig = (id) => {
    setCurrentConfigs(prev => prev.filter(c => c.id !== id));
  };

  const handleAddAnnualCategory = () => {
    if (!newAnnualCategoryName.trim()) return;
    const nameTrim = newAnnualCategoryName.trim();
    const id = 'annual_' + Date.now();
    const shortCode = deriveShortCode(nameTrim);
    const newConfig = {
      id,
      name: nameTrim,
      shortCode,
      tier: 'annual',
      color: 'indigo',
      quota: 5,
      cadence: 'year',
      deductsFromAnnual: true,
      enabled: true,
      isSystem: false,
      allowsHalfDay: true,
      constraints: {
        maxConsecutive: null,
        requiresNote: false,
        warningMessage: null,
      }
    };
    setCurrentConfigs(prev => [...prev, newConfig]);
    setNewAnnualCategoryName('');
    setShowAddAnnualForm(false);
  };

  const handleAddSpecialCategory = () => {
    if (!newSpecialCategoryName.trim()) return;
    const nameTrim = newSpecialCategoryName.trim();
    const id = 'special_' + Date.now();
    const shortCode = deriveShortCode(nameTrim);
    const newConfig = {
      id,
      name: nameTrim,
      shortCode,
      tier: 'special',
      color: newSpecialColor || 'pink',
      icon: newSpecialIcon || 'sparkles',
      quota: Math.max(1, parseInt(newSpecialQuota, 10) || 1),
      cadence: newSpecialCadence || 'month',
      subtitle: newSpecialSubtitle.trim() || 'Company benefit allowance',
      deductsFromAnnual: false,
      enabled: true,
      isSystem: false,
      allowsHalfDay: true,
      constraints: {
        maxConsecutive: null,
        requiresNote: false,
        warningMessage: null,
      }
    };
    setCurrentConfigs(prev => [...prev, newConfig]);
    setNewSpecialCategoryName('');
    setNewSpecialQuota('1');
    setNewSpecialSubtitle('');
    setNewSpecialIcon('heart');
    setShowAddSpecialForm(false);
  };

  // Multi-Provider AI State
  const [aiProvider, setAiProvider] = useState(() => getStoredAiProvider());
  const [customBaseUrl, setCustomBaseUrl] = useState(() => getStoredCustomBaseUrl());
  const [geminiKey, setGeminiKey] = useState(() => getStoredGeminiApiKey());
  const [selectedModel, setSelectedModel] = useState(() => (getStoredGeminiApiKey() ? getStoredGeminiModel() : ''));
  const [dynamicModels, setDynamicModels] = useState(() => {
    const key = getStoredGeminiApiKey();
    if (!key) return [];
    const p = getStoredAiProvider();
    return getCachedProviderModels(p) || [];
  });
  const [modelsSource, setModelsSource] = useState(() => (getStoredGeminiApiKey() && getCachedProviderModels(getStoredAiProvider()) ? 'live' : 'none'));
  const [loadingModels, setLoadingModels] = useState(false);
  const [modelsFetchError, setModelsFetchError] = useState('');
  const [modelSearchQuery, setModelSearchQuery] = useState('');
  const [showKeyPlain, setShowKeyPlain] = useState(false);
  const [testingGemini, setTestingGemini] = useState(false);
  const [testGeminiResult, setTestGeminiResult] = useState(null);

  const hasActiveKeyInput = Boolean(geminiKey.trim() || (aiProvider === 'opensource' && customBaseUrl.includes('localhost')));

  const loadModelsForProvider = async (prov, key, base) => {
    const trimmed = (key || '').trim();
    if (!trimmed && !(prov === 'opensource' && base && base.includes('localhost'))) {
      setDynamicModels([]);
      setModelsSource('none');
      setModelsFetchError('');
      setSelectedModel('');
      return;
    }
    setLoadingModels(true);
    setModelsFetchError('');
    const result = await fetchAvailableModels({ provider: prov, apiKey: trimmed, baseUrl: base });
    setDynamicModels(result.models);
    setModelsSource(result.source);
    if (result.error) setModelsFetchError(result.error);
    if (result.models.length > 0 && !result.models.some((m) => m.id === selectedModel)) {
      setSelectedModel(result.models[0].id);
    } else if (result.models.length === 0) {
      setSelectedModel('');
    }
    setLoadingModels(false);
  };

  useEffect(() => {
    if (!isOpen) return;
    if (!hasActiveKeyInput) {
      setDynamicModels([]);
      setModelsSource('none');
      setModelsFetchError('');
      return;
    }
    const timer = setTimeout(() => {
      loadModelsForProvider(aiProvider, geminiKey, customBaseUrl);
    }, 350);
    return () => clearTimeout(timer);
  }, [isOpen, aiProvider, geminiKey, customBaseUrl]);

  const handleApiKeyChange = (val) => {
    setGeminiKey(val);
    setTestGeminiResult(null);
    if (!val.trim()) {
      setDynamicModels([]);
      setModelsSource('none');
      setModelsFetchError('');
      setSelectedModel('');
      setModelSearchQuery('');
      clearCachedProviderModels();
      return;
    }
    const detected = detectProviderFromKey(val);
    if (detected && (detected.confident || (aiProvider === 'gemini' && val.trim().startsWith('sk-')))) {
      if (detected.provider !== aiProvider) {
        setAiProvider(detected.provider);
        setSelectedModel('');
      }
      if (detected.baseUrl) {
        setCustomBaseUrl(detected.baseUrl);
      }
    }
  };

  const handleProviderSelect = (prov) => {
    setAiProvider(prov);
    setTestGeminiResult(null);
    setModelSearchQuery('');
    setModelsFetchError('');
    if (!geminiKey.trim() && !(prov === 'opensource' && customBaseUrl.includes('localhost'))) {
      setDynamicModels([]);
      setModelsSource('none');
      setSelectedModel('');
      return;
    }
    const cached = getCachedProviderModels(prov) || [];
    setDynamicModels(cached);
    setModelsSource(cached.length > 0 ? 'live' : 'none');
    setSelectedModel(cached[0]?.id || '');
  };

  // Holidays Staging State (from HolidayManager)
  const [holidaysStagingState, setHolidaysStagingState] = useState({
    isStaging: false,
    stagedCount: 0,
    confirmStaging: null,
    discardStaging: null
  });

  // Web Push State
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushLoading, setPushLoading] = useState(false);
  const [testPushStatus, setTestPushStatus] = useState('');

  useEffect(() => {
    if (isOpen) {
      getExistingPushSubscription()
        .then(sub => setPushSubscribed(Boolean(sub)))
        .catch(() => {});
    }
  }, [isOpen]);

  const initialSerializedConfigs = JSON.stringify(
    propLeaveConfigs || buildInitialLeaveConfigs({ legacyQuotas: quotas, legacyNames: leaveNames, legacyColors: leaveColors })
  );

  const isDirty = (
    name.trim() !== (userName || '').trim() ||
    companyName.trim() !== (propCompanyName || '').trim() ||
    avatarUrl !== propAvatarUrl ||
    String(wfhPromptHour) !== String(propWfhPromptHour || '12') ||
    attendanceCatchupMode !== (propCatchupMode || 'multi_day') ||
    geminiKey.trim() !== getStoredGeminiApiKey() ||
    aiProvider !== getStoredAiProvider() ||
    customBaseUrl.trim() !== getStoredCustomBaseUrl() ||
    selectedModel !== getStoredGeminiModel() ||
    JSON.stringify(currentConfigs) !== initialSerializedConfigs
  );

  const handleDiscardChanges = () => {
    setName(userName || '');
    setCompanyName(propCompanyName || '');
    setAvatarUrl(propAvatarUrl || '');
    setWfhPromptHour(propWfhPromptHour || '12');
    setAttendanceCatchupMode(propCatchupMode || 'multi_day');
    setGeminiKey(getStoredGeminiApiKey());
    setAiProvider(getStoredAiProvider());
    setCustomBaseUrl(getStoredCustomBaseUrl());
    setSelectedModel(getStoredGeminiModel());
    setCurrentConfigs(buildInitialLeaveConfigs({
      storedConfigs: propLeaveConfigs,
      legacyQuotas: quotas,
      legacyNames: leaveNames,
      legacyColors: leaveColors,
    }));
  };

  const handleTestGeminiKey = async () => {
    if (!hasActiveKeyInput) {
      setTestGeminiResult({ success: false, msg: 'Please enter an API Key first.' });
      return;
    }
    setTestingGemini(true);
    setTestGeminiResult(null);
    try {
      const res = await testAiConnection({
        provider: aiProvider,
        apiKey: geminiKey.trim(),
        model: selectedModel,
        baseUrl: customBaseUrl.trim(),
      });
      if (res.models?.length > 0) {
        setDynamicModels(res.models);
        setModelsSource('live');
        setModelsFetchError('');
      }
      if (res.modelUsed) {
        setSelectedModel(res.modelUsed);
      }
      setTestGeminiResult({
        success: true,
        msg: res.fallbackFrom
          ? `Connected using ${res.modelUsed} (${res.fallbackFrom} unavailable, ${res.latencyMs}ms)`
          : `Connected using ${res.modelUsed} (${res.latencyMs}ms)`,
      });
    } catch (err) {
      setTestGeminiResult({ success: false, msg: err.message || 'Check your key and model.' });
    } finally {
      setTestingGemini(false);
    }
  };

  // Deletion & Reset Inline States
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteInputText, setDeleteInputText] = useState('');
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  // Backup Export/Import States
  const [isExporting, setIsExporting] = useState(false);
  const [isExportingCsv, setIsExportingCsv] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [backupStatusMsg, setBackupStatusMsg] = useState(null);

  const fileInputRef = useRef(null);

  // Google OAuth Avatar fallback
  const googleAvatar = currentUser?.user_metadata?.avatar_url || currentUser?.user_metadata?.picture || null;
  const effectiveAvatar = avatarUrl || googleAvatar || null;

  // Automagical Company Logo
  const companyLogoUrl = getCompanyLogoUrl(companyName);

  useEffect(() => {
    if (isOpen) {
      setName(userName);
      setCompanyName(propCompanyName);
      setAvatarUrl(propAvatarUrl);
      setWfhPromptHour(propWfhPromptHour || localStorage.getItem('wfh_prompt_hour') || '12');
      setAttendanceCatchupMode(propCatchupMode || localStorage.getItem('attendance_catchup_mode') || 'multi_day');
      setCurrentQuotas({ ...quotas });
      setCurrentNames({ ...leaveNames });
      setCurrentColors({ ...leaveColors });
      setShowDeleteConfirm(false);
      setShowResetConfirm(false);
      setBackupStatusMsg(null);
    }
  }, [isOpen, userName, propCompanyName, propAvatarUrl, propWfhPromptHour, propCatchupMode, JSON.stringify(quotas), JSON.stringify(leaveNames), JSON.stringify(leaveColors)]);

  if (!isOpen) return null;

  const initials = userName
    .split(' ')
    .map(n => n[0])
    .join('')
    .substring(0, 2)
    .toUpperCase() || 'LV';

  const isGoogle = currentUser?.app_metadata?.provider === 'google' || currentUser?.email?.includes('google');

  const handleAvatarUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (uploadEvent) => {
      setAvatarUrl(uploadEvent.target.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async () => {
    let finalModel = selectedModel;

    // Only test connection when the user actually changed the API key, provider, or custom endpoint
    const keyChanged = hasActiveKeyInput && (
      geminiKey.trim() !== getStoredGeminiApiKey() ||
      aiProvider !== getStoredAiProvider() ||
      customBaseUrl.trim() !== getStoredCustomBaseUrl()
    );

    if (keyChanged) {
      setTestingGemini(true);
      setTestGeminiResult(null);
      try {
        const res = await testAiConnection({
          provider: aiProvider,
          apiKey: geminiKey.trim(),
          model: selectedModel,
          baseUrl: customBaseUrl.trim(),
        });
        if (res.models?.length > 0) {
          setDynamicModels(res.models);
          setModelsSource('live');
          setModelsFetchError('');
        }
        if (res.modelUsed) {
          finalModel = res.modelUsed;
          setSelectedModel(res.modelUsed);
        }
        setTestGeminiResult({
          success: true,
          msg: res.fallbackFrom
            ? `Connected using ${res.modelUsed} (${res.fallbackFrom} unavailable, ${res.latencyMs}ms)`
            : `Connected using ${res.modelUsed} (${res.latencyMs}ms)`,
        });
      } catch (err) {
        setActiveTab('ai');
        setTestGeminiResult({
          success: false,
          msg: err.message || 'API key test failed.',
        });
        setTestingGemini(false);
        return; // Keep modal open on failure
      }
      setTestingGemini(false);
    }

    setStoredAiProvider(aiProvider);
    setStoredCustomBaseUrl(customBaseUrl.trim());
    setStoredGeminiApiKey(geminiKey.trim());
    setStoredGeminiModel(finalModel);
    localStorage.setItem('attendance_catchup_mode', attendanceCatchupMode);

    const updatedQuotas = {};
    const updatedNames = {};
    const updatedColors = {};
    currentConfigs.forEach(c => {
      updatedQuotas[c.id] = c.quota;
      updatedNames[c.id] = c.name;
      updatedColors[c.id] = c.color;
    });

    if (onSaveSettings) {
      onSaveSettings({
        name: name.trim() || 'User',
        companyName: companyName.trim(),
        companyLogoUrl: companyLogoUrl,
        avatarUrl: avatarUrl,
        quotas: updatedQuotas,
        names: updatedNames,
        colors: updatedColors,
        leaveConfigs: currentConfigs,
        wfhPromptHour: String(wfhPromptHour),
        attendanceCatchupMode: attendanceCatchupMode
      });
    }
    setSavedSuccess(true);
    setTimeout(() => {
      setSavedSuccess(false);
      onClose();
    }, 800);
  };

  // Backup Handlers
  const handleExportJson = async () => {
    setIsExporting(true);
    setBackupStatusMsg(null);
    const result = await exportUserDataToJson(leavesQuota || quotas, currentUser?.id);
    setIsExporting(false);
    if (result.success) {
      setBackupStatusMsg({ type: 'success', text: `Exported ${result.count} records to JSON backup!` });
    } else {
      setBackupStatusMsg({ type: 'error', text: `Export failed: ${result.error}` });
    }
  };

  const handleExportCsv = async () => {
    setIsExportingCsv(true);
    setBackupStatusMsg(null);
    const result = await exportUserDataToCsv(currentUser?.id);
    setIsExportingCsv(false);
    if (result.success) {
      setBackupStatusMsg({ type: 'success', text: `Exported ${result.count} records to CSV spreadsheet!` });
    } else {
      setBackupStatusMsg({ type: 'error', text: `CSV Export failed: ${result.error}` });
    }
  };

  const handleFileImport = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsImporting(true);
    setBackupStatusMsg(null);
    const result = await importUserDataFromJson(file, currentUser?.id);
    setIsImporting(false);

    if (result.success) {
      setBackupStatusMsg({ type: 'success', text: `Imported ${result.leavesCount} leaves and ${result.plansCount} plans!` });
      if (onImportSuccess) {
        await onImportSuccess(result.quotaSettings);
      }
    } else {
      setBackupStatusMsg({ type: 'error', text: `Import failed: ${result.error}` });
    }
    e.target.value = '';
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-3 md:p-6">
          {/* Backdrop */}
          <motion.div 
            initial={{ opacity: 0 }} 
            animate={{ opacity: 1 }} 
            exit={{ opacity: 0 }} 
            transition={{ duration: 0.2 }} 
            className="absolute inset-0 bg-black/80 backdrop-blur-lg" 
            onClick={onClose} 
          />

          {/* iPadOS Split View Container */}
          <motion.div 
            initial={{ opacity: 0, y: 20, scale: 0.96 }} 
            animate={{ opacity: 1, y: 0, scale: 1 }} 
            exit={{ opacity: 0, y: 15, scale: 0.96 }} 
            transition={{ type: 'spring', damping: 26, stiffness: 340 }} 
            className="relative bg-card/95 w-full max-w-5xl h-[88vh] max-h-[780px] mx-auto rounded-[32px] border border-border shadow-[0_30px_80px_rgba(0,0,0,0.95)] overflow-hidden z-10 flex flex-col md:flex-row"
          >
        
        {/* LEFT SIDEBAR (Fixed ~280px iPadOS Column) */}
        {/* LEFT SIDEBAR (Fixed ~280px Column, Responsive on mobile) */}
        <div className="w-full md:w-[280px] bg-muted/40 border-b md:border-b-0 md:border-r border-border p-3.5 sm:p-5 flex flex-col justify-between flex-shrink-0">
          
          <div className="flex flex-col gap-3 sm:gap-6">
            
            {/* Top Header & Close Button (Mobile) */}
            <div className="flex md:hidden justify-between items-center pb-1">
              <span className="text-xs font-black uppercase tracking-wider text-muted-foreground font-mono">App Settings</span>
              <button onClick={onClose} className="p-1.5 text-muted-foreground hover:text-foreground bg-card rounded-full shadow-sm">
                <X size={16} />
              </button>
            </div>

            {/* Profile & Company Badge Card */}
            <div className="flex flex-row md:flex-col items-center text-left md:text-center p-3 md:p-4 bg-card/80 border border-border/80 rounded-2xl md:rounded-3xl shadow-sm relative group gap-3 md:gap-0">
              
              {/* Profile Avatar */}
              <div className="relative mb-0 md:mb-3 flex-shrink-0">
                {effectiveAvatar ? (
                  <img 
                    src={effectiveAvatar} 
                    alt={userName} 
                    className="w-12 h-12 md:w-28 md:h-28 rounded-2xl md:rounded-3xl object-cover shadow-md md:shadow-xl border-2 md:border-4 border-primary/20" 
                  />
                ) : (
                  <div className="w-12 h-12 md:w-28 md:h-28 rounded-2xl md:rounded-3xl bg-primary text-primary-foreground font-black text-base md:text-3xl flex items-center justify-center shadow-md md:shadow-xl shadow-primary/20 border-2 md:border-4 border-primary/20">
                    {initials}
                  </div>
                )}

                {/* Upload Overlay Button */}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Change Profile Photo"
                  className="absolute -bottom-1 -right-1 md:bottom-0 md:right-0 p-1 md:p-2 bg-primary text-primary-foreground rounded-full shadow-lg hover:scale-110 active:scale-95 transition-all border-2 border-background cursor-pointer"
                >
                  <Camera size={11} className="md:w-3.5 md:h-3.5" />
                </button>
                <input 
                  ref={fileInputRef} 
                  type="file" 
                  accept="image/*" 
                  onChange={handleAvatarUpload} 
                  className="hidden" 
                />
              </div>

              {/* User Name */}
              <div className="flex flex-col min-w-0 flex-1">
                <h4 className="text-sm md:text-base font-black text-foreground truncate leading-tight">{name || userName}</h4>
                <span className="text-[10px] md:text-xs text-muted-foreground font-medium truncate">{currentUser?.email || 'User Account'}</span>
              </div>

              {/* Company Badge with Automagical Logo */}
              {companyName && (
                <div className="hidden md:flex mt-3 px-3 py-1.5 bg-muted/60 border border-border/60 rounded-xl items-center gap-2 max-w-full">
                  {companyLogoUrl ? (
                    <img 
                      src={companyLogoUrl} 
                      alt={companyName} 
                      className="w-4 h-4 rounded object-contain" 
                      onError={(e) => { e.target.style.display = 'none'; }}
                    />
                  ) : (
                    <Building2 size={12} className="text-primary" />
                  )}
                  <span className="text-[11px] font-bold text-foreground truncate">{companyName}</span>
                </div>
              )}

            </div>

            {/* Sidebar Navigation Tabs (Horizontal scroll on mobile, Vertical list on desktop) */}
            <nav className="flex flex-row md:flex-col gap-1.5 overflow-x-auto no-scrollbar pb-1 md:pb-0">
              {[
                { id: 'profile', label: 'Account & Profile', icon: User, color: 'text-primary' },
                ...(LEGACY_CLOUD_AI_ENABLED ? [{ id: 'ai', label: 'AI Integration', icon: Sparkles, color: 'text-purple-500' }] : []),
                { id: 'holidays', label: 'Public Holidays', icon: Clock, color: 'text-amber-500' },
                { id: 'quotas', label: 'Quotas & Themes', icon: SlidersHorizontal, color: 'text-cyan-500' },
                { id: 'backup', label: 'Data & Alerts', icon: FileText, color: 'text-blue-500' }
              ].map((tab) => {
                const IconComp = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex-shrink-0 md:w-full py-2 md:py-3 px-3 md:px-3.5 rounded-xl md:rounded-2xl text-xs font-bold transition-all flex items-center justify-between gap-2 ${
                      isActive 
                        ? 'bg-primary text-primary-foreground shadow-md shadow-primary/20 scale-[1.01]' 
                        : 'bg-card md:bg-transparent text-muted-foreground hover:text-foreground hover:bg-card/60 border md:border-0 border-border/60'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <IconComp size={14} className={isActive ? 'text-primary-foreground' : tab.color} />
                      <span className="whitespace-nowrap">{tab.label}</span>
                    </div>
                    <ChevronRight size={14} className={`hidden md:block ${isActive ? 'opacity-100' : 'opacity-30'}`} />
                  </button>
                );
              })}
            </nav>

          </div>

          {/* Left Footer Action: Version Tag, Sign Out & Close (Desktop only) */}
          <div className="hidden md:flex flex-col gap-2.5 mt-4 pt-4 border-t border-border/60">
            <div className="flex items-center justify-between px-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground/70 font-mono">
                App Version
              </span>
              <span
                data-testid="desktop-app-version"
                className="text-[10px] font-bold font-mono px-2 py-0.5 rounded-full bg-muted/80 text-muted-foreground border border-border/60"
              >
                v{typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.9.4'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-capability="sign-out"
                onClick={() => { onClose(); if (onSignOut) onSignOut(); }}
                className="flex-1 py-2.5 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LogOut size={13} /> Sign Out
              </button>
              <button
                type="button"
                onClick={onClose}
                className="p-2.5 text-muted-foreground hover:text-foreground bg-card hover:bg-muted rounded-xl transition-colors cursor-pointer"
                title="Close Settings"
              >
                <X size={16} />
              </button>
            </div>
          </div>

        </div>

        {/* RIGHT DETAIL PANEL (Flex-1 Content Area) */}
        <div className="flex-1 flex flex-col justify-between overflow-hidden bg-card/60">
          
          {/* Header */}
          <div className="p-5 border-b border-border bg-muted/20 flex justify-between items-center sticky top-0 backdrop-blur-md z-10">
            <div>
              <h3 className="text-base font-black text-foreground uppercase tracking-tight font-mono">
                {activeTab === 'profile' && 'Account & Profile Settings'}
                {activeTab === 'ai' && 'AI Integration & API'}
                {activeTab === 'holidays' && 'Company Public Holidays'}
                {activeTab === 'quotas' && 'Leave Quotas & Theme Palette'}
                {activeTab === 'backup' && 'Data, Backups & Alerts'}
              </h3>
              <p className="text-[11px] text-muted-foreground font-medium">
                {activeTab === 'profile' && 'Customize your display name, company logo, and profile photo'}
                {activeTab === 'ai' && 'Chat naturally to plan trips, log leaves, and auto-import holiday calendars'}
                {activeTab === 'holidays' && 'Manage approved company holidays and auto-extract from PDF/Images'}
                {activeTab === 'quotas' && 'Set annual leave balances, custom category titles & color themes'}
                {activeTab === 'backup' && 'Export JSON/CSV backups, restore data, or manage Web Push alerts'}
              </p>
            </div>

            <button onClick={onClose} className="hidden md:block p-2 text-muted-foreground hover:text-foreground bg-muted/60 hover:bg-muted rounded-full transition-colors">
              <X size={16} />
            </button>
          </div>

          {/* Scrollable Content */}
          <ScrollFadeContainer
            disabled={activeTab === 'holidays'}
            className={`p-5 flex-1 flex flex-col min-h-0 no-scrollbar ${activeTab === 'holidays' ? 'overflow-hidden' : 'overflow-y-auto gap-5'}`}
          >
            
            {/* TAB CONTENT SWITCHER WITH ANIMATEPRESENCE */}
            <AnimatePresence mode="wait">
              {activeTab === 'holidays' && (
                <motion.div
                  key="holidays"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18, ease: "easeInOut" }}
                  className="h-full min-h-0 flex-1 flex flex-col overflow-hidden"
                >
                  <HolidayManager 
                    showTitle={false} 
                    initialHolidays={getStoredHolidays()} 
                    onStagingChange={setHolidaysStagingState}
                    selectedYear={selectedYear}
                    currentCalendarYear={currentCalendarYear}
                  />
                </motion.div>
              )}

              {activeTab === 'profile' && (
                <motion.div 
                  key="profile"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18, ease: "easeInOut" }}
                  className="flex flex-col gap-5"
                >
                  {/* Inputs Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    
                    {/* Display Name Input */}
                    <div className="bg-muted/30 border border-border/60 rounded-3xl p-4 flex flex-col gap-2">
                      <label className="text-xs font-black uppercase tracking-wider text-muted-foreground font-mono flex items-center gap-1.5">
                        <User size={14} className="text-primary" /> Full Display Name
                      </label>
                      <input
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="w-full bg-card border border-border rounded-2xl px-4 py-2.5 text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 shadow-inner"
                        placeholder="Your Name..."
                      />
                    </div>

                    {/* Company Name Autocomplete & Logo Input */}
                    <div className="bg-muted/30 border border-border/60 rounded-3xl p-4 flex flex-col gap-2">
                      <label className="text-xs font-black uppercase tracking-wider text-muted-foreground font-mono flex items-center gap-1.5">
                        <Building2 size={14} className="text-cyan-500" /> Company / Workspace
                      </label>
                      <CompanyInput
                        value={companyName}
                        onChange={(val) => setCompanyName(val)}
                        placeholder="e.g. Nykaa, nykaa.com, Google..."
                      />
                      <p className="text-[11px] text-muted-foreground font-medium">
                        Type a company name or website domain (e.g. <span className="font-mono text-foreground font-bold">Nykaa</span> or <span className="font-mono text-foreground font-bold">nykaa.com</span>) to automagically fetch its brand icon.
                      </p>
                    </div>

                  </div>

                  {/* Profile Photo Custom Upload Card */}
                  <div className="bg-muted/30 border border-border/60 rounded-3xl p-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      {effectiveAvatar ? (
                        <img src={effectiveAvatar} alt="Profile" className="w-10 h-10 rounded-xl object-cover border border-primary/20" />
                      ) : (
                        <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center font-bold text-xs">
                          {initials}
                        </div>
                      )}
                      <div>
                        <h4 className="text-xs font-bold text-foreground leading-tight">Profile Photo</h4>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          {isGoogle ? 'Pulled from Google Account. Upload custom photo below.' : 'Upload custom profile avatar picture.'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {avatarUrl && (
                        <button
                          type="button"
                          onClick={() => setAvatarUrl('')}
                          className="px-3 py-2 text-xs font-bold text-red-500 hover:bg-red-500/10 rounded-xl transition-colors"
                        >
                          Remove
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="px-4 py-2 bg-card border border-border hover:bg-muted text-foreground rounded-xl text-xs font-bold shadow-sm transition-all flex items-center gap-1.5"
                      >
                        <Camera size={13} /> Upload Photo
                      </button>
                    </div>
                  </div>

                  {/* Danger Zone: Reset & Delete */}
                  <div className="border-t border-border/60 pt-4 flex flex-col gap-3">
                    <span className="text-xs font-black uppercase tracking-wider text-muted-foreground font-mono flex items-center gap-1.5">
                      <ShieldCheck size={14} className="text-amber-500" /> Advanced Options
                    </span>

                    {/* Reset All Data */}
                    {showResetConfirm ? (
                      <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-2xl flex flex-col gap-2.5 animate-in fade-in duration-200">
                        <span className="text-xs font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                          <AlertTriangle size={15} /> Confirm wipe of all booked dates & plans?
                        </span>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setShowResetConfirm(false);
                              onClose();
                              if (onResetData) onResetData();
                            }}
                            className="flex-1 py-2 bg-amber-500 text-white text-xs font-bold rounded-xl shadow-md"
                          >
                            Confirm Reset
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowResetConfirm(false)}
                            className="flex-1 py-2 bg-muted text-foreground text-xs font-bold rounded-xl"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setShowResetConfirm(true)}
                        className="w-full py-2.5 px-4 bg-muted/40 hover:bg-muted border border-border/60 text-muted-foreground hover:text-foreground rounded-2xl text-xs font-bold transition-all flex items-center justify-between"
                      >
                        <div className="flex items-center gap-2">
                          <RotateCw size={14} />
                          <span>Reset All Booked Leaves & Plans</span>
                        </div>
                        <ChevronRight size={14} />
                      </button>
                    )}

                    {/* Delete Account */}
                    {showDeleteConfirm ? (
                      <div className="p-3.5 bg-red-500/10 border border-red-500/30 rounded-2xl flex flex-col gap-2.5 animate-in fade-in duration-200">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-black text-red-600 dark:text-red-400 uppercase tracking-wider font-mono flex items-center gap-1.5">
                            <Trash2 size={14} /> Delete Account & Data
                          </span>
                          <button type="button" onClick={() => setShowDeleteConfirm(false)} className="text-muted-foreground hover:text-foreground">
                            <X size={14} />
                          </button>
                        </div>
                        <p className="text-[11px] text-red-600/80 dark:text-red-400/80 font-medium">
                          Permanently delete your profile, leave bookings, and account record from Supabase database.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setShowDeleteConfirm(false);
                            onClose();
                            if (onDeleteAccount) onDeleteAccount();
                          }}
                          className="w-full py-2.5 bg-red-600 text-white font-black text-xs rounded-xl shadow-md flex items-center justify-center gap-2"
                        >
                          <Trash2 size={14} /> Confirm Permanently Delete
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setShowDeleteConfirm(true)}
                        className="w-full py-2.5 px-4 bg-red-500/5 hover:bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 rounded-2xl text-xs font-bold transition-all flex items-center justify-between"
                      >
                        <div className="flex items-center gap-2">
                          <Trash2 size={14} />
                          <span>Delete Account & Data</span>
                        </div>
                        <ChevronRight size={14} />
                      </button>
                    )}

                    {/* Sign Out Action */}
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        if (onSignOut) onSignOut();
                      }}
                      className="w-full py-2.5 px-4 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 text-red-600 dark:text-red-400 rounded-2xl text-xs font-bold transition-all flex items-center justify-between cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        <LogOut size={14} />
                        <span>Sign Out of Account</span>
                      </div>
                      <ChevronRight size={14} />
                    </button>

                  </div>
                </motion.div>
              )}

              {activeTab === 'quotas' && (() => {
                const annualConfigs = currentConfigs.filter(c => c.tier === 'annual');
                const wfhConfig = currentConfigs.find(c => c.id === 'wfh') || { 
                  id: 'wfh', name: 'Work From Home', shortCode: 'WFH', tier: 'monthly', color: 'cyan', quota: 10, cadence: 'month', deductsFromAnnual: false, enabled: true, constraints: { maxConsecutive: 3 } 
                };
                const specialConfigs = currentConfigs.filter(c => c.tier === 'special');

                return (
                  <motion.div 
                    key="quotas"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.18, ease: "easeInOut" }}
                    className="flex flex-col gap-4"
                  >
                    {/* 3-Tier Segmented Sub-Tab Switcher */}
                    <SegmentedPolicyTabs
                      tabs={[
                        {
                          id: 'annual',
                          label: 'Annual Bank',
                          shortLabel: 'Annual',
                          testId: 'desktop-quotas-tab-annual',
                          count: annualConfigs.length
                        },
                        {
                          id: 'remote',
                          label: 'Remote / WFH',
                          shortLabel: 'WFH',
                          testId: 'desktop-quotas-tab-remote',
                          count: wfhConfig.enabled ? `${wfhConfig.quota}/mo` : 'Off',
                          dotColor: wfhConfig.enabled ? 'bg-cyan-500' : 'bg-muted-foreground/40'
                        },
                        {
                          id: 'special',
                          label: 'Special Benefits',
                          shortLabel: 'Special',
                          testId: 'desktop-quotas-tab-special',
                          count: specialConfigs.filter(c => c.enabled).length
                        }
                      ]}
                      activeTab={quotasTierTab}
                      onChange={setQuotasTierTab}
                      layoutId="settings-policy-tier-pill"
                    />

                    {/* Morphing Tab Viewport */}
                    <MorphingTabContent activeKey={quotasTierTab}>
                      {/* ─── TIER 1: ANNUAL LEAVE BANK ─── */}
                      {quotasTierTab === 'annual' && (
                        <div data-capability="annual-policy-edit" className="flex flex-col gap-3">
                        <div className="flex items-center justify-between px-1">
                          <span className="text-xs font-black uppercase tracking-wider text-muted-foreground font-mono flex items-center gap-1.5">
                            <SlidersHorizontal size={14} className="text-cyan-500" /> Tier 1: Annual Vacation Bank
                          </span>
                          <span className="text-[10px] font-mono text-muted-foreground">
                            Deducts from yearly vacation allowance
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                          {annualConfigs.map((c) => (
                            <AppleWheelPicker
                              key={c.id}
                              code={c.shortCode}
                              label={c.name}
                              value={c.quota}
                              onChange={(val) => updateConfig(c.id, { quota: val })}
                              min={0} 
                              max={45}
                              customName={c.name}
                              onCustomNameChange={(val) => updateConfig(c.id, { name: val, shortCode: deriveShortCode(val) })}
                              color={c.color}
                              onColorChange={(val) => updateConfig(c.id, { color: val })}
                              onRemove={annualConfigs.length > 1 ? () => removeConfig(c.id) : null}
                              maxConsecutive={c.constraints?.maxConsecutive}
                              onMaxConsecutiveChange={(val) => updateConfig(c.id, { constraints: { ...(c.constraints || {}), maxConsecutive: val } })}
                              requiresNote={Boolean(c.constraints?.requiresNote)}
                              onRequiresNoteChange={(val) => updateConfig(c.id, { constraints: { ...(c.constraints || {}), requiresNote: val } })}
                            />
                          ))}
                        </div>

                        {/* Add Custom Annual Category */}
                        {showAddAnnualForm ? (
                          <div className="p-3 bg-muted/40 border border-border rounded-2xl flex flex-col gap-2.5">
                            <span className="text-xs font-bold text-foreground font-mono">New Annual Leave Category</span>
                            <div className="flex gap-2">
                              <input
                                type="text"
                                placeholder="e.g. Sabbatical, Floating Holiday"
                                value={newAnnualCategoryName}
                                onChange={(e) => setNewAnnualCategoryName(e.target.value)}
                                className="flex-1 bg-card border border-border rounded-xl px-3 py-2 text-xs font-bold text-foreground"
                                autoFocus
                              />
                              <button
                                type="button"
                                onClick={handleAddAnnualCategory}
                                className="px-4 py-2 bg-primary text-primary-foreground text-xs font-bold rounded-xl cursor-pointer"
                              >
                                Add
                              </button>
                              <button
                                type="button"
                                onClick={() => setShowAddAnnualForm(false)}
                                className="px-3 py-2 bg-muted text-muted-foreground hover:text-foreground text-xs font-bold rounded-xl cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            data-capability="add-annual-category"
                            onClick={() => setShowAddAnnualForm(true)}
                            className="w-full py-3 border border-dashed border-border/80 hover:border-foreground/40 rounded-2xl flex items-center justify-center gap-2 text-xs font-bold text-muted-foreground hover:text-foreground transition-all cursor-pointer"
                          >
                            <Plus size={14} /> Add Custom Annual Category
                          </button>
                        )}
                      </div>
                    )}

                    {/* ─── TIER 2: MONTHLY REMOTE (WFH) ─── */}
                    {quotasTierTab === 'remote' && (
                      <div data-capability="remote-policy-edit" className="flex flex-col gap-3">
                        <div className="flex items-center justify-between p-4 bg-muted/30 border border-border/60 rounded-3xl">
                          <div className="flex flex-col">
                            <span className="text-xs font-bold text-foreground">Enable Remote / Work From Home</span>
                            <span className="text-[11px] text-muted-foreground font-medium mt-0.5">
                              Allow logging WFH in daily check-in and booking bar
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => updateConfig('wfh', { enabled: !wfhConfig.enabled })}
                            className={`w-10 h-6 rounded-full transition-colors relative cursor-pointer ${
                              wfhConfig.enabled ? 'bg-cyan-500' : 'bg-muted border border-border'
                            }`}
                          >
                            <span className={`w-4 h-4 rounded-full bg-white absolute top-1 transition-all ${
                              wfhConfig.enabled ? 'left-5' : 'left-1'
                            }`} />
                          </button>
                        </div>

                        {wfhConfig.enabled && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <AppleWheelPicker
                              code="WFH"
                              label="Monthly WFH Allowance"
                              value={wfhConfig.quota}
                              onChange={(val) => updateConfig('wfh', { quota: val })}
                              min={0}
                              max={31}
                              customName={wfhConfig.name}
                              onCustomNameChange={(val) => updateConfig('wfh', { name: val, shortCode: deriveShortCode(val) })}
                              color={wfhConfig.color}
                              onColorChange={(val) => updateConfig('wfh', { color: val })}
                            />

                            <div className="p-4 bg-card border border-border/80 rounded-2xl flex flex-col justify-between gap-3">
                              <div>
                                <span className="text-xs font-black uppercase font-mono tracking-wider text-muted-foreground flex items-center gap-1.5">
                                  <Shield size={14} className="text-cyan-500" /> Consecutive WFH Policy Limit
                                </span>
                                <p className="text-[11px] text-muted-foreground mt-1">
                                  Show an alert if user exceeds consecutive WFH days without coming into the office.
                                </p>
                              </div>
                              <ConsecutiveLimitControl
                                value={wfhConfig.constraints?.maxConsecutive}
                                onChange={(val) => updateConfig('wfh', { constraints: { ...(wfhConfig.constraints || {}), maxConsecutive: val } })}
                                defaultLimit={3}
                                max={15}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* ─── TIER 3: SPECIAL & BONUS BENEFITS ─── */}
                    {quotasTierTab === 'special' && (
                      <div data-capability="special-benefits-edit" className="flex flex-col gap-3">
                        <div className="p-3 bg-pink-500/10 border border-pink-500/30 rounded-2xl flex items-start gap-2.5 text-xs text-pink-600 dark:text-pink-400">
                          <Info size={16} className="flex-shrink-0 mt-0.5" />
                          <span>
                            <strong>Independent Balances:</strong> Special benefits do <strong>NOT</strong> deduct from your annual vacation bank and follow their own monthly or yearly allowance.
                          </span>
                        </div>

                        <div className="flex flex-col gap-2.5">
                          {specialConfigs.map((c) => {
                            const Icon = getSpecialBenefitIcon(c);
                            const isEditing = editingSpecialId === c.id;
                            const isAnotherEditing = editingSpecialId !== null && !isEditing;
                            const colorTheme = getLeaveColor(c.color || 'pink');

                            return (
                              <div
                                key={c.id}
                                className={`p-3.5 rounded-2xl border transition-all duration-200 flex flex-col gap-3 ${
                                  isEditing 
                                    ? 'bg-card border-primary/60 shadow-xl ring-2 ring-primary/20 z-10' 
                                    : isAnotherEditing
                                      ? 'opacity-25 pointer-events-none filter grayscale-[30%]'
                                      : c.enabled 
                                        ? 'bg-card border-border/80 shadow-xs' 
                                        : 'bg-muted/20 border-border/40 opacity-80'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-3">
                                  <div className="flex items-start gap-3 min-w-0 flex-1">
                                    <div 
                                      className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 transition-colors ${
                                        c.enabled ? `${colorTheme.badge}` : 'bg-muted text-muted-foreground'
                                      }`}
                                      style={c.enabled ? { color: colorTheme.hex } : undefined}
                                    >
                                      <Icon size={16} />
                                    </div>
                                    <div className="flex flex-col min-w-0 flex-1">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span 
                                          className="w-2 h-2 rounded-full flex-shrink-0"
                                          style={{ backgroundColor: colorTheme.hex }}
                                          title={colorTheme.name}
                                        />
                                        <span className="text-xs font-bold text-foreground">
                                          {c.name}
                                        </span>
                                        <span className="text-[10px] font-mono text-muted-foreground font-medium">
                                          ({c.cadence === 'month' ? `${c.quota}d / mo` : c.cadence === 'year' ? `${c.quota}d / yr` : `${c.quota} days`})
                                        </span>
                                      </div>
                                      <p className="text-[11px] text-muted-foreground leading-relaxed break-words mt-0.5 line-clamp-2 sm:line-clamp-none">
                                        {c.subtitle || (c.cadence === 'month' ? 'Monthly health and wellness allowance' : 'Company benefit allowance')}
                                      </p>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-2.5 flex-shrink-0">
                                    {c.enabled && !isEditing && (
                                      <div className="flex items-center gap-1 bg-muted/60 p-1 rounded-xl border border-border/60">
                                        <button
                                          type="button"
                                          onClick={() => updateConfig(c.id, { quota: Math.max(1, (parseInt(c.quota, 10) || 1) - 1) })}
                                          className="w-5 h-5 rounded-lg bg-card hover:bg-muted text-foreground flex items-center justify-center text-xs font-bold font-mono transition-colors cursor-pointer"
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
                                            updateConfig(c.id, { quota: val });
                                          }}
                                          onBlur={() => {
                                            if (!c.quota || c.quota < 1) updateConfig(c.id, { quota: 1 });
                                          }}
                                          className="w-9 text-center text-xs font-bold font-mono bg-transparent text-foreground focus:outline-none focus:ring-1 focus:ring-primary rounded"
                                        />
                                        <button
                                          type="button"
                                          onClick={() => updateConfig(c.id, { quota: (parseInt(c.quota, 10) || 1) + 1 })}
                                          className="w-5 h-5 rounded-lg bg-card hover:bg-muted text-foreground flex items-center justify-center text-xs font-bold font-mono transition-colors cursor-pointer"
                                        >
                                          +
                                        </button>
                                      </div>
                                    )}

                                    {/* High-Contrast Rounded Checkbox */}
                                    <button
                                      type="button"
                                      role="checkbox"
                                      aria-checked={c.enabled}
                                      onClick={() => updateConfig(c.id, { enabled: !c.enabled })}
                                      className={`w-6 h-6 rounded-lg border-2 flex items-center justify-center transition-all cursor-pointer flex-shrink-0 ${
                                        c.enabled
                                          ? 'bg-primary border-primary text-primary-foreground shadow-sm shadow-primary/30 scale-100'
                                          : 'bg-slate-900/90 dark:bg-slate-950 border-slate-400 dark:border-slate-500 hover:border-primary text-transparent'
                                      }`}
                                      title={c.enabled ? 'Active benefit (Click to disable)' : 'Inactive benefit (Click to enable)'}
                                    >
                                      <Check size={13} strokeWidth={3.5} className={c.enabled ? 'opacity-100 scale-100' : 'opacity-0 scale-75'} />
                                    </button>

                                    {/* Save Button when Editing, Edit button when Idle */}
                                    {isEditing ? (
                                      <button
                                        type="button"
                                        onClick={() => setEditingSpecialId(null)}
                                        className="px-3 py-1 bg-primary text-primary-foreground text-xs font-black rounded-xl shadow-sm hover:bg-primary/90 transition-all flex items-center gap-1 cursor-pointer active:scale-95"
                                        title="Save changes"
                                      >
                                        <Check size={12} strokeWidth={3} /> Save
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => setEditingSpecialId(c.id)}
                                        className="p-1.5 text-muted-foreground hover:text-foreground rounded-xl hover:bg-muted/80 border border-border/60 transition-colors cursor-pointer"
                                        title="Edit details"
                                      >
                                        <Edit3 size={13} />
                                      </button>
                                    )}
                                  </div>
                                </div>

                                {/* Inline Editor Drawer for Benefit */}
                                {isEditing && (
                                  <div className="pt-3 border-t border-border/50 flex flex-col gap-3 animate-in fade-in duration-150">
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                      <div>
                                        <label className="text-[10px] font-bold text-muted-foreground mb-0.5 block">Benefit Title</label>
                                        <input
                                          type="text"
                                          value={c.name}
                                          onChange={(e) => updateConfig(c.id, { name: e.target.value, shortCode: deriveShortCode(e.target.value) })}
                                          className="w-full bg-muted/40 border border-border rounded-lg px-2.5 py-1.5 text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                                        />
                                      </div>
                                      <div>
                                        <label className="text-[10px] font-bold text-muted-foreground mb-0.5 block">Days Quota</label>
                                        <input
                                          type="number"
                                          min={1}
                                          max={90}
                                          value={c.quota ?? ''}
                                          onChange={(e) => {
                                            const val = e.target.value === '' ? '' : Math.max(1, parseInt(e.target.value, 10));
                                            updateConfig(c.id, { quota: val });
                                          }}
                                          onBlur={() => {
                                            if (!c.quota || c.quota < 1) updateConfig(c.id, { quota: 1 });
                                          }}
                                          className="w-full bg-muted/40 border border-border rounded-lg px-2.5 py-1.5 text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                                        />
                                      </div>
                                      <div>
                                        <label className="text-[10px] font-bold text-muted-foreground mb-0.5 block">Cadence</label>
                                        <select
                                          value={c.cadence}
                                          onChange={(e) => updateConfig(c.id, { cadence: e.target.value })}
                                          className="w-full bg-muted/40 border border-border rounded-lg px-2.5 py-1.5 text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer"
                                        >
                                          <option value="month">Per Calendar Month</option>
                                          <option value="year">Per Year</option>
                                          <option value="event">Per Occurrence / Total</option>
                                        </select>
                                      </div>
                                    </div>
                                    <div>
                                      <label className="text-[10px] font-bold text-muted-foreground mb-0.5 block">Subtitle / Description</label>
                                      <input
                                        type="text"
                                        value={c.subtitle || ''}
                                        onChange={(e) => updateConfig(c.id, { subtitle: e.target.value })}
                                        placeholder="Brief benefit description..."
                                        className="w-full bg-muted/40 border border-border rounded-lg px-2.5 py-1.5 text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                                      />
                                    </div>

                                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-border/40">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="text-[11px] font-bold text-muted-foreground mr-1">Icon:</span>
                                        {BENEFIT_ICON_PRESETS.map((p) => {
                                          const PIcon = p.icon;
                                          return (
                                            <button
                                              key={p.id}
                                              type="button"
                                              onClick={() => updateConfig(c.id, { icon: p.id })}
                                              className={`w-6 h-6 rounded-lg flex items-center justify-center transition-all cursor-pointer ${
                                                (c.icon || 'sparkles') === p.id
                                                  ? 'bg-primary text-primary-foreground shadow-xs scale-105'
                                                  : 'bg-muted/60 text-muted-foreground hover:text-foreground'
                                              }`}
                                              title={p.label}
                                            >
                                              <PIcon size={13} />
                                            </button>
                                          );
                                        })}
                                      </div>

                                      <div className="flex items-center gap-1.5">
                                        <span className="text-[11px] font-bold text-muted-foreground mr-1">Color:</span>
                                        {SELECTABLE_LEAVE_PALETTE.map((pal) => (
                                          <button
                                            key={pal.id}
                                            type="button"
                                            onClick={() => updateConfig(c.id, { color: pal.id })}
                                            className={`w-4 h-4 rounded-full ${pal.bg} transition-opacity cursor-pointer ${
                                              (c.color || 'pink') === pal.id ? 'ring-2 ring-inset ring-white' : 'opacity-60 hover:opacity-100'
                                            }`}
                                            title={pal.name}
                                          />
                                        ))}
                                      </div>
                                    </div>

                                    <div className="flex items-center justify-between pt-1">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          removeConfig(c.id);
                                          setEditingSpecialId(null);
                                        }}
                                        className="px-2.5 py-1.5 text-red-500 hover:bg-red-500/10 text-xs font-bold rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                                        title="Delete benefit"
                                      >
                                        <Trash2 size={12} /> Remove Benefit
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setEditingSpecialId(null)}
                                        className="px-4 py-1.5 bg-primary text-primary-foreground text-xs font-black rounded-xl shadow-sm hover:bg-primary/90 transition-all flex items-center gap-1.5 cursor-pointer"
                                      >
                                        <Check size={13} strokeWidth={3} /> Save Changes
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        {/* Add Custom Special Benefit */}
                        {showAddSpecialForm ? (
                          <div className="p-3.5 bg-muted/40 border border-border rounded-2xl flex flex-col gap-3">
                            <span className="text-xs font-bold text-foreground font-mono">New Special Benefit Category</span>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                              <div>
                                <label className="text-[10px] font-bold text-muted-foreground mb-0.5 block">Benefit Name</label>
                                <input
                                  type="text"
                                  placeholder="e.g. Wellness Break, Volunteer Day"
                                  value={newSpecialCategoryName}
                                  onChange={(e) => setNewSpecialCategoryName(e.target.value)}
                                  className="w-full bg-card border border-border rounded-xl px-3 py-2 text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                                  autoFocus
                                />
                              </div>
                              <div>
                                <label className="text-[10px] font-bold text-muted-foreground mb-0.5 block">Days Allowance</label>
                                <input
                                  type="number"
                                  min={1}
                                  max={90}
                                  value={newSpecialQuota}
                                  onChange={(e) => setNewSpecialQuota(e.target.value)}
                                  onBlur={() => {
                                    const val = parseInt(newSpecialQuota, 10);
                                    if (isNaN(val) || val < 1) setNewSpecialQuota('1');
                                    else if (val > 90) setNewSpecialQuota('90');
                                  }}
                                  className="w-full bg-card border border-border rounded-xl px-3 py-2 text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                                />
                              </div>
                              <div>
                                <label className="text-[10px] font-bold text-muted-foreground mb-0.5 block">Allowance Cadence</label>
                                <select
                                  value={newSpecialCadence}
                                  onChange={(e) => setNewSpecialCadence(e.target.value)}
                                  className="w-full bg-card border border-border rounded-xl px-3 py-2 text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer"
                                >
                                  <option value="month">Per Calendar Month</option>
                                  <option value="year">Per Year</option>
                                  <option value="event">Per Occurrence / Total</option>
                                </select>
                              </div>
                            </div>

                            <div>
                              <label className="text-[10px] font-bold text-muted-foreground mb-0.5 block">Subtitle / Description</label>
                              <input
                                type="text"
                                placeholder="e.g. Dedicated monthly self-care allowance"
                                value={newSpecialSubtitle}
                                onChange={(e) => setNewSpecialSubtitle(e.target.value)}
                                className="w-full bg-card border border-border rounded-xl px-3 py-2 text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                              />
                            </div>

                            {/* Preset Icon Picker */}
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-[11px] font-bold text-muted-foreground mr-1">Icon:</span>
                              {BENEFIT_ICON_PRESETS.map((p) => {
                                const PIcon = p.icon;
                                return (
                                  <button
                                    key={p.id}
                                    type="button"
                                    onClick={() => setNewSpecialIcon(p.id)}
                                    className={`w-6 h-6 rounded-lg flex items-center justify-center transition-all cursor-pointer ${
                                      newSpecialIcon === p.id
                                        ? 'bg-primary text-primary-foreground shadow-xs scale-105'
                                        : 'bg-muted/60 text-muted-foreground hover:text-foreground'
                                    }`}
                                    title={p.label}
                                  >
                                    <PIcon size={13} />
                                  </button>
                                );
                              })}
                            </div>

                            {/* Preset Color Picker */}
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[11px] font-bold text-muted-foreground mr-1">Color:</span>
                              {SELECTABLE_LEAVE_PALETTE.map((c) => (
                                <button
                                  key={c.id}
                                  type="button"
                                  onClick={() => setNewSpecialColor(c.id)}
                                  className={`w-4 h-4 rounded-full ${c.bg} transition-opacity cursor-pointer ${
                                    newSpecialColor === c.id ? 'ring-2 ring-inset ring-white' : 'opacity-60 hover:opacity-100'
                                  }`}
                                  title={c.name}
                                />
                              ))}
                            </div>

                            <div className="flex items-center justify-end gap-2 pt-1 border-t border-border/40">
                              <button
                                type="button"
                                onClick={() => setShowAddSpecialForm(false)}
                                className="px-3 py-1.5 bg-muted text-muted-foreground hover:text-foreground text-xs font-bold rounded-xl cursor-pointer transition-colors"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={!newSpecialCategoryName.trim()}
                                onClick={handleAddSpecialCategory}
                                className="px-4 py-1.5 bg-primary text-primary-foreground text-xs font-bold rounded-xl cursor-pointer disabled:opacity-40 transition-all"
                              >
                                Add Benefit
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            data-capability="add-special-benefit"
                            onClick={() => setShowAddSpecialForm(true)}
                            className="w-full py-3 border border-dashed border-border/80 hover:border-foreground/40 rounded-2xl flex items-center justify-center gap-2 text-xs font-bold text-muted-foreground hover:text-foreground transition-all cursor-pointer"
                          >
                            <Plus size={14} /> Add Custom Special Benefit
                          </button>
                        )}
                      </div>
                    )}
                    </MorphingTabContent>

                  {/* Daily Attendance Check-in Prompt Preference */}
                  <div className="bg-muted/30 border border-border/60 rounded-3xl p-4 flex items-center justify-between">
                    <div className="flex flex-col">
                      <span className="text-xs font-black uppercase tracking-wider text-muted-foreground font-mono flex items-center gap-1.5">
                        <Clock size={14} className="text-amber-500" /> Attendance Check-in Prompt Time
                      </span>
                      <span className="text-[11px] text-muted-foreground font-medium mt-0.5">
                        Time of day to prompt for unbooked workdays (WFH vs In-Office)
                      </span>
                    </div>
                    <select
                      value={wfhPromptHour}
                      onChange={(e) => {
                        const val = e.target.value;
                        setWfhPromptHour(val);
                        localStorage.setItem('wfh_prompt_hour', val);
                      }}
                      className="bg-card border border-border rounded-xl px-3 py-2 text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 shadow-sm cursor-pointer"
                    >
                      {[8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18].map(h => {
                        const period = h >= 12 ? 'PM' : 'AM';
                        const displayH = h > 12 ? h - 12 : (h === 0 ? 12 : h);
                        return (
                          <option key={h} value={h}>
                            {displayH}:00 {period}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  {/* Attendance Catch-up Mode (Multi-day card stack vs Current day only) */}
                  <div className="bg-muted/30 border border-border/60 rounded-3xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                    <div className="flex flex-col">
                      <span className="text-xs font-black uppercase tracking-wider text-muted-foreground font-mono flex items-center gap-1.5">
                        <Clock size={14} className="text-cyan-500" /> Attendance Catch-up Prompt Mode
                      </span>
                      <span className="text-[11px] text-muted-foreground font-medium mt-0.5">
                        When unlogged workdays exist in current month: swipe through card stack or only ask for today
                      </span>
                    </div>
                    <div className="flex items-center gap-1 bg-card border border-border p-1 rounded-2xl">
                      <button
                        type="button"
                        onClick={() => {
                          setAttendanceCatchupMode('multi_day');
                          localStorage.setItem('attendance_catchup_mode', 'multi_day');
                        }}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                          attendanceCatchupMode === 'multi_day'
                            ? 'bg-primary text-primary-foreground shadow-sm'
                            : 'text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        Multi-Day Cards
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAttendanceCatchupMode('current_day');
                          localStorage.setItem('attendance_catchup_mode', 'current_day');
                        }}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                          attendanceCatchupMode === 'current_day'
                            ? 'bg-primary text-primary-foreground shadow-sm'
                            : 'text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        Today Only
                      </button>
                    </div>
                  </div>
                </motion.div>
              );
            })()}

              {/* Gemini AI Assistant Settings Tab */}
              {activeTab === 'ai' && (
                <motion.div 
                  key="ai"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18, ease: "easeInOut" }}
                  className="flex flex-col gap-4"
                >
                  {!LEGACY_CLOUD_AI_ENABLED ? (
                    <div className="bg-muted/30 border border-border/60 rounded-3xl p-5 flex flex-col gap-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="p-2.5 bg-card border border-border/70 rounded-2xl flex-shrink-0 shadow-xs">
                            <Sparkles size={18} className="text-primary" />
                          </div>
                          <div>
                            <h4 className="text-xs font-bold text-foreground leading-tight">
                              Unified Open-Source AI • {UNIFIED_AI_MODEL_LABEL}
                            </h4>
                            <p className="text-[11px] text-muted-foreground mt-0.5">
                              Shared across Assistant Chat, Optimizer & Holiday Extraction • No API key needed
                            </p>
                          </div>
                        </div>
                        <span className="text-[10px] font-mono font-bold uppercase px-2.5 py-1 rounded-full border bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20">
                          Active ✓
                        </span>
                      </div>
                      <div className="rounded-2xl bg-card/70 border border-border/60 px-3.5 py-2.5 flex items-center justify-between text-[11px]">
                        <span className="text-muted-foreground font-medium">Active Backend Model</span>
                        <span className="font-mono font-bold text-foreground">{UNIFIED_AI_MODEL}</span>
                      </div>
                    </div>
                  ) : (
                  <>
                  {/* Engine Overview Card */}
                  <div className="bg-muted/30 border border-border/60 rounded-3xl p-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 bg-card border border-border/70 rounded-2xl flex-shrink-0 shadow-xs">
                        <AiProviderLogo provider={aiProvider} size={18} />
                      </div>
                      <div>
                        <h4 className="text-xs font-bold text-foreground leading-tight">
                          Bring Your Own API Key • {AI_PROVIDERS[aiProvider]?.name || 'AI Provider'}
                        </h4>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          Private • Zero data tracking • Stored locally on your device
                        </p>
                      </div>
                    </div>
                    <span className={`text-[10px] font-mono font-bold uppercase px-2.5 py-1 rounded-full border ${
                      (geminiKey.trim() || (aiProvider === 'opensource' && customBaseUrl.includes('localhost')))
                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20' 
                        : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
                    }`}>
                      {(geminiKey.trim() || (aiProvider === 'opensource' && customBaseUrl.includes('localhost'))) ? 'Connected ✓' : 'Not Connected'}
                    </span>
                  </div>

                  {/* Provider & API Key Input Card */}
                  <div className="bg-muted/30 border border-border/60 rounded-3xl p-4 flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-black uppercase tracking-wider text-muted-foreground font-mono flex items-center gap-1.5">
                        <Key size={14} className="text-primary" /> API Key
                      </label>
                      <a 
                        href={AI_PROVIDERS[aiProvider]?.keyUrl || 'https://aistudio.google.com/app/apikey'} 
                        target="_blank" 
                        rel="noreferrer"
                        className="text-[11px] font-bold text-primary hover:underline flex items-center gap-1"
                      >
                        {hasActiveKeyInput ? AI_PROVIDERS[aiProvider]?.keyLabel : 'Get a free Gemini key'} <ExternalLink size={11} />
                      </a>
                    </div>

                    <div className="relative flex items-center">
                      <div className="absolute left-3.5 flex items-center gap-1.5 pointer-events-none">
                        {hasActiveKeyInput ? (
                          <AiProviderLogo provider={aiProvider} size={15} />
                        ) : (
                          <Sparkles size={14} className="text-muted-foreground/60" />
                        )}
                      </div>
                      <input
                        type={showKeyPlain ? 'text' : 'password'}
                        value={geminiKey}
                        onChange={(e) => handleApiKeyChange(e.target.value)}
                        placeholder="Paste any API key (Gemini, OpenAI, Anthropic, DeepSeek, OpenRouter, Groq)..."
                        className="w-full bg-card border border-border rounded-2xl pl-10 pr-24 py-2.5 text-xs font-mono text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 shadow-inner"
                      />
                      <div className="absolute right-2 flex items-center gap-1">
                        {hasActiveKeyInput && (
                          <span className="text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded-md bg-muted text-muted-foreground border border-border/70 hidden sm:inline">
                            {AI_PROVIDERS[aiProvider]?.shortName}
                          </span>
                        )}
                        {geminiKey && (
                          <button
                            type="button"
                            onClick={() => handleApiKeyChange('')}
                            title="Clear Key"
                            className="p-1.5 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                          >
                            <X size={14} />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setShowKeyPlain(!showKeyPlain)}
                          title={showKeyPlain ? "Hide Key" : "Show Key"}
                          className="p-1.5 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                        >
                          {showKeyPlain ? <EyeOff size={14} /> : <Eye size={14} />}
                        </button>
                      </div>
                    </div>

                    {/* Subtle DeepSeek / Custom Endpoint toggle only when relevant */}
                    {(aiProvider === 'openai' || aiProvider === 'deepseek') && geminiKey.trim().startsWith('sk-') && !geminiKey.trim().startsWith('sk-proj-') && (
                      <div className="flex items-center justify-between text-[11px] text-muted-foreground px-1">
                        <span>Detected <code className="font-mono text-foreground">sk-</code> key as <strong>{AI_PROVIDERS[aiProvider]?.shortName}</strong>.</span>
                        <button
                          type="button"
                          onClick={() => handleProviderSelect(aiProvider === 'openai' ? 'deepseek' : 'openai')}
                          className="text-primary font-bold hover:underline cursor-pointer"
                        >
                          Switch to {aiProvider === 'openai' ? 'DeepSeek' : 'OpenAI'}
                        </button>
                      </div>
                    )}

                    {/* Open Source / Custom Endpoint Selector (auto-shown for sk-or-/gsk_ or toggled for Ollama) */}
                    {aiProvider === 'opensource' && (
                      <div className="flex flex-col gap-2 pt-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {OPENSOURCE_PRESETS.map((preset) => {
                            const isPresetActive = preset.baseUrl
                              ? customBaseUrl === preset.baseUrl
                              : !OPENSOURCE_PRESETS.some((x) => x.baseUrl && x.baseUrl === customBaseUrl);
                            return (
                              <button
                                key={preset.id}
                                type="button"
                                onClick={() => {
                                  if (preset.baseUrl) setCustomBaseUrl(preset.baseUrl);
                                }}
                                className={`px-2.5 py-1 rounded-xl border text-[10px] font-mono font-bold transition-all cursor-pointer ${
                                  isPresetActive
                                    ? 'bg-primary/10 border-primary text-primary'
                                    : 'bg-card border-border/70 text-muted-foreground hover:text-foreground'
                                }`}
                              >
                                {preset.name}
                              </button>
                            );
                          })}
                        </div>
                        <input
                          type="text"
                          value={customBaseUrl}
                          onChange={(e) => setCustomBaseUrl(e.target.value)}
                          placeholder="OpenAI-compatible Base URL (e.g. https://openrouter.ai/api/v1)"
                          className="w-full bg-card border border-border rounded-2xl px-3.5 py-2 text-[11px] font-mono text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 shadow-inner"
                        />
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-1">
                      <div className="flex items-center gap-3">
                        <span className="text-[11px] text-muted-foreground">
                          Stored locally in browser.
                        </span>
                        {!geminiKey.trim() && aiProvider !== 'opensource' && (
                          <button
                            type="button"
                            onClick={() => {
                              setAiProvider('opensource');
                              setCustomBaseUrl('http://localhost:11434/v1');
                            }}
                            className="text-[11px] font-bold text-primary hover:underline cursor-pointer"
                          >
                            Use Ollama / local URL
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={handleTestGeminiKey}
                        disabled={testingGemini || (!geminiKey.trim() && !(aiProvider === 'opensource' && customBaseUrl.includes('localhost')))}
                        className="px-4 py-2 bg-card border border-border hover:bg-muted text-foreground disabled:opacity-40 font-bold text-xs rounded-xl flex items-center gap-1.5 transition-all shadow-sm cursor-pointer"
                      >
                        {testingGemini ? <Loader2 size={13} className="animate-spin text-primary" /> : <Sparkles size={13} className="text-primary" />}
                        {testingGemini ? 'Testing...' : 'Test Connection'}
                      </button>
                    </div>

                    {testGeminiResult && (
                      <div className={`p-3 rounded-2xl border text-xs flex gap-2 items-center ${
                        testGeminiResult.success ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400' : 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400'
                      }`}>
                        {testGeminiResult.success ? <CheckCircle2 size={15} className="flex-shrink-0" /> : <AlertCircle size={15} className="flex-shrink-0" />}
                        <span className="font-medium">{testGeminiResult.msg}</span>
                      </div>
                    )}
                  </div>

                  {/* Dynamic Models Selection Section — only shown when a key or local endpoint is active */}
                  {hasActiveKeyInput && (
                  <div className="bg-muted/30 border border-border/60 rounded-3xl p-4 flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex flex-col">
                        <label className="text-xs font-bold text-foreground flex items-center gap-1.5">
                          <SlidersHorizontal size={13} className="text-primary" /> Active Model
                        </label>
                        <span className="text-[11px] text-muted-foreground mt-0.5">
                          {loadingModels ? 'Fetching models...' : `${dynamicModels.length} available`}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => loadModelsForProvider(aiProvider, geminiKey, customBaseUrl)}
                        disabled={loadingModels}
                        title="Refresh models"
                        className="p-1.5 rounded-xl bg-card border border-border hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer disabled:opacity-40"
                      >
                        <RotateCw size={12} className={loadingModels ? 'animate-spin text-primary' : ''} />
                      </button>
                    </div>

                    {modelsFetchError && (
                      <div className="text-[11px] text-red-600 dark:text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl px-3 py-2">
                        {modelsFetchError}
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-2">
                      {dynamicModels.map((m) => {
                        const isSelected = selectedModel === m.id;
                        return (
                          <div
                            key={m.id}
                            onClick={() => setSelectedModel(m.id)}
                            className={`p-3 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                              isSelected
                                ? 'bg-primary/10 border-primary shadow-xs ring-1 ring-primary/20'
                                : 'bg-card hover:bg-muted/60 border-border/70'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className={`w-4 h-4 rounded-full border flex items-center justify-center flex-shrink-0 transition-colors ${
                                isSelected ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground/50'
                              }`}>
                                {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                              </div>
                              <AiProviderLogo provider={aiProvider} size={15} className="flex-shrink-0 opacity-90" />
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="text-xs font-bold text-foreground truncate">
                                  {m.name}
                                </span>
                              </div>
                            </div>
                            <span className="text-[10px] font-mono text-muted-foreground flex-shrink-0">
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

              {activeTab === 'backup' && (
                <motion.div 
                  key="backup"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18, ease: "easeInOut" }}
                  className="flex flex-col gap-4"
                >
                  {backupStatusMsg && (
                    <div className={`p-3.5 rounded-2xl border text-xs flex gap-2.5 items-start ${
                      backupStatusMsg.type === 'success' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400' : 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400'
                    }`}>
                      {backupStatusMsg.type === 'success' ? <CheckCircle2 size={16} className="flex-shrink-0 mt-0.5" /> : <AlertCircle size={16} className="flex-shrink-0 mt-0.5" />}
                      <span>{backupStatusMsg.text}</span>
                    </div>
                  )}

                  {/* Export Section */}
                  <div className="bg-muted/40 border border-border/80 rounded-3xl p-4 flex flex-col gap-3">
                    <div>
                      <span className="text-xs font-black uppercase tracking-wider text-foreground block">Export Account Data</span>
                      <p className="text-[11px] text-muted-foreground mt-0.5 leading-relaxed">
                        Export your PL/EL/RH leaves, WFH logs, and trip plans into JSON backup or CSV spreadsheets.
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        data-capability="export-json"
                        onClick={handleExportJson}
                        disabled={isExporting}
                        className="flex-1 py-3 bg-card border border-border text-foreground hover:bg-muted rounded-2xl font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-all active:scale-95"
                      >
                        <Download size={14} /> {isExporting ? 'Exporting...' : 'JSON Backup'}
                      </button>

                      <button
                        type="button"
                        data-capability="export-csv"
                        onClick={handleExportCsv}
                        disabled={isExportingCsv}
                        className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-all active:scale-95"
                      >
                        <Table size={14} /> {isExportingCsv ? 'Generating...' : 'Spreadsheet (CSV)'}
                      </button>
                    </div>
                  </div>

                  {/* Import Section */}
                  <div className="bg-muted/40 border border-border/80 rounded-3xl p-4 flex flex-col gap-3">
                    <div>
                      <span className="text-xs font-black uppercase tracking-wider text-foreground block">Restore / Import File</span>
                      <p className="text-[11px] text-muted-foreground mt-0.5 leading-relaxed">
                        Upload a previously exported `.json` file to restore your leaves, WFH logs, and plans into this account.
                      </p>
                    </div>
                    <label className="w-full py-3 bg-card border border-border hover:bg-muted text-foreground rounded-2xl font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-all shadow-sm">
                      <Upload size={15} /> {isImporting ? 'Importing into Supabase...' : 'Select Backup JSON File'}
                      <input type="file" accept=".json" onChange={handleFileImport} className="hidden" disabled={isImporting} />
                    </label>
                  </div>

                  {/* Web Push Background Notifications Card */}
                  <div className="bg-muted/40 border border-border/80 rounded-3xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                    <div className="flex flex-col">
                      <span className="text-xs font-black uppercase tracking-wider text-foreground font-mono flex items-center gap-1.5">
                        <Bell size={14} className="text-purple-500" /> Web Push Background Alerts
                      </span>
                      <span className="text-[11px] text-muted-foreground font-medium mt-0.5">
                        Receive attendance reminders on iOS, Android &amp; desktop even when Leave Vault is closed
                      </span>
                      {testPushStatus && (
                        <span className="text-[10px] font-mono text-purple-500 dark:text-purple-400 mt-1 font-semibold">
                          {testPushStatus}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 self-end sm:self-auto flex-shrink-0">
                      {pushSubscribed ? (
                        <>
                          <button
                            type="button"
                            onClick={async () => {
                              setTestPushStatus('Sending test push...');
                              const res = await triggerTestWebPush();
                              if (res && res.success) {
                                setTestPushStatus('Test notification sent!');
                              } else {
                                setTestPushStatus(res?.message || 'Failed to dispatch test push');
                              }
                              setTimeout(() => setTestPushStatus(''), 4000);
                            }}
                            className="px-3 py-1.5 bg-purple-500/10 hover:bg-purple-500/20 text-purple-600 dark:text-purple-400 border border-purple-500/20 rounded-xl text-xs font-bold transition-all cursor-pointer"
                          >
                            Send Test
                          </button>
                          <button
                            type="button"
                            disabled={pushLoading}
                            onClick={async () => {
                              setPushLoading(true);
                              await unsubscribeUserFromPush();
                              setPushSubscribed(false);
                              setPushLoading(false);
                            }}
                            className="px-3 py-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 border border-red-500/20 rounded-xl text-xs font-bold transition-all cursor-pointer"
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
                            const res = await subscribeUserToPush();
                            if (res && res.success) {
                              setPushSubscribed(true);
                              setTestPushStatus('Web Push enabled!');
                            } else {
                              setTestPushStatus(res?.reason || res?.error || 'Failed to enable');
                            }
                            setPushLoading(false);
                            setTimeout(() => setTestPushStatus(''), 4000);
                          }}
                          className="px-3.5 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold shadow-md shadow-purple-600/20 transition-all flex items-center gap-1.5 cursor-pointer"
                        >
                          {pushLoading ? <Loader2 size={12} className="animate-spin" /> : <Bell size={12} />}
                          Enable Web Push
                        </button>
                      )}
                    </div>
                  </div>

                  {/* AI & OCR Models */}
                  <div className="bg-muted/30 border border-border/60 rounded-3xl p-4 flex flex-col gap-2">
                    <span className="text-xs font-black uppercase tracking-wider text-foreground block">AI &amp; OCR Models</span>
                    <div className="flex flex-col divide-y divide-border/50 text-xs">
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
                  <div className="bg-muted/30 border border-border/60 rounded-3xl p-4 flex flex-col gap-2.5">
                    <span className="text-xs font-black uppercase tracking-wider text-foreground block">Legal &amp; Compliance</span>
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href="/privacy.html"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 bg-card border border-border hover:bg-muted rounded-xl text-xs font-bold text-foreground transition-colors flex items-center gap-1.5"
                      >
                        Privacy Policy <ExternalLink size={11} className="text-muted-foreground" />
                      </a>
                      <a
                        href="/terms.html"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 bg-card border border-border hover:bg-muted rounded-xl text-xs font-bold text-foreground transition-colors flex items-center gap-1.5"
                      >
                        Terms of Service <ExternalLink size={11} className="text-muted-foreground" />
                      </a>
                      <a
                        href="/cookies.html"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 bg-card border border-border hover:bg-muted rounded-xl text-xs font-bold text-foreground transition-colors flex items-center gap-1.5"
                      >
                        Cookies &amp; Storage <ExternalLink size={11} className="text-muted-foreground" />
                      </a>
                    </div>
                  </div>

                </motion.div>
              )}
            </AnimatePresence>

          </ScrollFadeContainer>

          {/* Right Bottom Footer Actions */}
          <div className="p-4 border-t border-border bg-muted/20 flex justify-between items-center gap-3">
            {activeTab === 'holidays' && holidaysStagingState.isStaging ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    if (holidaysStagingState.discardStaging) {
                      holidaysStagingState.discardStaging();
                    }
                  }}
                  className="px-5 py-2.5 bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-600 dark:text-red-400 font-bold text-xs rounded-2xl transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <X size={14} /> Discard
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (holidaysStagingState.confirmStaging) {
                      holidaysStagingState.confirmStaging();
                    }
                    setSavedSuccess(true);
                    setTimeout(() => {
                      setSavedSuccess(false);
                    }, 1500);
                  }}
                  className="px-6 py-2.5 bg-purple-600 hover:bg-purple-700 text-white font-black text-xs rounded-2xl flex items-center gap-2 shadow-lg shadow-purple-600/25 hover:scale-[1.02] active:scale-[0.98] transition-all ml-auto cursor-pointer"
                >
                  <CheckCircle2 size={15} /> Confirm & Save Holidays ({holidaysStagingState.stagedCount})
                </button>
              </>
            ) : (
              <>
                <div className="flex items-center">
                  <AnimatePresence>
                    {isDirty && (
                      <motion.button
                        key="discard-btn"
                        initial={{ opacity: 0, scale: 0.94, x: -6 }}
                        animate={{ opacity: 1, scale: 1, x: 0 }}
                        exit={{ opacity: 0, scale: 0.94, x: -6 }}
                        transition={{ duration: 0.15, ease: 'easeOut' }}
                        type="button"
                        onClick={handleDiscardChanges}
                        className="px-4 py-2.5 bg-muted/80 hover:bg-muted text-muted-foreground hover:text-foreground dark:bg-zinc-800/80 dark:hover:bg-zinc-700 dark:text-zinc-300 dark:hover:text-white border border-border/80 dark:border-zinc-700 font-bold text-xs rounded-2xl transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
                      >
                        <RotateCw size={13} className="text-muted-foreground" />
                        <span>Discard Changes</span>
                      </motion.button>
                    )}
                  </AnimatePresence>
                </div>

                <button
                  type="button"
                  onClick={handleSave}
                  disabled={testingGemini || (activeTab === 'holidays' && holidaysStagingState.isUploading)}
                  className={`px-6 py-2.5 font-black text-xs rounded-2xl flex items-center gap-2 hover:scale-[1.02] active:scale-[0.98] disabled:opacity-80 transition-colors duration-200 ml-auto cursor-pointer ${
                    activeTab === 'holidays' && holidaysStagingState.isUploading
                      ? 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/35 shadow-lg shadow-purple-500/10'
                      : savedSuccess
                        ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-600/25'
                        : isDirty
                          ? 'bg-primary text-primary-foreground shadow-lg shadow-primary/20'
                          : 'bg-muted text-muted-foreground border border-border/70 opacity-70'
                  }`}
                >
                  {activeTab === 'holidays' && holidaysStagingState.isUploading ? (
                    <>
                      <Loader2 size={14} className="animate-spin" />
                      <span>Scanning Document...</span>
                    </>
                  ) : testingGemini ? (
                    <>
                      <Loader2 size={14} className="animate-spin" />
                      <span>Testing Key...</span>
                    </>
                  ) : savedSuccess ? (
                    <motion.span
                      key="desktop-saved-check"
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
                      <span>Save Changes</span>
                    </>
                  )}
                </button>
              </>
            )}
          </div>

        </div>

      </motion.div>
    </div>
  );
};

export default SettingsModal;
