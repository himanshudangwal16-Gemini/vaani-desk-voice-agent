import React, { useMemo } from 'react';
import {
  Briefcase,
  Globe,
  Headphones,
  Mic,
  MicOff,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  ACOUSTIC_ENVIRONMENTS,
  AcousticEnvironmentId,
  FRONTLINE_ROLES,
  FrontlineRoleId,
} from '../data/environments';
import {
  LANGUAGE_GROUPS,
  LANGUAGE_OPTIONS,
  VOICE_PERSONAS,
} from '../data/languages';
import { NavTab, VoiceMode } from '../types';

interface TopBarProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  micActive: boolean;
  onToggleMic: () => void;
  voiceMode: VoiceMode;
  onVoiceModeChange: (mode: VoiceMode) => void;
  modelName: string;
  onModelNameChange: (model: string) => void;
  selectedLanguageId: string;
  onLanguageChange: (langId: string) => void;
  selectedVoiceId: string;
  onVoiceChange: (voiceId: string) => void;
  onTestVoice: () => void;
  frontlineRoleId: FrontlineRoleId;
  onFrontlineRoleChange: (roleId: FrontlineRoleId) => void;
  environmentId: AcousticEnvironmentId;
  onEnvironmentChange: (envId: AcousticEnvironmentId) => void;
  agentAssist: boolean;
  onToggleAgentAssist: () => void;
  noiseEnabled: boolean;
  onResetSession: () => void;
  onOpenPersonalization: (tab?: 'voice' | 'safety') => void;
  offensiveStrikes: number;
  liveConnected: boolean;
  pendingApprovalsCount: number;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  onTabChange,
  micActive,
  onToggleMic,
  voiceMode,
  onVoiceModeChange,
  modelName,
  onModelNameChange,
  selectedLanguageId,
  onLanguageChange,
  selectedVoiceId,
  onVoiceChange,
  onTestVoice,
  frontlineRoleId,
  onFrontlineRoleChange,
  environmentId,
  onEnvironmentChange,
  agentAssist,
  onToggleAgentAssist,
  noiseEnabled,
  onResetSession,
  onOpenPersonalization,
  offensiveStrikes,
  liveConnected,
  pendingApprovalsCount,
}) => {
  const navItems: Array<{ id: NavTab; label: string }> = [
    { id: 'studio3d', label: '3D Stage' },
    { id: 'console', label: 'Live Console' },
    { id: 'impact', label: 'Impact & ROI' },
    { id: 'ledger', label: 'Mock Ledger' },
    { id: 'kb', label: 'Knowledge Base' },
  ];

  const groupedLanguages = useMemo(
    () =>
      LANGUAGE_GROUPS.map((group) => ({
        group,
        items: LANGUAGE_OPTIONS.filter((l) => l.group === group),
      })),
    []
  );

  return (
    <div className="bg-white border-b border-slate-200 sticky top-0 z-30">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="max-w-[1600px] mx-auto px-6 h-14 flex items-center justify-between gap-8">
        {/* Zone 1: Single text wordmark */}
        <button
          type="button"
          onClick={() => onTabChange('studio3d')}
          className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 rounded"
        >
          VaaniDesk
        </button>

        {/* Zone 2: Clean single-line text nav links */}
        <nav className="flex items-center gap-7 overflow-x-auto">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`relative h-14 text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 ${
                  isActive
                    ? 'text-blue-700'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
                {item.id === 'console' && pendingApprovalsCount > 0 && (
                  <span className="ml-1.5 font-mono text-xs text-amber-700 tabular-nums">
                    ({pendingApprovalsCount})
                  </span>
                )}
                {isActive && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-700" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 Primary CTA button */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onToggleMic}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-blue-700 ${
              micActive
                ? 'bg-red-700 text-white hover:bg-red-800'
                : 'bg-blue-700 text-white hover:bg-blue-800'
            }`}
          >
            {micActive ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
            {micActive ? 'Stop Mic' : 'Start Mic'}
          </button>
        </div>
      </header>

      {/* Operational Workspace Control Strip */}
      <div className="border-t border-slate-200 bg-slate-50/80">
        <div className="max-w-[1600px] mx-auto px-6 py-2 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            {/* Voice Engine Mode Segmented Switch */}
            <div className="flex items-center gap-1 bg-slate-200/70 p-0.5 rounded-md">
              <button
                type="button"
                onClick={() => onVoiceModeChange('speech_fallback')}
                className={`px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap transition-colors ${
                  voiceMode === 'speech_fallback'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Web Speech + Tools
              </button>
              <button
                type="button"
                onClick={() => onVoiceModeChange('live')}
                className={`px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap transition-colors ${
                  voiceMode === 'live'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Gemini Live Audio
              </button>
            </div>

            {/* All-Languages Dropdown (Indian Code-Switch, Indian Regional, Global) */}
            <label className="flex items-center gap-1.5 text-slate-600 whitespace-nowrap">
              <Globe className="w-3.5 h-3.5 text-blue-700" />
              <select
                value={selectedLanguageId}
                onChange={(e) => onLanguageChange(e.target.value)}
                aria-label="Conversation language"
                className="text-xs bg-white border border-slate-300 rounded px-2 py-1 max-w-[200px] text-slate-900 focus:outline-none focus:border-blue-700 focus:ring-1 focus:ring-blue-700"
              >
                {groupedLanguages.map(({ group, items }) => (
                  <optgroup key={group} label={group}>
                    {items.map((lang) => (
                      <option key={lang.code} value={lang.code}>
                        {lang.label}
                        {lang.nativeName !== lang.label ? ` (${lang.nativeName})` : ''}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>

            {/* Male & Female Voice Persona Selector + Test Voice */}
            <div className="flex items-center gap-1">
              <select
                value={selectedVoiceId}
                onChange={(e) => onVoiceChange(e.target.value)}
                aria-label="Voice persona"
                className="text-xs bg-white border border-slate-300 rounded px-2 py-1 text-slate-900 focus:outline-none focus:border-blue-700 focus:ring-1 focus:ring-blue-700"
              >
                <optgroup label="Female Voices">
                  {VOICE_PERSONAS.filter((v) => v.gender === 'female').map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} (Female)
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Male Voices">
                  {VOICE_PERSONAS.filter((v) => v.gender === 'male').map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} (Male)
                    </option>
                  ))}
                </optgroup>
              </select>
              <button
                type="button"
                onClick={onTestVoice}
                title="Test active voice in selected language"
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 text-xs font-medium whitespace-nowrap transition-colors"
              >
                <Play className="w-3 h-3" />
                Test
              </button>
              <button
                type="button"
                onClick={() => onOpenPersonalization('voice')}
                title="Customize Voice Personalization & Offensive Reply Logic"
                className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-xs font-medium whitespace-nowrap transition-colors ${
                  offensiveStrikes > 0
                    ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                <SlidersHorizontal className="w-3 h-3" />
                Voice &amp; Safety
                {offensiveStrikes > 0 && (
                  <span className="font-mono text-[10px] text-red-700">
                    ({offensiveStrikes})
                  </span>
                )}
              </button>
            </div>

            {/* Editable Model Field */}
            <label className="hidden xl:flex items-center gap-1.5 text-slate-600 whitespace-nowrap">
              <span className="font-medium">Model</span>
              <input
                type="text"
                value={modelName}
                onChange={(e) => onModelNameChange(e.target.value)}
                aria-label="Gemini model name"
                className="font-mono text-xs bg-white border border-slate-300 rounded px-2 py-1 w-36 text-slate-900 focus:outline-none focus:border-blue-700 focus:ring-1 focus:ring-blue-700"
              />
            </label>

            {voiceMode === 'live' && (
              <span className="text-xs font-mono text-slate-600 whitespace-nowrap">
                {liveConnected ? 'Live stream active' : 'Click Start Mic to connect Live'}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Frontline Role Selector (CSR / Field / Site Operator / In-Vehicle) */}
            <label className="flex items-center gap-1.5 text-slate-600 whitespace-nowrap">
              <Briefcase className="w-3.5 h-3.5 text-slate-500" />
              <select
                value={frontlineRoleId}
                onChange={(e) => onFrontlineRoleChange(e.target.value as FrontlineRoleId)}
                aria-label="Frontline team role"
                className="text-xs bg-white border border-slate-300 rounded px-2 py-1 text-slate-900 focus:outline-none focus:border-blue-700"
              >
                {FRONTLINE_ROLES.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.shortLabel}
                  </option>
                ))}
              </select>
            </label>

            {/* Real-World Noisy Environment Selector */}
            <label
              className={`flex items-center gap-1.5 px-2 py-1 rounded-md border text-xs font-medium whitespace-nowrap transition-colors ${
                noiseEnabled
                  ? 'bg-amber-50 border-amber-300 text-amber-900'
                  : 'bg-white border-slate-300 text-slate-700'
              }`}
            >
              {noiseEnabled ? (
                <Volume2 className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 shrink-0" />
              )}
              <select
                value={environmentId}
                onChange={(e) => onEnvironmentChange(e.target.value as AcousticEnvironmentId)}
                aria-label="Real-world ambient noise environment"
                className="bg-transparent text-xs font-medium focus:outline-none cursor-pointer"
              >
                {ACOUSTIC_ENVIRONMENTS.map((env) => (
                  <option key={env.id} value={env.id} className="text-slate-900 bg-white">
                    {env.shortLabel} ({env.ambientDb} dB)
                  </option>
                ))}
              </select>
            </label>

            {/* Agent-Assist Co-Pilot Toggle */}
            <button
              type="button"
              onClick={onToggleAgentAssist}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-medium whitespace-nowrap transition-colors ${
                agentAssist
                  ? 'bg-blue-50 border-blue-300 text-blue-800'
                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Headphones className="w-3.5 h-3.5" />
              Co-Pilot: {agentAssist ? 'On' : 'Off'}
            </button>

            <span className="h-4 w-px bg-slate-300 mx-0.5 hidden sm:inline-block" aria-hidden="true" />

            {/* Reset Call */}
            <button
              type="button"
              onClick={onResetSession}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 text-xs font-medium whitespace-nowrap transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
