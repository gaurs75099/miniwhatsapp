/**
 * @file Two-step Mobile + 6-digit OTP login & new-account onboarding screen.
 */
import React, { useState, useEffect } from 'react';
import { MessageSquare, Smartphone, ShieldCheck, ArrowLeft, Sparkles } from 'lucide-react';
import { apiRequest } from '../../api/client';
import { useAuth } from '../../context/AuthContext';

/** Handles OTP request, dev-mode auto-fill helper, OTP verification, and display name entry. */
export default function AuthScreen() {
  const { loginSuccess } = useAuth();
  const [step, setStep] = useState('phone');
  const [phoneInput, setPhoneInput] = useState('');
  const [normalizedPhone, setNormalizedPhone] = useState('');
  const [isExistingUser, setIsExistingUser] = useState(true);
  const [otp, setOtp] = useState('');
  const [name, setName] = useState('');
  const [devOtp, setDevOtp] = useState('');
  const [resendIn, setResendIn] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (resendIn <= 0) return undefined;
    const timer = setInterval(() => setResendIn((prev) => (prev > 0 ? prev - 1 : 0)), 1000);
    return () => clearInterval(timer);
  }, [resendIn]);

  async function handleRequestOtp(e) {
    if (e) e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiRequest('/auth/request-otp', {
        method: 'POST',
        body: JSON.stringify({ phone: phoneInput }),
      });
      setNormalizedPhone(res.phone);
      setIsExistingUser(res.isExistingUser);
      setDevOtp(res.devOtp || '');
      setStep('otp');
      setResendIn(30);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerifyOtp(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiRequest('/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify({
          phone: normalizedPhone,
          otp,
          name: isExistingUser ? undefined : name,
        }),
      });
      loginSuccess(res.token, res.user);
    } catch (err) {
      if (err.data && err.data.needsName) setIsExistingUser(false);
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-top-banner" />
      <div className="auth-card">
        <div className="auth-brand">
          <div className="auth-logo">
            <MessageSquare size={28} color="#fff" />
          </div>
          <div>
            <h1>MiniWhatsApp</h1>
            <p>Fast, real-time 1-on-1 &amp; group messaging</p>
          </div>
        </div>

        {step === 'phone' ? (
          <form onSubmit={handleRequestOtp} className="auth-form">
            <h2>Login with Mobile Number</h2>
            <p className="auth-subtitle">
              Enter your 10-digit mobile number (or include country code like +91). We will send a 6-digit OTP to verify.
            </p>
            <label className="field-label" htmlFor="phone-input">Mobile Number</label>
            <div className="input-with-icon">
              <Smartphone size={18} className="input-icon" />
              <input
                id="phone-input"
                type="tel"
                placeholder="e.g. 9876543210 or +919876543210"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                required
                autoFocus
              />
            </div>
            {error && <div className="auth-error">{error}</div>}
            <button type="submit" className="btn-primary" disabled={submitting}>
              {submitting ? 'Sending OTP...' : 'Send OTP'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="auth-form">
            <button
              type="button"
              className="btn-link back-btn"
              onClick={() => {
                setStep('phone');
                setOtp('');
                setError('');
              }}
            >
              <ArrowLeft size={16} /> Change number ({normalizedPhone})
            </button>
            <h2>Verify OTP</h2>
            <p className="auth-subtitle">
              Enter the 6-digit code generated for <strong>{normalizedPhone}</strong>.
            </p>

            {devOtp && (
              <div className="dev-otp-banner">
                <div className="dev-otp-info">
                  <Sparkles size={16} />
                  <span>Dev Mode OTP: <strong>{devOtp}</strong></span>
                </div>
                <button type="button" className="btn-chip" onClick={() => setOtp(devOtp)}>
                  Fill OTP
                </button>
              </div>
            )}

            <label className="field-label" htmlFor="otp-input">6-Digit OTP</label>
            <div className="input-with-icon">
              <ShieldCheck size={18} className="input-icon" />
              <input
                id="otp-input"
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="Enter 6-digit OTP"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                required
                autoFocus
              />
            </div>

            {!isExistingUser && (
              <>
                <label className="field-label" htmlFor="name-input">Your Display Name (New Account)</label>
                <input
                  id="name-input"
                  type="text"
                  placeholder="Enter your name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={60}
                  required
                />
              </>
            )}

            {error && <div className="auth-error">{error}</div>}
            <button type="submit" className="btn-primary" disabled={submitting}>
              {submitting ? 'Verifying...' : 'Verify & Continue'}
            </button>

            <div className="resend-row">
              {resendIn > 0 ? (
                <span className="muted-text">Resend OTP in {resendIn}s</span>
              ) : (
                <button type="button" className="btn-link" onClick={handleRequestOtp} disabled={submitting}>
                  Resend OTP
                </button>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
