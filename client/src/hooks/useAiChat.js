/**
 * @file React hook managing MiniAI Assistant conversation history, SSE chunk streaming, and Stop control.
 */
import { useState, useCallback, useEffect, useRef } from 'react';
import { apiRequest, apiStream, apiUpload } from '../api/client';

/** Manages persisted ChatGPT-style AI doubt history, CV/resume state, and live SSE streaming. */
export function useAiChat({ user, onToast }) {
  const [messages, setMessages] = useState([]);
  const [provider, setProvider] = useState('local-ml');
  const [resume, setResume] = useState(null);
  const [uploadingResume, setUploadingResume] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const abortRef = useRef(null);

  useEffect(() => {
    if (!user) {
      abortRef.current?.abort();
      setMessages([]);
      setProvider('local-ml');
      setResume(null);
      setError('');
    }
  }, [user]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const loadHistory = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest('/ai/messages');
      setMessages(res.messages || []);
      if (res.provider) setProvider(res.provider);
      setResume(res.resume || null);
    } catch (err) {
      const msg = err.message || 'Failed to load MiniAI history';
      setError(msg);
      if (typeof onToast === 'function') onToast(msg);
    } finally {
      setLoading(false);
    }
  }, [user, onToast]);

  /** Uploads a CV file (PDF, DOCX, TXT, MD), analyzes skills/ATS score, and adds summary to chat. */
  const uploadResume = useCallback(
    async (file) => {
      if (!file || uploadingResume) return false;
      if (file.size > 5 * 1024 * 1024) {
        const msg = 'CV file is too large (max 5 MB).';
        setError(msg);
        if (typeof onToast === 'function') onToast(msg);
        return false;
      }

      setUploadingResume(true);
      setError('');
      try {
        const formData = new FormData();
        formData.append('resume', file);
        const res = await apiUpload('/ai/resume', formData);
        setResume(res.resume || null);
        if (res.summaryMessage) {
          setMessages((prev) => [...prev, res.summaryMessage]);
        }
        if (typeof onToast === 'function') onToast(`CV attached: ${file.name}`);
        return true;
      } catch (err) {
        const msg = err.message || 'Failed to attach CV';
        setError(msg);
        if (typeof onToast === 'function') onToast(msg);
        return false;
      } finally {
        setUploadingResume(false);
      }
    },
    [uploadingResume, onToast]
  );

  /** Removes the currently attached CV from MongoDB and chat state. */
  const removeResume = useCallback(async () => {
    try {
      await apiRequest('/ai/resume', { method: 'DELETE' });
      setResume(null);
      if (typeof onToast === 'function') onToast('Attached CV removed');
    } catch (err) {
      const msg = err.message || 'Failed to remove CV';
      setError(msg);
      if (typeof onToast === 'function') onToast(msg);
    }
  }, [onToast]);

  const stopGenerating = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
  }, []);

  const sendPrompt = useCallback(
    async (rawPrompt) => {
      const prompt = String(rawPrompt || '').trim();
      if (!prompt || sending) return false;

      const stamp = Date.now();
      const tempUserId = `ai-u-${stamp}`;
      const tempBotId = `ai-b-${stamp}`;

      const optimisticUser = { id: tempUserId, role: 'user', content: prompt, createdAt: stamp };
      const streamingBot = {
        id: tempBotId,
        role: 'assistant',
        content: '',
        engine: provider,
        isStreaming: true,
        createdAt: stamp + 1,
      };

      setMessages((prev) => [...prev, optimisticUser, streamingBot]);
      setSending(true);
      setError('');

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        await apiStream('/ai/stream', {
          body: { prompt },
          signal: controller.signal,
          onEvent: (eventName, payload) => {
            if (eventName === 'user_message' && payload.userMessage) {
              setMessages((prev) =>
                prev.map((m) => (m.id === tempUserId ? payload.userMessage : m))
              );
            } else if (eventName === 'chunk' && payload.delta) {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === tempBotId
                    ? { ...m, content: m.content + payload.delta, engine: payload.engine || m.engine }
                    : m
                )
              );
            } else if (eventName === 'done') {
              if (payload.provider) setProvider(payload.provider);
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === tempBotId && payload.assistantMessage ? payload.assistantMessage : m
                )
              );
            } else if (eventName === 'error') {
              throw new Error(payload.error || 'Streaming failed');
            }
          },
        });
        return true;
      } catch (err) {
        if (err && err.name === 'AbortError') {
          // User stopped generation early: freeze whatever chunks arrived cleanly
          setMessages((prev) =>
            prev
              .map((m) => (m.id === tempBotId ? { ...m, isStreaming: false } : m))
              .filter((m) => !(m.id === tempBotId && !m.content))
          );
          return true;
        }
        const msg = err.message || 'MiniAI could not answer right now';
        setMessages((prev) => prev.filter((m) => m.id !== tempUserId && m.id !== tempBotId));
        setError(msg);
        if (typeof onToast === 'function') onToast(msg);
        return false;
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
        setSending(false);
      }
    },
    [sending, provider, onToast]
  );

  const clearHistory = useCallback(async () => {
    abortRef.current?.abort();
    try {
      await apiRequest('/ai/messages', { method: 'DELETE' });
      setMessages([]);
      setError('');
      if (typeof onToast === 'function') onToast('MiniAI chat cleared');
    } catch (err) {
      const msg = err.message || 'Failed to clear MiniAI history';
      setError(msg);
      if (typeof onToast === 'function') onToast(msg);
    }
  }, [onToast]);

  return {
    messages,
    provider,
    resume,
    uploadingResume,
    loading,
    sending,
    error,
    loadHistory,
    uploadResume,
    removeResume,
    sendPrompt,
    stopGenerating,
    clearHistory,
  };
}
