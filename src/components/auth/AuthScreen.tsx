import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { ArrowRight, CheckCircle2, Eye, EyeOff, Lock, Mail, ShieldCheck, User, Wind } from 'lucide-react';
import { auth, googleProvider } from '../../lib/firebase';
import { useAirCare } from '../../context/AirCareContext';

const HERO_IMAGE_PATH = '/src/assets/images/aircare_hero_atmosphere_1795965789333.jpg';

type AuthMode = 'signin' | 'register' | 'reset';

export function AuthScreen() {
  const { addToast } = useAirCare();
  const [mode, setMode] = useState<AuthMode>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const mapAuthError = (err: unknown): string => {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    switch (code) {
      case 'auth/operation-not-allowed':
        return 'Email/Password sign-in is not yet enabled in your Firebase Console. You can sign in immediately with Google below, or enable Email/Password under Firebase Console → Authentication → Sign-in method.';
      case 'auth/popup-closed-by-user':
        return 'Google sign-in popup was closed before completing.';
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return 'Invalid email or password. Check your credentials or reset your password.';
      case 'auth/email-already-in-use':
        return 'An account already exists with this email. Try signing in instead.';
      case 'auth/weak-password':
        return 'Please choose a stronger password with at least 6 characters.';
      case 'auth/too-many-requests':
        return 'Too many attempts. Please wait a minute before trying again.';
      default:
        return err instanceof Error ? err.message : 'Authentication failed. Please try again.';
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      addToast('Welcome to AirCare AI', 'success');
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }

    if (mode !== 'reset' && password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }

    if (mode === 'register' && fullName.trim().length < 2) {
      setErrorMsg('Please enter your name (at least 2 characters).');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'signin') {
        await signInWithEmailAndPassword(auth, trimmedEmail, password);
        addToast('Signed in successfully', 'success');
      } else if (mode === 'register') {
        const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
        await updateProfile(cred.user, { displayName: fullName.trim() });
        await sendEmailVerification(cred.user);
        addToast(
          'Account created',
          'success',
          'Please check your inbox to verify your email address.'
        );
      } else {
        await sendPasswordResetEmail(auth, trimmedEmail);
        setInfoMsg(
          'Password reset link sent. Check your inbox (and spam folder) to choose a new password.'
        );
      }
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8F4] dark:bg-[#0F1714] grid lg:grid-cols-12 items-stretch">
      {/* Left atmospheric editorial visual column */}
      <div className="relative lg:col-span-6 xl:col-span-7 min-h-[280px] lg:min-h-screen overflow-hidden bg-[#174C3A]">
        {!imgFailed ? (
          <img
            src={HERO_IMAGE_PATH}
            alt="Sunlit urban forest canopy beside sustainable timber architecture"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-[#174C3A] via-[#1E5E48] to-[#0F3126]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0D271E]/90 via-[#0D271E]/45 to-[#0D271E]/25" />

        <div className="absolute inset-0 flex flex-col justify-between p-8 lg:p-14 text-white">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#D7E8A8] text-[#174C3A] flex items-center justify-center">
              <Wind className="w-5 h-5" />
            </div>
            <span className="font-display text-lg font-semibold tracking-tight whitespace-nowrap">
              AirCare AI
            </span>
          </div>

          <div className="max-w-xl">
            <p className="text-sm text-[#D7E8A8] font-medium mb-3">
              Breathe Better. Live Smarter.
            </p>
            <h1 className="text-3xl lg:text-5xl font-semibold tracking-tight leading-[1.12] mb-5">
              Navigate urban smog with real air data and low-emission habits.
            </h1>
            <p className="text-sm lg:text-base text-white/85 leading-relaxed max-w-lg mb-8">
              Monitor local pollutants from real environmental stations, plan safer daily routines,
              protect indoor air quality, and track transparent carbon reductions.
            </p>

            <div className="grid sm:grid-cols-3 gap-6 pt-6 border-t border-white/15 text-xs text-white/80">
              <div>
                <p className="font-semibold text-white mb-1">Real Environmental Data</p>
                <p className="leading-relaxed">
                  OpenAQ v3 ground monitors and Copernicus CAMS readings with full source transparency.
                </p>
              </div>
              <div>
                <p className="font-semibold text-white mb-1">Adaptive Daily Routines</p>
                <p className="leading-relaxed">
                  Personalized schedules that shift outdoor exertion indoors during high-PM2.5 windows.
                </p>
              </div>
              <div>
                <p className="font-semibold text-white mb-1">Verifiable Impact</p>
                <p className="leading-relaxed">
                  Every CO2e avoidance figure cites its exact emission factor and calculation assumptions.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right clean authentication panel */}
      <div className="lg:col-span-6 xl:col-span-5 flex items-center justify-center p-6 sm:p-10 lg:p-14">
        <div className="w-full max-w-md">
          <div className="mb-8">
            <h2 className="text-2xl font-semibold text-[#24312B] dark:text-[#EDF2EE] tracking-tight">
              {mode === 'signin'
                ? 'Sign in to AirCare AI'
                : mode === 'register'
                  ? 'Create your AirCare account'
                  : 'Reset your password'}
            </h2>
            <p className="text-sm text-[#53645C] dark:text-[#9BB0A5] mt-1.5">
              {mode === 'signin'
                ? 'Sync your local air stations, personalized routines, and sustainability log.'
                : mode === 'register'
                  ? 'Set up your private household profile in under two minutes.'
                  : 'Enter your account email and we will send a recovery link.'}
            </p>
          </div>

          {/* Primary Google Sign-In */}
          {mode !== 'reset' && (
            <>
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={loading}
                className="w-full flex items-center justify-center gap-3 px-4 py-3 rounded-xl bg-white dark:bg-[#172520] border border-[#CFD9CE] dark:border-[#2C4138] text-sm font-medium text-[#24312B] dark:text-[#EDF2EE] hover:bg-[#F1F5F0] dark:hover:bg-[#1E3029] transition-colors disabled:opacity-60"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                  />
                  <path
                    fill="#34A853"
                    d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                  />
                </svg>
                Continue with Google
              </button>

              <div className="relative my-6">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-[#DCE3DB] dark:border-[#24362E]" />
                </div>
                <div className="relative flex justify-center text-xs">
                  <span className="px-3 bg-[#F7F8F4] dark:bg-[#0F1714] text-[#64756D] dark:text-[#8CA398]">
                    or continue with email
                  </span>
                </div>
              </div>
            </>
          )}

          {errorMsg && (
            <div className="mb-4 p-3.5 rounded-xl bg-[#FCECEC] dark:bg-[#38181A] border border-[#E8BABA] dark:border-[#66262A] text-xs text-[#991B1B] dark:text-[#FCA5A5] leading-relaxed">
              {errorMsg}
            </div>
          )}

          {infoMsg && (
            <div className="mb-4 p-3.5 rounded-xl bg-[#E9F3EC] dark:bg-[#163127] border border-[#B9D8C2] dark:border-[#245140] text-xs text-[#174C3A] dark:text-[#A7C9AE] flex items-start gap-2 leading-relaxed">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{infoMsg}</span>
            </div>
          )}

          <form onSubmit={handleEmailSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label
                  htmlFor="auth-name"
                  className="block text-xs font-medium text-[#3B4B43] dark:text-[#B4C6BC] mb-1.5"
                >
                  Full Name
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#6F8078] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Maya Sharma"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white dark:bg-[#15201C] border border-[#D4DDD4] dark:border-[#283B33] text-sm text-[#24312B] dark:text-[#EDF2EE] focus:outline-none focus:border-[#174C3A] dark:focus:border-[#A7C9AE]"
                  />
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-xs font-medium text-[#3B4B43] dark:text-[#B4C6BC] mb-1.5"
              >
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#6F8078] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white dark:bg-[#15201C] border border-[#D4DDD4] dark:border-[#283B33] text-sm text-[#24312B] dark:text-[#EDF2EE] focus:outline-none focus:border-[#174C3A] dark:focus:border-[#A7C9AE]"
                />
              </div>
            </div>

            {mode !== 'reset' && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="auth-password"
                    className="block text-xs font-medium text-[#3B4B43] dark:text-[#B4C6BC]"
                  >
                    Password
                  </label>
                  {mode === 'signin' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode('reset');
                        setErrorMsg(null);
                        setInfoMsg(null);
                      }}
                      className="text-xs font-medium text-[#174C3A] dark:text-[#A7C9AE] hover:underline"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#6F8078] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-white dark:bg-[#15201C] border border-[#D4DDD4] dark:border-[#283B33] text-sm text-[#24312B] dark:text-[#EDF2EE] focus:outline-none focus:border-[#174C3A] dark:focus:border-[#A7C9AE]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6F8078] hover:text-[#24312B] dark:hover:text-white"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#174C3A] hover:bg-[#123D2E] text-white text-sm font-medium transition-colors disabled:opacity-60"
            >
              {loading
                ? 'Please wait...'
                : mode === 'signin'
                  ? 'Sign In'
                  : mode === 'register'
                    ? 'Create Account'
                    : 'Send Reset Link'}
              {!loading && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          <div className="mt-6 text-center text-xs text-[#55665E] dark:text-[#98ACA1]">
            {mode === 'signin' ? (
              <>
                New to AirCare AI?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setErrorMsg(null);
                    setInfoMsg(null);
                  }}
                  className="font-semibold text-[#174C3A] dark:text-[#A7C9AE] hover:underline"
                >
                  Create an account
                </button>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setErrorMsg(null);
                    setInfoMsg(null);
                  }}
                  className="font-semibold text-[#174C3A] dark:text-[#A7C9AE] hover:underline"
                >
                  Sign in
                </button>
              </>
            )}
          </div>

          <div className="mt-8 pt-5 border-t border-[#E1E7E0] dark:border-[#21312A] flex items-start gap-2.5 text-xs text-[#607169] dark:text-[#899E93]">
            <ShieldCheck className="w-4 h-4 text-[#174C3A] dark:text-[#A7C9AE] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Your home location, household size, and routines remain private to your account in
              Cloud Firestore and are never publicly shared.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
