import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Loader2,
  Moon,
  Sparkles,
  Sun,
  User,
  UserPlus,
} from 'lucide-react';
import { motion } from 'motion/react';
import { COURSE_CONFIG } from '../config/appConfig';
import { useApp } from '../context/AppContext';
import {
  fetchPortalSettingsFromSheet,
  getConfiguredSheetsUrl,
  loadLocalPortalSettings,
  registerStudentSelfService,
  verifyStudentFromSheet,
} from '../services/sheetsSync';
import { Student } from '../types';
import {
  ACCESS_CODE_MAX_LENGTH,
  ACCESS_CODE_MIN_LENGTH,
  generateFriendlyAccessCode,
  normalizeAccessCode,
} from '../utils/accessControl';

const LOGIN_SCROLL_ART = '/src/assets/images/neo_chinese_login_scroll_1795181947033.jpg';

type AuthTab = 'signin' | 'register';

export function LoginGate() {
  const { login, theme, toggleTheme } = useApp();

  const [activeTab, setActiveTab] = useState<AuthTab>('signin');
  const [selfRegEnabled, setSelfRegEnabled] = useState<boolean>(
    () => loadLocalPortalSettings().selfRegistrationEnabled
  );

  // Sign-In state
  const [nameInput, setNameInput] = useState('');
  const [codeInput, setCodeInput] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);

  // Self-Registration state
  const [regNameInput, setRegNameInput] = useState('');
  const [regCodeInput, setRegCodeInput] = useState('');
  const [regErrorMsg, setRegErrorMsg] = useState('');
  const [isRegistering, setIsRegistering] = useState(false);
  const [registeredStudent, setRegisteredStudent] = useState<Student | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [autoLoginSeconds, setAutoLoginSeconds] = useState(5);
  const hasAutoLoggedInRef = useRef(false);

  const [imageError, setImageError] = useState(false);

  // Sync instructor self-registration toggle from Google Sheets on mount
  useEffect(() => {
    let active = true;
    fetchPortalSettingsFromSheet().then((settings) => {
      if (!active) return;
      setSelfRegEnabled(settings.selfRegistrationEnabled);
      if (!settings.selfRegistrationEnabled) {
        setActiveTab((prev) => (prev === 'register' ? 'signin' : prev));
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Automatic sign-in countdown after successful self-registration
  useEffect(() => {
    if (!registeredStudent) return;
    hasAutoLoggedInRef.current = false;
    setAutoLoginSeconds(5);

    const intervalId = window.setInterval(() => {
      setAutoLoginSeconds((prev) => {
        if (prev <= 1) {
          window.clearInterval(intervalId);
          if (!hasAutoLoggedInRef.current) {
            hasAutoLoggedInRef.current = true;
            login(registeredStudent.name, registeredStudent.code, registeredStudent);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [registeredStudent, login]);

  const handleEnterPortalNow = () => {
    if (!registeredStudent || hasAutoLoggedInRef.current) return;
    hasAutoLoggedInRef.current = true;
    login(registeredStudent.name, registeredStudent.code, registeredStudent);
  };

  const handleCopyRegisteredCode = async () => {
    if (!registeredStudent) return;
    const text = registeredStudent.code;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        setCopiedCode(true);
        window.setTimeout(() => setCopiedCode(false), 2200);
        return;
      }
    } catch {
      // Fallback below
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2200);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleGenerateCode = () => {
    setRegErrorMsg('');
    setRegCodeInput(generateFriendlyAccessCode(COURSE_CONFIG.courseCodePrefix));
  };

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isVerifying) return;
    setErrorMsg('');

    const cleanedName = nameInput.trim().replace(/\s+/g, ' ');
    const cleanedCode = codeInput.trim();

    if (!cleanedName || !cleanedCode) {
      setErrorMsg('Please enter both your student name and access code.');
      return;
    }

    setIsVerifying(true);
    try {
      const configuredUrl = getConfiguredSheetsUrl();
      const verification = await verifyStudentFromSheet(cleanedName, cleanedCode);

      if (verification.status === 'device_locked' || verification.status === 'banned') {
        setErrorMsg(verification.message);
        return;
      }

      if (verification.status !== 'ok') {
        if (!configuredUrl) {
          setErrorMsg(
            'The portal is not yet connected to a Google Sheets backend. Ask your instructor to configure the sync URL first.'
          );
          return;
        }
        setErrorMsg(
          'Unable to verify your credentials. Please check that your name and access code match your instructor’s roster.'
        );
        return;
      }

      const success = login(
        verification.student.name,
        verification.student.code,
        verification.student
      );
      if (!success) {
        setErrorMsg(
          'Unable to verify your credentials. Please check that your name and access code match your instructor’s roster.'
        );
      }
    } finally {
      setIsVerifying(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isRegistering) return;
    setRegErrorMsg('');

    if (!selfRegEnabled) {
      setRegErrorMsg(
        'Self-registration is currently disabled by your instructor. Please contact your teacher for an access code.'
      );
      return;
    }

    setIsRegistering(true);
    try {
      const result = await registerStudentSelfService(regNameInput, regCodeInput);

      if (result.status === 'disabled') {
        setSelfRegEnabled(false);
        setRegErrorMsg(result.message);
        return;
      }

      if (result.status !== 'ok') {
        setRegErrorMsg(result.message);
        return;
      }

      setRegisteredStudent(result.student);
    } finally {
      setIsRegistering(false);
    }
  };

  const switchTab = (next: AuthTab) => {
    if (next === 'register' && !selfRegEnabled) return;
    setActiveTab(next);
    setErrorMsg('');
    setRegErrorMsg('');
  };

  return (
    <div className="min-h-screen paper-lattice bg-[#F9F6F0] dark:bg-[#121110] text-[#1C1917] dark:text-[#F5F2EB] flex flex-col">
      {/* Minimal top header with theme toggle */}
      <div className="mx-auto w-full max-w-6xl px-6 py-5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="cinnabar-seal font-hanzi w-9 h-9 flex items-center justify-center text-base font-bold rounded-[3px]"
          >
            汉
          </span>
          <span className="text-base sm:text-lg font-bold">
            HSK 3.0 Level 1 Practice Portal
          </span>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
          className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-md border border-[#1C1917]/15 dark:border-[#F5F2EB]/15 bg-white dark:bg-[#1E1C1A] text-xs font-semibold hover:border-[#B91C1C]/40 dark:hover:border-[#EF4444]/40 transition-colors"
        >
          {theme === 'light' ? (
            <>
              <Moon className="w-4 h-4" />
              <span>Ink Dark</span>
            </>
          ) : (
            <>
              <Sun className="w-4 h-4 text-[#F59E0B]" />
              <span>Rice Paper</span>
            </>
          )}
        </button>
      </div>

      {/* Split Login / Self-Registration Card */}
      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 pb-12 pt-4">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="neo-frame w-full max-w-4xl rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch shadow-sm"
        >
          {/* Form Column */}
          <div className="lg:col-span-7 p-7 sm:p-10 flex flex-col justify-between bg-white dark:bg-[#1E1C1A]">
            <div>
              <div className="flex items-center gap-2 text-xs text-[#57534E] dark:text-[#A8A29E] mb-4">
                <span>Foundational Curriculum</span>
                <span aria-hidden="true">·</span>
                <span>HSK 3.0</span>
                <span aria-hidden="true">·</span>
                <span>{COURSE_CONFIG.totalChapters} Chapters</span>
              </div>

              {/* Confirmation Card after Successful Registration */}
              {registeredStudent ? (
                <div className="space-y-6 py-2">
                  <div className="inline-flex items-center gap-2 text-[#15803D] dark:text-[#4ADE80] text-sm font-bold">
                    <CheckCircle2 className="w-5 h-5" />
                    <span>Registration Complete</span>
                  </div>

                  <div>
                    <h1 className="text-2xl sm:text-3xl font-bold text-[#1C1917] dark:text-[#F5F2EB] leading-snug mb-2">
                      Welcome, {registeredStudent.name}
                    </h1>
                    <p className="text-sm text-[#57534E] dark:text-[#A8A29E] leading-relaxed">
                      Save your personal access code below. You will need it whenever you sign in
                      on this device or a second device (up to {COURSE_CONFIG.maxBoundDevices}{' '}
                      devices per account).
                    </p>
                  </div>

                  <div className="rounded-xl border border-[#15803D]/30 dark:border-[#4ADE80]/30 bg-[#15803D]/5 dark:bg-[#4ADE80]/10 p-5 space-y-3">
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <div>
                        <div className="text-xs font-semibold uppercase tracking-wider text-[#57534E] dark:text-[#A8A29E]">
                          Your Access Code
                        </div>
                        <div
                          dir="ltr"
                          className="mt-1 font-mono text-2xl sm:text-3xl font-bold tracking-wider text-[#1C1917] dark:text-[#F5F2EB] select-all"
                        >
                          {registeredStudent.code}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={handleCopyRegisteredCode}
                        className="inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[40px] rounded-lg border border-[#1C1917]/15 dark:border-[#F5F2EB]/20 bg-white dark:bg-[#1E1C1A] text-xs font-bold text-[#1C1917] dark:text-[#F5F2EB] hover:border-[#B91C1C]/40 dark:hover:border-[#EF4444]/40 transition-colors"
                      >
                        {copiedCode ? (
                          <>
                            <Check className="w-4 h-4 text-[#15803D] dark:text-[#4ADE80]" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-4 h-4" />
                            <span>Copy Code</span>
                          </>
                        )}
                      </button>
                    </div>

                    <div className="pt-2 border-t border-[#1C1917]/10 dark:border-[#F5F2EB]/10 text-xs text-[#57534E] dark:text-[#A8A29E] flex items-center justify-between gap-2 flex-wrap">
                      <span>
                        Student: <strong className="text-[#1C1917] dark:text-[#F5F2EB]">{registeredStudent.name}</strong>
                      </span>
                      <span>
                        Starting access: Chapter{' '}
                        {registeredStudent.unlockedAccess?.chapters.join(', ') || '1'}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <button
                      type="button"
                      onClick={handleEnterPortalNow}
                      className="w-full py-3 px-6 min-h-[46px] rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] dark:bg-[#EF4444] dark:hover:bg-[#DC2626] text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#B91C1C] dark:focus-visible:ring-[#EF4444]"
                    >
                      <span>Continue to Practice Portal</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <p className="text-center text-xs text-[#57534E] dark:text-[#A8A29E] tabular-nums">
                      Signing you in automatically in {autoLoginSeconds}s...
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  {/* Mode Toggle Tabs */}
                  {selfRegEnabled && (
                    <div
                      role="tablist"
                      aria-label="Account access mode"
                      className="grid grid-cols-2 p-1 rounded-lg bg-[#F9F6F0] dark:bg-[#121110] border border-[#1C1917]/10 dark:border-[#F5F2EB]/12 mb-6"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === 'signin'}
                        onClick={() => switchTab('signin')}
                        className={`py-2.5 px-3 rounded-md text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors ${
                          activeTab === 'signin'
                            ? 'bg-white dark:bg-[#262320] text-[#1C1917] dark:text-[#F5F2EB] shadow-xs border border-[#1C1917]/10 dark:border-[#F5F2EB]/15'
                            : 'text-[#57534E] dark:text-[#A8A29E] hover:text-[#1C1917] dark:hover:text-[#F5F2EB]'
                        }`}
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>Sign In</span>
                      </button>

                      <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === 'register'}
                        onClick={() => switchTab('register')}
                        className={`py-2.5 px-3 rounded-md text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors ${
                          activeTab === 'register'
                            ? 'bg-white dark:bg-[#262320] text-[#1C1917] dark:text-[#F5F2EB] shadow-xs border border-[#1C1917]/10 dark:border-[#F5F2EB]/15'
                            : 'text-[#57534E] dark:text-[#A8A29E] hover:text-[#1C1917] dark:hover:text-[#F5F2EB]'
                        }`}
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>New Student Registration</span>
                      </button>
                    </div>
                  )}

                  {activeTab === 'signin' ? (
                    <>
                      <h1 className="text-2xl sm:text-3xl font-bold text-[#1C1917] dark:text-[#F5F2EB] leading-snug mb-2">
                        Student Sign In
                      </h1>
                      <p className="text-sm text-[#57534E] dark:text-[#A8A29E] leading-relaxed mb-7">
                        Enter your registered name and personal access code to continue training and
                        sync your study analytics.
                      </p>

                      <form onSubmit={handleSignInSubmit} className="space-y-5" noValidate>
                        <div>
                          <label
                            htmlFor="student-name"
                            className="block text-sm font-semibold text-[#1C1917] dark:text-[#F5F2EB] mb-2"
                          >
                            Student Name
                          </label>
                          <div className="relative">
                            <User
                              aria-hidden="true"
                              className="w-4 h-4 text-[#57534E] dark:text-[#A8A29E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                            />
                            <input
                              id="student-name"
                              type="text"
                              value={nameInput}
                              disabled={isVerifying}
                              onChange={(e) => setNameInput(e.target.value)}
                              placeholder="e.g., Alex Morgan"
                              autoComplete="username"
                              className="w-full pl-10 pr-4 py-3 rounded-lg border border-[#1C1917]/15 dark:border-[#F5F2EB]/15 bg-[#F9F6F0]/60 dark:bg-[#121110] text-[#1C1917] dark:text-[#F5F2EB] placeholder:text-[#57534E]/60 dark:placeholder:text-[#A8A29E]/50 text-sm focus:outline-none focus:border-[#B91C1C] dark:focus:border-[#EF4444] focus:ring-2 focus:ring-[#B91C1C]/15 dark:focus:ring-[#EF4444]/20 transition-colors disabled:opacity-60"
                            />
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor="student-code"
                            className="block text-sm font-semibold text-[#1C1917] dark:text-[#F5F2EB] mb-2"
                          >
                            Access Code
                          </label>
                          <div className="relative">
                            <KeyRound
                              aria-hidden="true"
                              className="w-4 h-4 text-[#57534E] dark:text-[#A8A29E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                            />
                            <input
                              id="student-code"
                              type="password"
                              value={codeInput}
                              disabled={isVerifying}
                              onChange={(e) => setCodeInput(e.target.value)}
                              placeholder="Enter your assigned access code"
                              autoComplete="current-password"
                              className="w-full pl-10 pr-4 py-3 rounded-lg border border-[#1C1917]/15 dark:border-[#F5F2EB]/15 bg-[#F9F6F0]/60 dark:bg-[#121110] text-[#1C1917] dark:text-[#F5F2EB] placeholder:text-[#57534E]/60 dark:placeholder:text-[#A8A29E]/50 text-sm tabular-nums focus:outline-none focus:border-[#B91C1C] dark:focus:border-[#EF4444] focus:ring-2 focus:ring-[#B91C1C]/15 dark:focus:ring-[#EF4444]/20 transition-colors disabled:opacity-60"
                            />
                          </div>
                        </div>

                        {errorMsg && (
                          <div
                            role="alert"
                            className="flex items-start gap-2.5 p-3.5 rounded-lg border border-[#B91C1C]/30 dark:border-[#EF4444]/35 bg-[#B91C1C]/8 dark:bg-[#EF4444]/12 text-[#B91C1C] dark:text-[#EF4444] text-sm"
                          >
                            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                            <span>{errorMsg}</span>
                          </div>
                        )}

                        <button
                          type="submit"
                          disabled={isVerifying}
                          className="w-full py-3 px-6 min-h-[46px] rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] dark:bg-[#EF4444] dark:hover:bg-[#DC2626] text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#B91C1C] dark:focus-visible:ring-[#EF4444] disabled:opacity-70 disabled:cursor-wait"
                        >
                          {isVerifying ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" />
                              <span>Verifying credentials...</span>
                            </>
                          ) : (
                            <span>Enter Practice Portal</span>
                          )}
                        </button>
                      </form>
                    </>
                  ) : (
                    <>
                      <h1 className="text-2xl sm:text-3xl font-bold text-[#1C1917] dark:text-[#F5F2EB] leading-snug mb-2">
                        Create Student Account
                      </h1>
                      <p className="text-sm text-[#57534E] dark:text-[#A8A29E] leading-relaxed mb-7">
                        Register with your full name and choose a personal access code (or generate
                        one) to begin Chapter {COURSE_CONFIG.initialAllowedChapters.join(', ')}{' '}
                        immediately.
                      </p>

                      <form onSubmit={handleRegisterSubmit} className="space-y-5" noValidate>
                        <div>
                          <label
                            htmlFor="reg-student-name"
                            className="block text-sm font-semibold text-[#1C1917] dark:text-[#F5F2EB] mb-2"
                          >
                            Full Name
                          </label>
                          <div className="relative">
                            <User
                              aria-hidden="true"
                              className="w-4 h-4 text-[#57534E] dark:text-[#A8A29E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                            />
                            <input
                              id="reg-student-name"
                              type="text"
                              value={regNameInput}
                              disabled={isRegistering}
                              maxLength={80}
                              onChange={(e) => setRegNameInput(e.target.value)}
                              placeholder="e.g., Alex Morgan"
                              autoComplete="name"
                              className="w-full pl-10 pr-4 py-3 rounded-lg border border-[#1C1917]/15 dark:border-[#F5F2EB]/15 bg-[#F9F6F0]/60 dark:bg-[#121110] text-[#1C1917] dark:text-[#F5F2EB] placeholder:text-[#57534E]/60 dark:placeholder:text-[#A8A29E]/50 text-sm focus:outline-none focus:border-[#B91C1C] dark:focus:border-[#EF4444] focus:ring-2 focus:ring-[#B91C1C]/15 dark:focus:ring-[#EF4444]/20 transition-colors disabled:opacity-60"
                            />
                          </div>
                        </div>

                        <div>
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <label
                              htmlFor="reg-student-code"
                              className="block text-sm font-semibold text-[#1C1917] dark:text-[#F5F2EB]"
                            >
                              Choose Access Code
                            </label>
                            <button
                              type="button"
                              onClick={handleGenerateCode}
                              disabled={isRegistering}
                              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#B91C1C] dark:text-[#EF4444] hover:underline disabled:opacity-60"
                            >
                              <Sparkles className="w-3.5 h-3.5" />
                              <span>Generate Code</span>
                            </button>
                          </div>

                          <div className="relative">
                            <KeyRound
                              aria-hidden="true"
                              className="w-4 h-4 text-[#57534E] dark:text-[#A8A29E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                            />
                            <input
                              id="reg-student-code"
                              type="text"
                              dir="ltr"
                              value={regCodeInput}
                              disabled={isRegistering}
                              maxLength={ACCESS_CODE_MAX_LENGTH}
                              onChange={(e) =>
                                setRegCodeInput(normalizeAccessCode(e.target.value))
                              }
                              placeholder="e.g., HSK-4829 or ALEX2026"
                              autoComplete="off"
                              className="w-full pl-10 pr-4 py-3 rounded-lg border border-[#1C1917]/15 dark:border-[#F5F2EB]/15 bg-[#F9F6F0]/60 dark:bg-[#121110] text-[#1C1917] dark:text-[#F5F2EB] placeholder:text-[#57534E]/60 dark:placeholder:text-[#A8A29E]/50 text-sm font-mono uppercase tracking-wide focus:outline-none focus:border-[#B91C1C] dark:focus:border-[#EF4444] focus:ring-2 focus:ring-[#B91C1C]/15 dark:focus:ring-[#EF4444]/20 transition-colors disabled:opacity-60"
                            />
                          </div>
                          <p className="mt-1.5 text-xs text-[#57534E] dark:text-[#A8A29E]">
                            {ACCESS_CODE_MIN_LENGTH}–{ACCESS_CODE_MAX_LENGTH} characters (letters,
                            numbers, hyphens, or underscores). Binds automatically to this device
                            (up to {COURSE_CONFIG.maxBoundDevices} devices max).
                          </p>
                        </div>

                        {regErrorMsg && (
                          <div
                            role="alert"
                            className="flex items-start gap-2.5 p-3.5 rounded-lg border border-[#B91C1C]/30 dark:border-[#EF4444]/35 bg-[#B91C1C]/8 dark:bg-[#EF4444]/12 text-[#B91C1C] dark:text-[#EF4444] text-sm"
                          >
                            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                            <span>{regErrorMsg}</span>
                          </div>
                        )}

                        <button
                          type="submit"
                          disabled={isRegistering}
                          className="w-full py-3 px-6 min-h-[46px] rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] dark:bg-[#EF4444] dark:hover:bg-[#DC2626] text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#B91C1C] dark:focus-visible:ring-[#EF4444] disabled:opacity-70 disabled:cursor-wait"
                        >
                          {isRegistering ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" />
                              <span>Creating account...</span>
                            </>
                          ) : (
                            <>
                              <UserPlus className="w-4 h-4" />
                              <span>Create Account &amp; Start Learning</span>
                            </>
                          )}
                        </button>
                      </form>
                    </>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Ink Scroll Artwork Column */}
          <div className="lg:col-span-5 relative min-h-[240px] lg:min-h-full bg-[#F2ECE1] dark:bg-[#181614] border-t lg:border-t-0 lg:border-l border-[#1C1917]/10 dark:border-[#F5F2EB]/10 overflow-hidden">
            {!imageError ? (
              <img
                src={LOGIN_SCROLL_ART}
                alt="Traditional Chinese ink wash illustration of bamboo and plum blossoms"
                referrerPolicy="no-referrer"
                onError={() => setImageError(true)}
                className="w-full h-full object-cover dark:opacity-80"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center">
                <div className="cinnabar-seal font-hanzi w-20 h-20 flex items-center justify-center text-4xl font-bold rounded-sm mb-4">
                  学
                </div>
                <p className="font-hanzi text-2xl text-[#1C1917] dark:text-[#F5F2EB]">
                  学而时习之
                </p>
              </div>
            )}

            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#121110]/85 via-[#121110]/45 to-transparent p-6 text-[#F5F2EB]">
              <p className="font-hanzi text-xl tracking-wide mb-1">千里之行，始于足下</p>
              <p className="text-xs text-[#F5F2EB]/85 leading-relaxed">
                A journey of a thousand miles begins with a single step — structured daily practice
                for HSK Level 1 mastery.
              </p>
            </div>
          </div>
        </motion.div>
      </main>
    </div>
  );
}
