import { useEffect, useMemo, useRef, useState } from "react";
import { getIdentifier, getName, getTauriVersion, getVersion } from "@tauri-apps/api/app";
import { Upload, ChevronDown, Check } from "lucide-react";
import { EDITOR_OPTIONS } from "../../lib/editors";
import { DARK_THEMES, LIGHT_THEMES, TRANSPARENT_THEMES } from "../../lib/themes";
import { KEYBINDING_PRESETS } from "../../lib/keybindingPresets";
import { useEditorStore } from "../../stores/useEditorStore";
import { useThemeStore } from "../../stores/useThemeStore";
import { useKeybindingStore } from "../../stores/useKeybindingStore";
import { useProjectSettingsStore } from "../../stores/useProjectSettingsStore";
import { useTerminalSettingsStore } from "../../stores/useTerminalSettingsStore";
import { useUsageSettingsStore } from "../../stores/useUsageSettingsStore";
import { useCodexbarProvidersStore } from "../../stores/useCodexbarProvidersStore";
import { useAssistantProvidersStore } from "../../stores/useAssistantProvidersStore";
import { useUpdateStore } from "../../stores/useUpdateStore";
import {
  FONT_SIZE_OPTIONS,
  TERMINAL_FONT_FAMILY,
} from "../../lib/terminalConfig";
import AgentOrderList from "./AgentOrderList";
import UsageProviderOrderList from "./UsageProviderOrderList";
import { openCodexbarApp } from "../../lib/tauri";
import type { CursorStyle, FontFamily } from "../../lib/types";
import { getErrorMessage } from "../../lib/errors";
import { listMonospaceFamilies } from "../../lib/tauri";

interface AppMeta {
  name: string;
  version: string;
  identifier: string;
  tauriVersion: string;
}

function InfoTip({ text }: { text: string }) {
  const [show, setShow] = useState(false);
  return (
    <span className="settings-info-tip" onMouseEnter={() => setShow(true)} onMouseLeave={() => setShow(false)}>
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" style={{ opacity: 0.4 }}>
        <circle cx="8" cy="8" r="7" stroke="currentColor" strokeWidth="1.5" />
        <text x="8" y="12" textAnchor="middle" fill="currentColor" fontSize="10" fontWeight="600">i</text>
      </svg>
      {show && <span className="settings-info-tip__bubble">{text}</span>}
    </span>
  );
}

export default function SettingsPanel() {
  const optionClass = "option-card w-44 justify-start";
  const [appMeta, setAppMeta] = useState<AppMeta | null>(null);
  const [appMetaError, setAppMetaError] = useState<string | null>(null);
  const [fontFamilies, setFontFamilies] = useState<FontFamily[]>([]);
  const [fontError, setFontError] = useState<string | null>(null);
  const [fontPickerOpen, setFontPickerOpen] = useState(false);
  const [fontSearch, setFontSearch] = useState("");
  const fontPickerRef = useRef<HTMLDivElement>(null);
  const fontSearchRef = useRef<HTMLInputElement>(null);
  const [themeError, setThemeError] = useState<string | null>(null);
  const themeId = useThemeStore((s) => s.themeId);
  const setTheme = useThemeStore((s) => s.setTheme);
  const customTheme = useThemeStore((s) => s.customTheme);
  const importTheme = useThemeStore((s) => s.importTheme);
  const themeFileInputRef = useRef<HTMLInputElement | null>(null);
  const settings = useEditorStore((s) => s.settings);
  const hasLoaded = useEditorStore((s) => s.hasLoaded);
  const isSaving = useEditorStore((s) => s.isSaving);
  const error = useEditorStore((s) => s.error);
  const loadSettings = useEditorStore((s) => s.loadSettings);
  const setPreferredEditor = useEditorStore((s) => s.setPreferredEditor);

  const kbSettings = useKeybindingStore((s) => s.settings);
  const kbHasLoaded = useKeybindingStore((s) => s.hasLoaded);
  const kbIsSaving = useKeybindingStore((s) => s.isSaving);
  const kbError = useKeybindingStore((s) => s.error);
  const loadKbSettings = useKeybindingStore((s) => s.loadSettings);
  const setKbEnabled = useKeybindingStore((s) => s.setEnabled);

  const projectSettings = useProjectSettingsStore((s) => s.settings);
  const projectHasLoaded = useProjectSettingsStore((s) => s.hasLoaded);
  const projectIsSaving = useProjectSettingsStore((s) => s.isSaving);
  const projectError = useProjectSettingsStore((s) => s.error);
  const loadProjectSettings = useProjectSettingsStore((s) => s.loadSettings);
  const updateProjectSettings = useProjectSettingsStore((s) => s.updateSettings);

  const termSettings = useTerminalSettingsStore((s) => s.settings);
  const termHasLoaded = useTerminalSettingsStore((s) => s.hasLoaded);
  const termIsSaving = useTerminalSettingsStore((s) => s.isSaving);
  const termError = useTerminalSettingsStore((s) => s.error);
  const loadTermSettings = useTerminalSettingsStore((s) => s.loadSettings);
  const updateTermSettings = useTerminalSettingsStore((s) => s.updateSettings);

  const usageHasLoaded = useUsageSettingsStore((s) => s.hasLoaded);
  const usageIsSaving = useUsageSettingsStore((s) => s.isSaving);
  const usageError = useUsageSettingsStore((s) => s.error);
  const usageSettings = useUsageSettingsStore((s) => s.settings);
  const loadUsageSettings = useUsageSettingsStore((s) => s.loadSettings);
  const updateUsagePreferences = useUsageSettingsStore((s) => s.updateUsagePreferences);
  const reorderCustomUsageProviders = useUsageSettingsStore((s) => s.reorderCustomUsageProviders);

  const codexbarProviders = useCodexbarProvidersStore((s) => s.providers);
  const codexbarHasLoaded = useCodexbarProvidersStore((s) => s.hasLoaded);
  const codexbarSaving = useCodexbarProvidersStore((s) => s.isSaving);
  const codexbarError = useCodexbarProvidersStore((s) => s.error);
  const codexbarCliStatus = useCodexbarProvidersStore((s) => s.cliStatus);
  const loadCodexbarProviders = useCodexbarProvidersStore((s) => s.loadProviders);
  const setCodexbarEnabled = useCodexbarProvidersStore((s) => s.setEnabled);
  const reorderCodexbarProviders = useCodexbarProvidersStore((s) => s.reorder);

  const assistantProviders = useAssistantProvidersStore((s) => s.settings);
  const apHasLoaded = useAssistantProvidersStore((s) => s.hasLoaded);
  const apSaving = useAssistantProvidersStore((s) => s.isSaving);
  const apError = useAssistantProvidersStore((s) => s.error);
  const loadApSettings = useAssistantProvidersStore((s) => s.loadSettings);
  const setBuiltinShown = useAssistantProvidersStore((s) => s.setBuiltinShown);
  const reorderAgents = useAssistantProvidersStore((s) => s.reorderAgents);
  const addAssistantCustom = useAssistantProvidersStore((s) => s.addCustom);
  const removeAssistantCustom = useAssistantProvidersStore((s) => s.removeCustom);

  const [customForm, setCustomForm] = useState({
    id: "",
    name: "",
    command: "",
    prependArgs: "",
    yoloFlag: "",
    modelFlag: "",
    docsUrl: "",
  });
  const [customFormError, setCustomFormError] = useState<string | null>(null);

  const updateStatus = useUpdateStore((s) => s.status);
  const availableVersion = useUpdateStore((s) => s.availableVersion);
  const releaseNotesUrl = useUpdateStore((s) => s.releaseNotesUrl);
  const downloadProgress = useUpdateStore((s) => s.downloadProgress);
  const updateError = useUpdateStore((s) => s.error);
  const hasChecked = useUpdateStore((s) => s.hasChecked);
  const checkForUpdate = useUpdateStore((s) => s.checkForUpdate);
  const downloadAndInstall = useUpdateStore((s) => s.downloadAndInstall);
  const restartApp = useUpdateStore((s) => s.restartApp);

  useEffect(() => {
    if (!hasLoaded) void loadSettings();
    if (!projectHasLoaded) void loadProjectSettings();
    if (!kbHasLoaded) void loadKbSettings();
    if (!termHasLoaded) void loadTermSettings();
    if (!usageHasLoaded) void loadUsageSettings();
    if (!codexbarHasLoaded) void loadCodexbarProviders();
    if (!apHasLoaded) void loadApSettings();
  }, [hasLoaded, loadSettings, projectHasLoaded, loadProjectSettings, kbHasLoaded, loadKbSettings, termHasLoaded, loadTermSettings, usageHasLoaded, loadUsageSettings, codexbarHasLoaded, loadCodexbarProviders, apHasLoaded, loadApSettings]);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const [name, version, identifier, tauriVersion] = await Promise.all([
          getName(),
          getVersion(),
          getIdentifier(),
          getTauriVersion(),
        ]);

        if (!cancelled) {
          setAppMeta({ name, version, identifier, tauriVersion });
          setAppMetaError(null);
        }
      } catch (error) {
        if (!cancelled) {
          setAppMeta(null);
          setAppMetaError(getErrorMessage(error));
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    void listMonospaceFamilies()
      .then((families) => {
        if (!cancelled) {
          setFontFamilies(families);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setFontError(getErrorMessage(error));
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Close the font picker on outside click / Escape.
  useEffect(() => {
    if (!fontPickerOpen) return;

    const onMouseDown = (event: MouseEvent) => {
      if (!fontPickerRef.current) return;
      if (!fontPickerRef.current.contains(event.target as Node)) {
        setFontPickerOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFontPickerOpen(false);
    };

    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [fontPickerOpen]);

  // Assemble the searchable list: always surface the bundled MesloLGS NF
  // (the default) even if CoreText didn't return it as a system-installed
  // family, then append everything from Rust. Dedupe by family name.
  const pickerFamilies = useMemo(() => {
    const seen = new Set<string>();
    const list: FontFamily[] = [];
    const bundled: FontFamily = {
      family: TERMINAL_FONT_FAMILY,
      faceCount: 4,
      isNerdFont: true,
    };
    list.push(bundled);
    seen.add(TERMINAL_FONT_FAMILY);
    for (const family of fontFamilies) {
      if (seen.has(family.family)) continue;
      seen.add(family.family);
      list.push(family);
    }
    return list;
  }, [fontFamilies]);

  const filteredFontFamilies = useMemo(() => {
    const query = fontSearch.trim().toLowerCase();
    if (!query) return pickerFamilies;
    return pickerFamilies.filter((family) =>
      family.family.toLowerCase().includes(query),
    );
  }, [pickerFamilies, fontSearch]);

  const selectFont = (family: string) => {
    setFontPickerOpen(false);
    setFontSearch("");
    void updateTermSettings({ fontFamily: family });
  };

  const importThemeFile = async (file: File | null) => {
    if (!file) return;

    try {
      const source = await file.text();
      importTheme(source);
      setThemeError(null);
    } catch (error) {
      setThemeError(getErrorMessage(error));
    }
  };

  return (
    <div className="absolute inset-0 overflow-y-auto pt-3 pb-6">
      {/* ── Theme ──────────────────────────────────────────── */}
      <section className="settings-section">
        <h2 className="section-label !p-0 settings-section__header">Theme</h2>

        <div className="flex flex-wrap gap-3">
          {[...DARK_THEMES, ...LIGHT_THEMES, ...TRANSPARENT_THEMES].map((t) => {
            const active = t.id === themeId;
            return (
              <button
                key={t.id}
                onClick={() => setTheme(t.id)}
                className={`${optionClass} ${active ? "selected" : ""}`}
              >
                <div
                  className="shrink-0 rounded-full"
                  style={{
                    width: 24,
                    height: 24,
                    background: `linear-gradient(135deg, ${t.bgRadial1} 0%, ${t.bgLinearMid} 50%, ${t.bgRadial3} 100%)`,
                  }}
                />
                <span>{t.name}</span>
              </button>
            );
          })}
        </div>

        <div className="settings-row !mb-0 mt-2">
          <span className="settings-row__label flex items-center gap-2">
            <span>Custom Theme</span>
            <InfoTip text={"Ghostty-style file: background and foreground, plus palette entries 0 through 15. Download examples from terminalcolors.com/themes/."} />
          </span>
          <div className="flex flex-wrap gap-2">
            {customTheme && (
              <button
                onClick={() => setTheme(customTheme.id)}
                className={`option-card option-card--compact ${themeId === customTheme.id ? "selected" : ""}`}
              >
                <div
                  className="shrink-0 rounded-full"
                  style={{
                    width: 18,
                    height: 18,
                    background: `linear-gradient(135deg, ${customTheme.bgRadial1} 0%, ${customTheme.bgLinearMid} 50%, ${customTheme.bgRadial3} 100%)`,
                  }}
                />
                <span>Custom</span>
              </button>
            )}
            <button
              onClick={() => {
                setThemeError(null);
                themeFileInputRef.current?.click();
              }}
              className="option-card option-card--compact"
            >
              <span className="flex items-center gap-2">
                <Upload size={14} />
                <span>{customTheme ? "Update Theme" : "Import Theme"}</span>
              </span>
            </button>
            <input
              ref={themeFileInputRef}
              type="file"
              accept=".txt,.conf,.theme,.config"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0] ?? null;
                void importThemeFile(file);
                event.currentTarget.value = "";
              }}
            />
          </div>
          {themeError && <div className="mt-2 text-sm text-red-300">{themeError}</div>}
        </div>
      </section>

      {/* ── Editor ─────────────────────────────────────────── */}
      <section className="settings-section">
        <h2 className="section-label !p-0 settings-section__header">Editor</h2>

        <div className="flex flex-wrap gap-3">
          {EDITOR_OPTIONS.map((option) => {
            const active = option.id === settings.preferredEditor;
            return (
              <button
                key={option.id}
                onClick={() => void setPreferredEditor(option.id)}
                className={`${optionClass} ${active ? "selected" : ""}`}
              >
                <img
                  src={option.logoSrc}
                  alt=""
                  width={20}
                  height={20}
                  className={`shrink-0 ${option.logoClassName ?? ""}`}
                />
                <span>{option.label}</span>
              </button>
            );
          })}
        </div>

        {isSaving && <div className="mt-2 text-xs text-[var(--text-muted)]">Saving...</div>}
        {error && <div className="mt-2 text-sm text-red-300">{error}</div>}
      </section>

      {/* ── Keybindings ────────────────────────────────────── */}
      <section className="settings-section">
        <h2 className="section-label !p-0 settings-section__header">Keybindings</h2>

        <div className="flex flex-wrap gap-3">
          {KEYBINDING_PRESETS.map((preset) => {
            const active = kbSettings[preset.id];
            return (
              <button
                key={preset.id}
                onClick={() => void setKbEnabled(preset.id, !active)}
                className={`keybinding-card ${active ? "selected" : ""}`}
              >
                <span className="keybinding-card__keys">
                  {preset.keys.map((k, i) => (
                    <kbd key={i} className="keybinding-kbd">{k}</kbd>
                  ))}
                </span>
                <span className="keybinding-card__action">{preset.action}</span>
              </button>
            );
          })}
        </div>

        {kbIsSaving && <div className="mt-2 text-xs text-[var(--text-muted)]">Saving keybindings...</div>}
        {kbError && <div className="mt-2 text-sm text-red-300">{kbError}</div>}
      </section>

      {/* ── Projects ───────────────────────────────────────── */}
      <section className="settings-section">
        <h2 className="section-label !p-0 settings-section__header">Projects</h2>

        <div className="settings-row !mb-0">
          <span className="settings-row__label flex items-center gap-2">
            <span>Auto-import Worktrees</span>
            <InfoTip text="When enabled, adding a main repo also imports its existing Git worktrees. Adding a worktree directly still adds its main repo so the relationship stays intact." />
          </span>
          <button
            onClick={() => void updateProjectSettings({ autoImportWorktrees: !projectSettings.autoImportWorktrees })}
            className={`option-card option-card--compact ${projectSettings.autoImportWorktrees ? "selected" : ""}`}
          >
            {projectSettings.autoImportWorktrees ? "On" : "Off"}
          </button>
        </div>

        {projectIsSaving && <div className="mt-2 text-xs text-[var(--text-muted)]">Saving project settings...</div>}
        {projectError && <div className="mt-2 text-sm text-red-300">{projectError}</div>}
      </section>

      {/* ── Terminal ───────────────────────────────────────── */}
      <section className="settings-section">
        <h2 className="section-label !p-0 settings-section__header">Terminal</h2>

        <div className="settings-row">
          <span className="settings-row__label">Cursor</span>
          <div className="flex flex-wrap gap-2">
            {(["block", "underline", "bar"] as const).map((style) => (
              <button
                key={style}
                onClick={() => void updateTermSettings({ cursorStyle: style as CursorStyle })}
                className={`option-card option-card--compact ${termSettings.cursorStyle === style ? "selected" : ""}`}
              >
                <span className="capitalize">{style}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="settings-row">
          <span className="settings-row__label">Blink</span>
          <button
            onClick={() => void updateTermSettings({ cursorBlink: !termSettings.cursorBlink })}
            className={`option-card option-card--compact ${termSettings.cursorBlink ? "selected" : ""}`}
          >
            {termSettings.cursorBlink ? "On" : "Off"}
          </button>
        </div>

        <div className="settings-row">
          <span className="settings-row__label flex items-center gap-2">
            <span>Font</span>
            <InfoTip text="Lists every installed monospace font on your Mac. Nerd Font variants are surfaced first — they're the best choice for powerline prompts and devicons." />
          </span>
          <div className="relative" ref={fontPickerRef}>
            <button
              type="button"
              onClick={() => {
                setFontPickerOpen((open) => {
                  const next = !open;
                  if (next) {
                    setFontSearch("");
                    // Autofocus the search input once the dropdown mounts.
                    window.setTimeout(() => fontSearchRef.current?.focus(), 0);
                  }
                  return next;
                });
              }}
              className="option-card option-card--compact justify-between"
              style={{ minWidth: 240 }}
            >
              <span className="truncate">{termSettings.fontFamily || "Select font"}</span>
              <ChevronDown size={14} className="shrink-0 opacity-60" />
            </button>

            {fontPickerOpen && (
              <div className="font-picker-dropdown">
                <input
                  ref={fontSearchRef}
                  type="text"
                  value={fontSearch}
                  onChange={(event) => setFontSearch(event.target.value)}
                  placeholder="Search installed fonts..."
                  className="font-picker-search"
                />
                <div className="font-picker-list">
                  {filteredFontFamilies.length === 0 && (
                    <div className="font-picker-empty">No matching fonts</div>
                  )}
                  {filteredFontFamilies.map((family) => {
                    const active = termSettings.fontFamily === family.family;
                    return (
                      <button
                        key={family.family}
                        type="button"
                        onClick={() => selectFont(family.family)}
                        className={`font-picker-item ${active ? "font-picker-item--active" : ""}`}
                      >
                        <Check
                          size={14}
                          className={`shrink-0 ${active ? "opacity-100" : "opacity-0"}`}
                        />
                        <span className="font-picker-item__name">{family.family}</span>
                        {family.isNerdFont && (
                          <span className="font-picker-item__badge">Nerd Font</span>
                        )}
                        <span className="font-picker-item__count">
                          {family.faceCount} {family.faceCount === 1 ? "face" : "faces"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
          {fontError && <div className="mt-2 text-sm text-red-300">{fontError}</div>}
        </div>

        <div className="settings-row">
          <span className="settings-row__label">Font Size</span>
          <div className="flex flex-wrap gap-2">
            {FONT_SIZE_OPTIONS.map((size) => (
              <button
                key={size}
                onClick={() => void updateTermSettings({ fontSize: size })}
                className={`option-card option-card--compact ${termSettings.fontSize === size ? "selected" : ""}`}
              >
                {size}px
              </button>
            ))}
          </div>
        </div>

        <div className="settings-row !mb-0">
          <span className="settings-row__label">
            Scrollback
            <InfoTip text="Number of lines kept in the terminal scroll buffer. Higher values use more memory." />
          </span>
          <div className="flex flex-wrap gap-2">
            {[1000, 5000, 10000, 25000, 50000].map((value) => (
              <button
                key={value}
                onClick={() => void updateTermSettings({ scrollback: value })}
                className={`option-card option-card--compact ${termSettings.scrollback === value ? "selected" : ""}`}
              >
                {value >= 1000 ? `${value / 1000}k` : value}
              </button>
            ))}
          </div>
        </div>

        {termIsSaving && <div className="mt-2 text-xs text-[var(--text-muted)]">Saving terminal settings...</div>}
        {termError && <div className="mt-2 text-sm text-red-300">{termError}</div>}
      </section>

      {/* ── Agents ─────────────────────────────────────────── */}
      <section className="settings-section">
        <h2 className="section-label !p-0 settings-section__header">Agents</h2>
        <p className="text-xs text-[var(--text-muted)] mb-3">
          Choose which agents appear in the session launcher. Drag to reorder. Add custom CLI agents with your own command and flags.
        </p>

        <AgentOrderList
          settings={assistantProviders}
          disabled={apSaving}
          onReorder={(agentId, toIndex) => void reorderAgents(agentId, toIndex)}
          onSetBuiltinShown={(id, shown) => void setBuiltinShown(id, shown)}
          onRemoveCustom={(id) => void removeAssistantCustom(id)}
        />

        <h3 className="text-xs uppercase tracking-wide text-[var(--text-muted)] mb-2 mt-4">Add custom agent</h3>
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              placeholder="id (my-cli)"
              value={customForm.id}
              onChange={(event) => setCustomForm((prev) => ({ ...prev, id: event.target.value }))}
              className="usage-provider-row__budget-input"
              style={{ width: 120 }}
            />
            <input
              type="text"
              placeholder="Display name"
              value={customForm.name}
              onChange={(event) => setCustomForm((prev) => ({ ...prev, name: event.target.value }))}
              className="usage-provider-row__budget-input"
              style={{ width: 140 }}
            />
            <input
              type="text"
              placeholder="command"
              value={customForm.command}
              onChange={(event) => setCustomForm((prev) => ({ ...prev, command: event.target.value }))}
              className="usage-provider-row__budget-input"
              style={{ width: 120 }}
            />
            <input
              type="text"
              placeholder="prepend args"
              value={customForm.prependArgs}
              onChange={(event) => setCustomForm((prev) => ({ ...prev, prependArgs: event.target.value }))}
              className="usage-provider-row__budget-input"
              style={{ width: 140 }}
            />
            <input
              type="text"
              placeholder="yolo flag"
              value={customForm.yoloFlag}
              onChange={(event) => setCustomForm((prev) => ({ ...prev, yoloFlag: event.target.value }))}
              className="usage-provider-row__budget-input"
              style={{ width: 120 }}
            />
            <input
              type="text"
              placeholder="model flag"
              value={customForm.modelFlag}
              onChange={(event) => setCustomForm((prev) => ({ ...prev, modelFlag: event.target.value }))}
              className="usage-provider-row__budget-input"
              style={{ width: 120 }}
            />
            <input
              type="text"
              placeholder="docs url"
              value={customForm.docsUrl}
              onChange={(event) => setCustomForm((prev) => ({ ...prev, docsUrl: event.target.value }))}
              className="usage-provider-row__budget-input"
              style={{ width: 180 }}
            />
          </div>

          <button
            type="button"
            disabled={apSaving}
            className="option-card option-card--compact self-start"
            onClick={() => {
              setCustomFormError(null);
              const prependArgs = customForm.prependArgs
                .split(/\s+/)
                .map((arg) => arg.trim())
                .filter((arg) => arg.length > 0);
              void addAssistantCustom({
                id: customForm.id,
                name: customForm.name,
                command: customForm.command,
                prependArgs: prependArgs.length > 0 ? prependArgs : undefined,
                yoloFlag: customForm.yoloFlag.trim() || null,
                modelFlag: customForm.modelFlag.trim() || null,
                docsUrl: customForm.docsUrl.trim() || null,
              }).then((err) => {
                if (err) {
                  setCustomFormError(err);
                  return;
                }
                setCustomForm({
                  id: "",
                  name: "",
                  command: "",
                  prependArgs: "",
                  yoloFlag: "",
                  modelFlag: "",
                  docsUrl: "",
                });
              });
            }}
          >
            Add agent
          </button>

          {customFormError && <div className="text-sm text-red-300">{customFormError}</div>}
        </div>

        {apSaving && <div className="mt-2 text-xs text-[var(--text-muted)]">Saving...</div>}
        {apError && <div className="mt-2 text-sm text-red-300">{apError}</div>}
      </section>

      {/* ── Usage ──────────────────────────────────────────── */}
      <section className="settings-section">
        <h2 className="section-label !p-0 settings-section__header">Usage Providers</h2>
        <p className="text-xs text-[var(--text-muted)] mb-3">
          Synced with CodexBar. Toggle visibility, set Shep budget overlays, and control sidebar display. Accounts and API keys stay in CodexBar.
        </p>

        {!codexbarCliStatus?.available && (
          <p className="text-xs text-[var(--text-muted)] mb-3">
            CodexBar CLI not found. Install it from CodexBar → Settings → Advanced, or keep CodexBar.app in /Applications.
          </p>
        )}

        <div className="settings-row">
          <span className="settings-row__label">Show disabled</span>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void updateUsagePreferences({ showDisabledProviders: false })}
              disabled={usageIsSaving}
              className={`option-card option-card--compact ${!usageSettings.showDisabledProviders ? "selected" : ""}`}
            >
              Hide
            </button>
            <button
              type="button"
              onClick={() => void updateUsagePreferences({ showDisabledProviders: true })}
              disabled={usageIsSaving}
              className={`option-card option-card--compact ${usageSettings.showDisabledProviders ? "selected" : ""}`}
            >
              Show
            </button>
          </div>
        </div>

        <div className="settings-row">
          <span className="settings-row__label">Sort usage by</span>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["agents", "Agents order"],
                ["quota-desc", "Most available"],
                ["custom", "Custom order"],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => {
                  if (mode === "custom" && usageSettings.customOrder.length === 0) {
                    void updateUsagePreferences({
                      sortMode: mode,
                      customOrder: codexbarProviders
                        .filter((provider) => provider.enabled)
                        .map((provider) => provider.id),
                    });
                    return;
                  }
                  void updateUsagePreferences({ sortMode: mode });
                }}
                disabled={usageIsSaving}
                className={`option-card option-card--compact ${usageSettings.sortMode === mode ? "selected" : ""}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="settings-row">
          <span className="settings-row__label">Quota display</span>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["used", "Used"],
                ["available", "Available"],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => void updateUsagePreferences({ quotaDisplay: mode })}
                disabled={usageIsSaving}
                className={`option-card option-card--compact ${usageSettings.quotaDisplay === mode ? "selected" : ""}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <UsageProviderOrderList
          providers={codexbarProviders}
          showDisabledProviders={usageSettings.showDisabledProviders}
          sortMode={usageSettings.sortMode}
          disabled={codexbarSaving || usageIsSaving}
          onReorder={(orderedIds) => {
            if (usageSettings.sortMode === "custom") {
              void reorderCustomUsageProviders(orderedIds);
              return;
            }
            void reorderCodexbarProviders(orderedIds);
          }}
          onSetEnabled={(id, enabled) => void setCodexbarEnabled(id, enabled)}
        />

        <div className="flex flex-wrap gap-2 mt-3">
          <button
            type="button"
            className="option-card option-card--compact"
            onClick={() => void openCodexbarApp()}
          >
            Open CodexBar
          </button>
        </div>

        {(usageIsSaving || codexbarSaving) && (
          <div className="mt-2 text-xs text-[var(--text-muted)]">Saving...</div>
        )}
        {(usageError || codexbarError) && (
          <div className="mt-2 text-sm text-red-300">{usageError ?? codexbarError}</div>
        )}

        <p className="text-xs text-[var(--text-muted)] mt-4">
          Provider visibility and order: ~/.codexbar/config.json · Budget overlays: ~/.shep/config.yml
        </p>
      </section>

      {/* ── Updates ─────────────────────────────────────────── */}
      <section className="settings-section">
        <h2 className="section-label !p-0 settings-section__header">Updates</h2>

        {updateStatus === "available" && (
          <div className="settings-meta-grid mb-4" style={{ border: "1px solid rgba(122,162,247,0.3)", borderRadius: 8, padding: 12 }}>
            <div className="settings-meta-row">
              <span className="settings-meta-row__label">New version</span>
              <span>{availableVersion}</span>
            </div>
            {releaseNotesUrl && (
              <div className="settings-meta-row">
                <span className="settings-meta-row__label">Release notes</span>
                <button
                  className="text-sm underline text-[var(--text-secondary)] hover:text-[var(--text-primary)] bg-transparent border-0 cursor-pointer p-0"
                  onClick={() => import("../../lib/tauri").then((mod) => mod.openUrl(releaseNotesUrl))}
                >
                  View on GitHub
                </button>
              </div>
            )}
            <button
              className="btn-primary mt-2"
              onClick={() => void downloadAndInstall()}
            >
              Download &amp; Install
            </button>
          </div>
        )}

        {updateStatus === "downloading" && (
          <div className="mb-4">
            <div className="update-progress-track mb-2">
              <div className="update-progress-fill" style={{ width: `${downloadProgress}%` }} />
            </div>
            <div className="text-xs text-[var(--text-muted)]">Downloading... {downloadProgress}%</div>
          </div>
        )}

        {updateStatus === "ready" && (
          <div className="mb-4">
            <div className="text-sm text-[var(--text-secondary)] mb-2">Update downloaded and ready to install.</div>
            <button className="btn-primary" onClick={() => void restartApp()}>
              Restart Now
            </button>
          </div>
        )}

        {updateStatus === "error" && updateError && (
          <div className="text-sm text-red-300 mb-4">{updateError}</div>
        )}

        {updateStatus !== "downloading" && updateStatus !== "ready" && (
          <button
            className="btn-primary"
            disabled={updateStatus === "checking"}
            onClick={() => void checkForUpdate()}
          >
            {updateStatus === "checking" ? "Checking..." : "Check for Updates"}
          </button>
        )}

        {updateStatus === "idle" && hasChecked && (
          <div className="text-xs text-[var(--text-muted)] mt-2">You're on the latest version.</div>
        )}
      </section>

      {/* ── About ───────────────────────────────────────────── */}
      <section className="settings-section">
        <h2 className="section-label !p-0 settings-section__header">About</h2>

        {appMeta ? (
          <div className="settings-meta-grid">
            <div className="settings-meta-row">
              <span className="settings-meta-row__label">App</span>
              <span>{appMeta.name}</span>
            </div>
            <div className="settings-meta-row">
              <span className="settings-meta-row__label">Version</span>
              <span>{appMeta.version}</span>
            </div>
            <div className="settings-meta-row">
              <span className="settings-meta-row__label">Identifier</span>
              <span>{appMeta.identifier}</span>
            </div>
            <div className="settings-meta-row">
              <span className="settings-meta-row__label">Tauri</span>
              <span>{appMeta.tauriVersion}</span>
            </div>
          </div>
        ) : appMetaError ? (
          <div className="mt-2 text-sm text-red-300">{appMetaError}</div>
        ) : (
          <div className="mt-2 text-xs text-[var(--text-muted)]">Loading app info...</div>
        )}

        <p className="text-xs text-[var(--text-muted)] mt-4 max-w-lg leading-5">
          For tester reports, include the app version, what you were doing, and whether the issue happened in a packaged build or dev mode.
        </p>
      </section>
    </div>
  );
}
