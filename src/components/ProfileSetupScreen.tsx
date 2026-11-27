import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogIn,
  Mail,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import {
  changeAccountPassword,
  loginWithEmail,
  registerWithEmail,
  requestPasswordReset,
} from '../game/apiClient';
import {
  AVATAR_OPTIONS,
  getAvatarOption,
  getInitials,
  localChangePassword,
  localLoginAccount,
  localRegisterAccount,
  localResetPassword,
  normalizeHandle,
  TEMP_RESET_PASSWORD,
} from '../game/profile';
import type { AvatarId, PlayerProfile } from '../game/types';
import { GameLogo } from './GameLogo';

export type AuthView = 'signin' | 'signup' | 'forgot' | 'change-password';

interface ProfileSetupScreenProps {
  activeProfile: PlayerProfile | null;
  mode?: 'onboarding' | 'manage';
  initialView?: AuthView;
  onAuthenticated: (profile: PlayerProfile) => void;
  onBack: () => void;
}

export const ProfileSetupScreen: React.FC<ProfileSetupScreenProps> = ({
  activeProfile,
  mode = 'onboarding',
  initialView = 'signup',
  onAuthenticated,
  onBack,
}) => {
  const [view, setView] = useState<AuthView>(initialView);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoBanner, setInfoBanner] = useState<string | null>(null);

  // Sign Up state (preserves the full scholar profile creator)
  const [displayName, setDisplayName] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [handle, setHandle] = useState('');
  const [school, setSchool] = useState('');
  const [avatarId, setAvatarId] = useState<AvatarId>('gold-crest');

  // Sign In state
  const [loginEmail, setLoginEmail] = useState(activeProfile?.email ?? '');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Forgot Password & Set New Password state
  const [resetEmail, setResetEmail] = useState(activeProfile?.email ?? '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);

  useEffect(() => {
    setView(initialView);
    setError(null);
    if (initialView === 'change-password') {
      if (activeProfile?.email) setResetEmail(activeProfile.email);
      setInfoBanner(
        `Your password was reset to ${TEMP_RESET_PASSWORD}. Please choose a new password to continue.`,
      );
    }
  }, [initialView, activeProfile?.email]);

  const selectedAvatar = getAvatarOption(avatarId);
  const previewName = displayName.trim() || activeProfile?.displayName || 'Your Scholar Name';
  const previewHandle = normalizeHandle(
    handle,
    displayName.trim() || activeProfile?.displayName || 'scholar',
  );
  const previewEmail =
    (view === 'signup' ? signupEmail : view === 'signin' ? loginEmail : resetEmail).trim() ||
    activeProfile?.email ||
    'scholar@academy.edu';
  const previewSchool = school.trim() || activeProfile?.school || 'Sovereign Academy';

  const switchView = (next: AuthView) => {
    setView(next);
    setError(null);
    if (next !== 'change-password') {
      setInfoBanner(null);
    }
  };

  const handleSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = displayName.trim();
    const trimmedEmail = signupEmail.trim().toLowerCase();
    if (trimmedName.length < 2) {
      setError('Please enter a scholar name with at least 2 characters.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (signupPassword.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const apiRes = await registerWithEmail({
        displayName: trimmedName,
        email: trimmedEmail,
        password: signupPassword,
        handle,
        school,
        avatarId,
      });

      if (apiRes.ok && apiRes.data) {
        onAuthenticated(apiRes.data.profile);
        return;
      }

      if (!apiRes.offline) {
        setError(apiRes.error ?? 'Could not create account.');
        return;
      }

      const localRes = await localRegisterAccount({
        displayName: trimmedName,
        email: trimmedEmail,
        password: signupPassword,
        handle,
        school,
        avatarId,
      });
      if (!localRes.ok) {
        setError(localRes.error);
        return;
      }
      onAuthenticated(localRes.profile);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = loginEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (loginPassword.length < 6) {
      setError('Please enter your password (at least 6 characters).');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const apiRes = await loginWithEmail(trimmedEmail, loginPassword);
      if (apiRes.ok && apiRes.data) {
        if (apiRes.data.mustChangePassword) {
          setResetEmail(trimmedEmail);
          setCurrentPassword(loginPassword);
          setNewPassword('');
          setConfirmPassword('');
          setInfoBanner(
            `You signed in with temporary password ${TEMP_RESET_PASSWORD}. Please set a new password to continue.`,
          );
          setView('change-password');
          return;
        }
        onAuthenticated(apiRes.data.profile);
        return;
      }

      if (!apiRes.offline) {
        setError(apiRes.error ?? 'Incorrect email address or password.');
        return;
      }

      const localRes = await localLoginAccount(trimmedEmail, loginPassword);
      if (!localRes.ok) {
        setError(localRes.error);
        return;
      }
      if (localRes.mustChangePassword) {
        setResetEmail(trimmedEmail);
        setCurrentPassword(loginPassword);
        setNewPassword('');
        setConfirmPassword('');
        setInfoBanner(
          `You signed in with temporary password ${TEMP_RESET_PASSWORD}. Please set a new password to continue.`,
        );
        setView('change-password');
        return;
      }
      onAuthenticated(localRes.profile);
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = resetEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmedEmail)) {
      setError('Please enter the email address associated with your account.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const apiRes = await requestPasswordReset(trimmedEmail);
      if (apiRes.ok && apiRes.data) {
        setResetEmail(trimmedEmail);
        setCurrentPassword(apiRes.data.temporaryPassword);
        setNewPassword('');
        setConfirmPassword('');
        setInfoBanner(
          `Password for ${trimmedEmail} has been reset to "${apiRes.data.temporaryPassword}". Please provide your new password below.`,
        );
        setView('change-password');
        return;
      }

      if (!apiRes.offline) {
        setError(apiRes.error ?? 'Could not reset password for that email.');
        return;
      }

      const localRes = await localResetPassword(trimmedEmail);
      if (!localRes.ok) {
        setError(localRes.error);
        return;
      }
      setResetEmail(trimmedEmail);
      setCurrentPassword(localRes.temporaryPassword);
      setNewPassword('');
      setConfirmPassword('');
      setInfoBanner(
        `Password for ${trimmedEmail} has been reset to "${localRes.temporaryPassword}". Please provide your new password below.`,
      );
      setView('change-password');
    } finally {
      setSubmitting(false);
    }
  };

  const handleChangePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = resetEmail.trim().toLowerCase();
    if (newPassword.length < 6) {
      setError('Your new password must be at least 6 characters long.');
      return;
    }
    if (newPassword === TEMP_RESET_PASSWORD) {
      setError(`Please choose a new password different from ${TEMP_RESET_PASSWORD}.`);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const apiRes = await changeAccountPassword({
        ...(trimmedEmail ? { email: trimmedEmail } : {}),
        currentPassword: currentPassword || TEMP_RESET_PASSWORD,
        newPassword,
      });

      if (apiRes.ok && apiRes.data) {
        setInfoBanner(null);
        onAuthenticated(apiRes.data.profile);
        return;
      }

      if (!apiRes.offline) {
        setError(apiRes.error ?? 'Unable to update password.');
        return;
      }

      const localRes = await localChangePassword(
        trimmedEmail,
        currentPassword || TEMP_RESET_PASSWORD,
        newPassword,
      );
      if (!localRes.ok) {
        setError(localRes.error);
        return;
      }
      setInfoBanner(null);
      onAuthenticated(localRes.profile);
    } finally {
      setSubmitting(false);
    }
  };

  const headingText =
    view === 'signin'
      ? 'Sign In to Your Arena Account'
      : view === 'forgot'
        ? 'Reset Your Password'
        : view === 'change-password'
          ? 'Create a New Password'
          : 'Create Your Arena Profile';

  const subtitleText =
    view === 'signin'
      ? 'Sign in with your email address and password. You will remain logged in until you choose to sign out.'
      : view === 'forgot'
        ? `Enter your registered email address to reset your password to ${TEMP_RESET_PASSWORD}, then set a new password.`
        : view === 'change-password'
          ? 'Your temporary reset password is active. Choose a new personal password to unlock your account.'
          : 'Your profile tracks your Exam Marks, Fastest-Fingers speed points, and rankings on both leaderboards.';

  return (
    <div
      data-testid="profile-setup-screen"
      className="fixed inset-0 z-20 flex flex-col justify-between p-5 sm:p-8 lg:px-12 lg:py-8 pointer-events-auto overflow-y-auto pps-scroll"
      style={{
        background:
          'linear-gradient(105deg, rgba(3, 12, 21, 0.96) 0%, rgba(5, 18, 32, 0.92) 48%, rgba(7, 24, 42, 0.65) 100%)',
      }}
    >
      {/* Top Masthead */}
      <header className="flex items-center justify-between gap-4 pps-reveal">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-lg border border-white/14 bg-[#091E35]/85 hover:bg-[#132B4B] hover:border-[#B09555]/70 px-3 py-1.5 text-xs font-mono-tech text-[#F2EEE6]/80 hover:text-[#F2EEE6] transition cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-[#D1B675]" />
          <span>{mode === 'manage' ? 'Back to Main Menu' : 'Back to Welcome'}</span>
        </button>

        <div className="inline-flex items-center gap-2 text-[11px] font-mono-tech uppercase tracking-[0.24em] text-[#D1B675]">
          <GameLogo className="w-5 h-5 shrink-0" ariaLabel="Cyber-Exam Arena icon" />
          <span className="hidden sm:inline">Cyber-Exam Arena Registry</span>
        </div>
      </header>

      {/* Main Content Card */}
      <main className="my-auto w-full max-w-[940px] mx-auto py-5">
        <div className="pps-reveal mb-5">
          {mode === 'onboarding' && (
            <div className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-[#07182A]/85 px-3 py-1 text-[10px] font-mono-tech uppercase tracking-[0.18em] text-[#F2EEE6]/65 mb-3">
              <span className="text-[#34C759]">01 Welcome ✓</span>
              <span className="text-white/25">→</span>
              <span className="text-[#D1B675] font-bold">02 Account &amp; Profile</span>
              <span className="text-white/25">→</span>
              <span>03 Main Menu</span>
            </div>
          )}

          <h1 className="font-editorial text-3xl sm:text-4xl font-semibold text-[#F2EEE6] leading-tight">
            {headingText}
          </h1>
          <p className="text-sm text-[#F2EEE6]/70 mt-1 max-w-2xl">{subtitleText}</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left / Main Column: Auth Tabs & Active Form */}
          <div className="lg:col-span-7 pps-glass-elevated rounded-2xl p-5 sm:p-6">
            {/* Primary Auth Mode Switcher */}
            <div className="flex flex-wrap items-center gap-2 mb-5 pb-4 border-b border-white/10">
              <button
                type="button"
                data-testid="auth-tab-signin"
                onClick={() => switchView('signin')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-mono-tech font-semibold border transition cursor-pointer ${
                  view === 'signin'
                    ? 'bg-[#132B4B] border-[#B09555] text-[#D1B675]'
                    : 'bg-transparent border-white/10 text-[#F2EEE6]/65 hover:text-[#F2EEE6]'
                }`}
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign In with Email
              </button>
              <button
                type="button"
                data-testid="auth-tab-signup"
                onClick={() => switchView('signup')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-mono-tech font-semibold border transition cursor-pointer ${
                  view === 'signup'
                    ? 'bg-[#132B4B] border-[#B09555] text-[#D1B675]'
                    : 'bg-transparent border-white/10 text-[#F2EEE6]/65 hover:text-[#F2EEE6]'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                Sign Up
              </button>
              {(view === 'forgot' || view === 'change-password') && (
                <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-mono-tech font-semibold border bg-[#132B4B] border-[#3DC5BD]/70 text-[#3DC5BD]">
                  <KeyRound className="w-3.5 h-3.5" />
                  {view === 'forgot' ? 'Reset Password' : 'New Password Required'}
                </span>
              )}
            </div>

            {infoBanner && (
              <div
                data-testid="auth-info-banner"
                role="status"
                className="mb-4 rounded-xl border border-[#3DC5BD]/50 bg-[#0A2C2E]/85 px-4 py-3 text-xs font-mono-tech text-[#99F6E4] leading-relaxed"
              >
                {infoBanner}
              </div>
            )}

            {/* VIEW 1: SIGN IN WITH EMAIL & PASSWORD */}
            {view === 'signin' && (
              <form onSubmit={handleSignInSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="signin-email"
                    className="block text-[10px] font-mono-tech uppercase tracking-[0.18em] text-[#D1B675] mb-1.5"
                  >
                    Email Address *
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#F2EEE6]/40 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="signin-email"
                      data-testid="signin-email-input"
                      type="email"
                      required
                      autoComplete="email"
                      value={loginEmail}
                      onChange={(e) => {
                        setLoginEmail(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="you@school.edu"
                      className="w-full rounded-lg border border-white/15 bg-[#07182A]/90 pl-10 pr-3.5 py-2.5 text-sm text-[#F2EEE6] placeholder:text-[#F2EEE6]/30 focus:border-[#D1B675] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="signin-password"
                      className="block text-[10px] font-mono-tech uppercase tracking-[0.18em] text-[#D1B675]"
                    >
                      Password *
                    </label>
                    <button
                      type="button"
                      data-testid="forgot-password-link"
                      onClick={() => {
                        setResetEmail(loginEmail);
                        switchView('forgot');
                      }}
                      className="text-[11px] font-mono-tech text-[#3DC5BD] hover:text-[#7CE0DA] underline-offset-2 hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#F2EEE6]/40 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="signin-password"
                      data-testid="signin-password-input"
                      type={showLoginPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={loginPassword}
                      onChange={(e) => {
                        setLoginPassword(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="Enter your password"
                      className="w-full rounded-lg border border-white/15 bg-[#07182A]/90 pl-10 pr-10 py-2.5 text-sm text-[#F2EEE6] placeholder:text-[#F2EEE6]/30 focus:border-[#D1B675] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPassword((v) => !v)}
                      aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#F2EEE6]/50 hover:text-[#F2EEE6] cursor-pointer"
                    >
                      {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {error && (
                  <p role="alert" data-testid="auth-error" className="text-xs font-mono-tech text-[#F8A596]">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  data-testid="signin-submit-btn"
                  className="pps-gold-cta w-full py-3.5 px-5 rounded-xl font-sans font-bold text-sm tracking-wide inline-flex items-center justify-center gap-2 active:scale-[0.99] transition cursor-pointer disabled:opacity-60"
                >
                  <span>{submitting ? 'Signing In...' : 'Sign In & Enter Main Menu'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <p className="text-center text-xs text-[#F2EEE6]/60 pt-1">
                  New to Cyber-Exam Arena?{' '}
                  <button
                    type="button"
                    onClick={() => switchView('signup')}
                    className="text-[#D1B675] font-semibold hover:underline cursor-pointer"
                  >
                    Create a scholar account
                  </button>
                </p>
              </form>
            )}

            {/* VIEW 2: SIGN UP (CREATE ACCOUNT) */}
            {view === 'signup' && (
              <form onSubmit={handleSignUpSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="profile-display-name"
                      className="block text-[10px] font-mono-tech uppercase tracking-[0.18em] text-[#D1B675] mb-1.5"
                    >
                      Scholar Name / Callsign *
                    </label>
                    <input
                      id="profile-display-name"
                      data-testid="profile-name-input"
                      type="text"
                      required
                      maxLength={28}
                      value={displayName}
                      onChange={(e) => {
                        setDisplayName(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="e.g. Ricardo Smart"
                      className="w-full rounded-lg border border-white/15 bg-[#07182A]/90 px-3.5 py-2.5 text-sm text-[#F2EEE6] placeholder:text-[#F2EEE6]/30 focus:border-[#D1B675] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="profile-handle"
                      className="block text-[10px] font-mono-tech uppercase tracking-[0.18em] text-[#F2EEE6]/60 mb-1.5"
                    >
                      Leaderboard Handle
                    </label>
                    <input
                      id="profile-handle"
                      data-testid="profile-handle-input"
                      type="text"
                      maxLength={20}
                      value={handle}
                      onChange={(e) => setHandle(e.target.value)}
                      placeholder={previewHandle}
                      className="w-full rounded-lg border border-white/15 bg-[#07182A]/90 px-3.5 py-2.5 text-sm font-mono-tech text-[#F2EEE6] placeholder:text-[#F2EEE6]/30 focus:border-[#D1B675] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="signup-email"
                      className="block text-[10px] font-mono-tech uppercase tracking-[0.18em] text-[#D1B675] mb-1.5"
                    >
                      Email Address *
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-[#F2EEE6]/40 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="signup-email"
                        data-testid="signup-email-input"
                        type="email"
                        required
                        autoComplete="email"
                        maxLength={120}
                        value={signupEmail}
                        onChange={(e) => {
                          setSignupEmail(e.target.value);
                          if (error) setError(null);
                        }}
                        placeholder="you@school.edu"
                        className="w-full rounded-lg border border-white/15 bg-[#07182A]/90 pl-9 pr-3 py-2.5 text-sm text-[#F2EEE6] placeholder:text-[#F2EEE6]/30 focus:border-[#D1B675] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="signup-password"
                      className="block text-[10px] font-mono-tech uppercase tracking-[0.18em] text-[#D1B675] mb-1.5"
                    >
                      Password *
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#F2EEE6]/40 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="signup-password"
                        data-testid="signup-password-input"
                        type={showSignupPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        autoComplete="new-password"
                        value={signupPassword}
                        onChange={(e) => {
                          setSignupPassword(e.target.value);
                          if (error) setError(null);
                        }}
                        placeholder="Min. 6 characters"
                        className="w-full rounded-lg border border-white/15 bg-[#07182A]/90 pl-9 pr-9 py-2.5 text-sm text-[#F2EEE6] placeholder:text-[#F2EEE6]/30 focus:border-[#D1B675] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowSignupPassword((v) => !v)}
                        aria-label={showSignupPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#F2EEE6]/50 hover:text-[#F2EEE6] cursor-pointer"
                      >
                        {showSignupPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="profile-school"
                    className="block text-[10px] font-mono-tech uppercase tracking-[0.18em] text-[#F2EEE6]/60 mb-1.5"
                  >
                    School / Institution (Optional)
                  </label>
                  <input
                    id="profile-school"
                    data-testid="profile-school-input"
                    type="text"
                    maxLength={36}
                    value={school}
                    onChange={(e) => setSchool(e.target.value)}
                    placeholder="e.g. Pretoria High School"
                    className="w-full rounded-lg border border-white/15 bg-[#07182A]/90 px-3.5 py-2.5 text-sm text-[#F2EEE6] placeholder:text-[#F2EEE6]/30 focus:border-[#D1B675] focus:outline-none"
                  />
                </div>

                <div>
                  <span className="block text-[10px] font-mono-tech uppercase tracking-[0.18em] text-[#F2EEE6]/60 mb-1.5">
                    Select Arena Crest
                  </span>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                    {AVATAR_OPTIONS.map((opt) => {
                      const active = avatarId === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setAvatarId(opt.id)}
                          title={opt.label}
                          aria-label={opt.label}
                          className={`relative flex flex-col items-center justify-center py-2.5 px-2 rounded-xl border transition cursor-pointer ${
                            active
                              ? 'border-[#D1B675] bg-[#132B4B] scale-[1.03]'
                              : 'border-white/10 bg-[#07182A]/80 hover:border-white/25'
                          }`}
                        >
                          <span
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-base border"
                            style={{
                              backgroundColor: opt.surfaceHex,
                              borderColor: opt.accentHex,
                              color: opt.accentHex,
                            }}
                          >
                            {opt.glyph}
                          </span>
                          {active && (
                            <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-[#D1B675] text-[#030C15] flex items-center justify-center">
                              <Check className="w-2.5 h-2.5 stroke-[3]" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {error && (
                  <p role="alert" data-testid="auth-error" className="text-xs font-mono-tech text-[#F8A596]">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  data-testid="profile-submit-btn"
                  className="pps-gold-cta w-full py-3.5 px-5 rounded-xl font-sans font-bold text-sm tracking-wide inline-flex items-center justify-center gap-2 active:scale-[0.99] transition cursor-pointer disabled:opacity-60"
                >
                  <span>
                    {submitting ? 'Creating Account...' : 'Create Account & Enter Main Menu'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            )}

            {/* VIEW 3: FORGOT PASSWORD (ENTER EMAIL -> RESET TO Password123) */}
            {view === 'forgot' && (
              <form onSubmit={handleForgotSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="forgot-email"
                    className="block text-[10px] font-mono-tech uppercase tracking-[0.18em] text-[#D1B675] mb-1.5"
                  >
                    Registered Email Address *
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#F2EEE6]/40 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="forgot-email"
                      data-testid="forgot-email-input"
                      type="email"
                      required
                      autoComplete="email"
                      value={resetEmail}
                      onChange={(e) => {
                        setResetEmail(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="you@school.edu"
                      className="w-full rounded-lg border border-white/15 bg-[#07182A]/90 pl-10 pr-3.5 py-2.5 text-sm text-[#F2EEE6] placeholder:text-[#F2EEE6]/30 focus:border-[#D1B675] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#07182A]/80 p-3.5 text-xs text-[#F2EEE6]/70 leading-relaxed">
                  Clicking reset will set your account password to{' '}
                  <span className="font-mono-tech font-bold text-[#D1B675]">
                    {TEMP_RESET_PASSWORD}
                  </span>{' '}
                  and immediately prompt you to choose a new personal password.
                </div>

                {error && (
                  <p role="alert" data-testid="auth-error" className="text-xs font-mono-tech text-[#F8A596]">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  data-testid="forgot-submit-btn"
                  className="pps-gold-cta w-full py-3.5 px-5 rounded-xl font-sans font-bold text-sm tracking-wide inline-flex items-center justify-center gap-2 active:scale-[0.99] transition cursor-pointer disabled:opacity-60"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>{submitting ? 'Resetting...' : `Reset Password to ${TEMP_RESET_PASSWORD}`}</span>
                </button>

                <button
                  type="button"
                  onClick={() => switchView('signin')}
                  className="w-full py-2 text-xs font-mono-tech text-[#F2EEE6]/65 hover:text-[#D1B675] transition cursor-pointer"
                >
                  Back to Sign In
                </button>
              </form>
            )}

            {/* VIEW 4: SET NEW PASSWORD (AFTER Password123 RESET) */}
            {view === 'change-password' && (
              <form onSubmit={handleChangePasswordSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="reset-account-email"
                    className="block text-[10px] font-mono-tech uppercase tracking-[0.18em] text-[#F2EEE6]/60 mb-1.5"
                  >
                    Account Email
                  </label>
                  <input
                    id="reset-account-email"
                    type="email"
                    required
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    className="w-full rounded-lg border border-white/15 bg-[#07182A]/70 px-3.5 py-2.5 text-sm font-mono-tech text-[#F2EEE6]/90 focus:border-[#D1B675] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="temp-password"
                    className="block text-[10px] font-mono-tech uppercase tracking-[0.18em] text-[#F2EEE6]/60 mb-1.5"
                  >
                    Temporary Password
                  </label>
                  <input
                    id="temp-password"
                    data-testid="change-current-password-input"
                    type="text"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder={TEMP_RESET_PASSWORD}
                    className="w-full rounded-lg border border-white/15 bg-[#07182A]/90 px-3.5 py-2.5 text-sm font-mono-tech text-[#D1B675] focus:border-[#D1B675] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="new-password"
                      className="block text-[10px] font-mono-tech uppercase tracking-[0.18em] text-[#D1B675] mb-1.5"
                    >
                      New Password *
                    </label>
                    <div className="relative">
                      <input
                        id="new-password"
                        data-testid="change-new-password-input"
                        type={showNewPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        autoComplete="new-password"
                        value={newPassword}
                        onChange={(e) => {
                          setNewPassword(e.target.value);
                          if (error) setError(null);
                        }}
                        placeholder="Choose a new password"
                        className="w-full rounded-lg border border-white/15 bg-[#07182A]/90 px-3.5 pr-9 py-2.5 text-sm text-[#F2EEE6] placeholder:text-[#F2EEE6]/30 focus:border-[#D1B675] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword((v) => !v)}
                        aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#F2EEE6]/50 hover:text-[#F2EEE6] cursor-pointer"
                      >
                        {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="confirm-new-password"
                      className="block text-[10px] font-mono-tech uppercase tracking-[0.18em] text-[#D1B675] mb-1.5"
                    >
                      Confirm New Password *
                    </label>
                    <input
                      id="confirm-new-password"
                      data-testid="change-confirm-password-input"
                      type={showNewPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="Re-enter new password"
                      className="w-full rounded-lg border border-white/15 bg-[#07182A]/90 px-3.5 py-2.5 text-sm text-[#F2EEE6] placeholder:text-[#F2EEE6]/30 focus:border-[#D1B675] focus:outline-none"
                    />
                  </div>
                </div>

                {error && (
                  <p role="alert" data-testid="auth-error" className="text-xs font-mono-tech text-[#F8A596]">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  data-testid="change-password-submit-btn"
                  className="pps-gold-cta w-full py-3.5 px-5 rounded-xl font-sans font-bold text-sm tracking-wide inline-flex items-center justify-center gap-2 active:scale-[0.99] transition cursor-pointer disabled:opacity-60"
                >
                  <span>{submitting ? 'Saving Password...' : 'Save New Password & Sign In'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            )}
          </div>

          {/* Right Column: Live Leaderboard Identity Card Preview */}
          <div className="lg:col-span-5 space-y-3.5">
            <div className="pps-glass rounded-2xl p-5 border border-[#B09555]/35 relative overflow-hidden">
              <div
                className="absolute inset-x-0 top-0 h-[2px]"
                style={{
                  background: `linear-gradient(90deg, transparent, ${selectedAvatar.accentHex}, #D1B675, transparent)`,
                }}
              />
              <div className="text-[10px] font-mono-tech uppercase tracking-[0.22em] text-[#D1B675] mb-3">
                Leaderboard Identity Card
              </div>

              <div className="flex items-center gap-3.5 mb-4">
                <div
                  className="w-14 h-14 rounded-2xl flex items-center justify-center font-mono-tech font-bold text-lg border-2 shrink-0"
                  style={{
                    backgroundColor: selectedAvatar.surfaceHex,
                    borderColor: selectedAvatar.accentHex,
                    color: selectedAvatar.accentHex,
                  }}
                >
                  {previewName !== 'Your Scholar Name' ? getInitials(previewName) : selectedAvatar.glyph}
                </div>
                <div className="min-w-0">
                  <div className="font-editorial text-xl font-semibold text-[#F2EEE6] truncate">
                    {previewName}
                  </div>
                  <div className="text-xs font-mono-tech text-[#3DC5BD] truncate">
                    {previewHandle}
                  </div>
                  <div className="text-[11px] font-mono-tech text-[#F2EEE6]/55 truncate mt-0.5">
                    {previewEmail}
                  </div>
                  <div className="text-[11px] text-[#F2EEE6]/60 truncate mt-0.5">
                    {previewSchool}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-white/10 text-[11px] font-mono-tech">
                <div className="rounded-lg bg-[#07182A]/85 border border-white/8 p-2.5">
                  <div className="text-[9px] uppercase text-[#F2EEE6]/50">Exam Mark Board</div>
                  <div className="text-[#D1B675] font-bold mt-0.5">Ready to Rank</div>
                </div>
                <div className="rounded-lg bg-[#07182A]/85 border border-white/8 p-2.5">
                  <div className="text-[9px] uppercase text-[#F2EEE6]/50">Fastest Fingers</div>
                  <div className="text-[#3DC5BD] font-bold mt-0.5">100 pts / mark</div>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#07182A]/80 p-4 text-xs text-[#F2EEE6]/70 space-y-2">
              <div className="inline-flex items-center gap-1.5 font-mono-tech text-[10px] uppercase tracking-wider text-[#3DC5BD] font-bold">
                <ShieldCheck className="w-3.5 h-3.5" />
                Persistent Email Session
              </div>
              <p className="leading-relaxed">
                Once signed in, you remain logged in automatically across visits. Sign out anytime
                from the Main Menu, and sign back in with your email address and password.
              </p>
            </div>
          </div>
        </div>
      </main>

      <footer className="text-center text-[11px] font-mono-tech text-[#F2EEE6]/45">
        Secure scrypt password hashing · Persistent session · Instant Password123 recovery
      </footer>
    </div>
  );
};
