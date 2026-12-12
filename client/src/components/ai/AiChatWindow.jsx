/**
 * @file ChatGPT-style MiniAI Assistant view with live SSE streaming, Web Search knowledge lookup,
 * CV/Resume upload & interview preparation controls, code-block formatting, and Stop control.
 */
import React, { useState, useEffect, useRef } from 'react';
import {
  Bot,
  Sparkles,
  Trash2,
  ArrowLeft,
  Send,
  Square,
  Copy,
  AlertCircle,
  RotateCcw,
  Paperclip,
  FileText,
  X,
  Upload,
} from 'lucide-react';
import { formatTime, copyTextToClipboard } from '../../utils/format';

const STARTER_PROMPTS = [
  'React interview questions',
  'Node.js interview questions',
  'MongoDB interview questions',
  'What is Docker & Kubernetes?',
  'What is 18% of 2500?',
];

const CV_PREP_CHIPS = [
  'Interview Q&A from my CV',
  'Project deep-dive questions',
  'Improve my CV & ATS score',
  'Start Mock Interview',
];

const ENGINE_LABELS = {
  gemini: 'Gemini AI',
  openai: 'OpenAI GPT',
  'local-ml': 'Local ML',
  'web-search': 'Web Search',
  'cv-prep': 'CV Prep',
  'interview-qa': 'Interview Q&A',
};

/**
 * Safely renders `https://...` URLs, `**bold**`, and `` `code` `` spans as React nodes
 * without using dangerouslySetInnerHTML.
 */
function renderInlineText(line, keyPrefix) {
  const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`|https?:\/\/[^\s)<>]+)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={`${keyPrefix}-b-${idx}`}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code key={`${keyPrefix}-c-${idx}`} className="ai-inline-code">
          {part.slice(1, -1)}
        </code>
      );
    }
    if (/^https?:\/\/[^\s)<>]+$/.test(part)) {
      const cleanUrl = part.replace(/[.,;:]+$/, '');
      const trailing = part.slice(cleanUrl.length);
      return (
        <React.Fragment key={`${keyPrefix}-u-${idx}`}>
          <a href={cleanUrl} target="_blank" rel="noopener noreferrer" className="ai-link">
            {cleanUrl}
          </a>
          {trailing}
        </React.Fragment>
      );
    }
    return <React.Fragment key={`${keyPrefix}-t-${idx}`}>{part}</React.Fragment>;
  });
}

/** Renders a single markdown prose line as structured ChatGPT-style React elements. */
function renderMarkdownLine(line, key) {
  const trimmed = line.trim();
  if (!trimmed) return <div key={key} className="ai-spacer" />;

  if (line.startsWith('## ')) {
    return (
      <h3 key={key} className="ai-md-h2">
        {renderInlineText(line.slice(3), key)}
      </h3>
    );
  }
  if (line.startsWith('### ')) {
    return (
      <h4 key={key} className="ai-md-h3">
        {renderInlineText(line.slice(4), key)}
      </h4>
    );
  }
  if (line.startsWith('> ')) {
    return (
      <blockquote key={key} className="ai-quote">
        {renderInlineText(line.slice(2), key)}
      </blockquote>
    );
  }
  if (/^\*\*Q\d+\./.test(trimmed)) {
    return (
      <div key={key} className="ai-qa-question">
        {renderInlineText(line, key)}
      </div>
    );
  }
  if (/^\*\*Answer:/.test(trimmed)) {
    return (
      <div key={key} className="ai-qa-answer">
        {renderInlineText(line, key)}
      </div>
    );
  }
  if (/^[-•]\s+/.test(trimmed)) {
    return (
      <div key={key} className="ai-list-item">
        <span className="ai-list-bullet">•</span>
        <span>{renderInlineText(trimmed.replace(/^[-•]\s+/, ''), key)}</span>
      </div>
    );
  }

  return (
    <div key={key} className="ai-md-line">
      {renderInlineText(line, key)}
    </div>
  );
}

/** Safely splits fenced ``` code blocks and markdown prose lines into React elements. */
function renderFormattedContent(content, isStreaming) {
  const segments = String(content || '').split(/```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g);
  const nodes = [];

  for (let i = 0; i < segments.length; i += 3) {
    const prose = segments[i];
    if (prose) {
      const lines = prose.split('\n');
      nodes.push(
        <div key={`p-${i}`} className="ai-prose">
          {lines.map((line, li) => renderMarkdownLine(line, `${i}-${li}`))}
        </div>
      );
    }

    if (i + 2 < segments.length) {
      const lang = segments[i + 1];
      const code = segments[i + 2];
      nodes.push(
        <pre key={`code-${i}`} className="ai-code-block">
          {lang && <div className="ai-code-lang">{lang}</div>}
          <code>{code.trimEnd()}</code>
        </pre>
      );
    }
  }

  if (isStreaming) {
    nodes.push(<span key="stream-cursor" className="ai-stream-cursor" aria-hidden="true" />);
  }
  return nodes;
}

/** Renders the full ChatGPT-style MiniAI Assistant workspace with SSE streaming & CV Prep. */
export default function AiChatWindow({
  messages,
  provider,
  resume,
  uploadingResume,
  loading,
  sending,
  error,
  onLoadHistory,
  onUploadResume,
  onRemoveResume,
  onSendPrompt,
  onStopGenerating,
  onClearHistory,
  onBackMobile,
  onToast,
}) {
  const [text, setText] = useState('');
  const containerRef = useRef(null);
  const endRef = useRef(null);
  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    onLoadHistory();
  }, [onLoadHistory]);

  const lastContentLen = messages.length > 0 ? (messages[messages.length - 1].content || '').length : 0;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distanceFromBottom < 180 || messages.length <= 2) {
      endRef.current?.scrollIntoView({ behavior: sending ? 'auto' : 'smooth' });
    }
  }, [messages.length, lastContentLen, sending]);

  async function handleSubmit(e) {
    if (e) e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setText('');
    const ok = await onSendPrompt(trimmed);
    if (!ok) setText(trimmed);
    textareaRef.current?.focus();
  }

  async function handleFileSelected(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || typeof onUploadResume !== 'function') return;
    await onUploadResume(file);
  }

  async function handleCopyReply(content) {
    const ok = await copyTextToClipboard(content);
    if (typeof onToast === 'function') {
      onToast(ok ? 'Answer copied' : 'Unable to copy answer');
    }
  }

  const engineLabel =
    provider === 'gemini'
      ? 'Gemini AI'
      : provider === 'openai'
        ? 'OpenAI GPT'
        : 'Web + ML';

  const topSkills = resume?.analysis?.skills || [];
  const atsScore = resume?.analysis?.atsScore;

  return (
    <main className="chat-window ai-chat-window">
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.docx,.txt,.md"
        hidden
        onChange={handleFileSelected}
      />

      <header className="chat-header">
        <div className="chat-header-left">
          <button
            type="button"
            className="icon-btn mobile-back-btn"
            onClick={onBackMobile}
            aria-label="Back to chats"
          >
            <ArrowLeft size={20} />
          </button>

          <div className="ai-avatar-badge">
            <Bot size={22} color="#fff" />
          </div>

          <div className="chat-header-info">
            <div className="chat-header-title ai-title-row">
              <span>MiniAI Assistant</span>
              <span className="ai-engine-pill">
                <Sparkles size={11} /> {engineLabel}
              </span>
            </div>
            <div className="chat-header-subtitle highlight">
              {uploadingResume
                ? 'analyzing your CV...'
                : sending
                  ? 'streaming answer...'
                  : 'Ask anything (Web Search) or attach CV for Interview Prep'}
            </div>
          </div>
        </div>

        <div className="header-actions">
          {messages.length > 0 && (
            <button
              type="button"
              className="icon-btn danger"
              onClick={onClearHistory}
              title="Clear AI chat"
            >
              <Trash2 size={18} />
            </button>
          )}
        </div>
      </header>

      {resume && (
        <div className="ai-cv-bar">
          <div className="ai-cv-top">
            <div className="ai-cv-meta">
              <FileText size={15} color="#00a884" />
              <span className="ai-cv-name" title={resume.fileName}>
                {resume.fileName}
              </span>
              {typeof atsScore === 'number' && (
                <span className="ai-ats-pill">ATS {atsScore}/100</span>
              )}
              {resume.analysis?.roleHint && (
                <span className="ai-cv-role">{resume.analysis.roleHint}</span>
              )}
            </div>

            <div className="ai-cv-actions">
              <button
                type="button"
                className="ai-cv-btn"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingResume || sending}
                title="Replace CV"
              >
                <Upload size={12} /> Replace
              </button>
              <button
                type="button"
                className="ai-cv-btn danger"
                onClick={onRemoveResume}
                disabled={uploadingResume || sending}
                title="Remove CV"
                aria-label="Remove attached CV"
              >
                <X size={13} />
              </button>
            </div>
          </div>

          {topSkills.length > 0 && (
            <div className="ai-cv-skills">
              {topSkills.slice(0, 5).map((skill) => (
                <span key={skill} className="ai-skill-chip">
                  {skill}
                </span>
              ))}
              {topSkills.length > 5 && (
                <span className="ai-skill-chip more">+{topSkills.length - 5} more</span>
              )}
            </div>
          )}

          <div className="ai-cv-chips">
            {CV_PREP_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                className="ai-cv-prep-chip"
                onClick={() => onSendPrompt(chip)}
                disabled={sending}
              >
                {chip}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="messages-container ai-messages-container" ref={containerRef}>
        {loading && messages.length === 0 ? (
          <div className="messages-loading">Loading MiniAI conversation...</div>
        ) : error && messages.length === 0 ? (
          <div className="inline-error-box">
            <AlertCircle size={22} color="#ef5350" />
            <p>{error}</p>
            <button type="button" className="btn-secondary retry-inline-btn" onClick={onLoadHistory}>
              <RotateCcw size={14} /> Retry
            </button>
          </div>
        ) : messages.length === 0 ? (
          <div className="ai-welcome-box">
            <div className="ai-welcome-icon">
              <Sparkles size={30} color="#00a884" />
            </div>
            <h3>Koi bhi sawal poocho ya CV attach karo!</h3>
            <p>
              MiniAI general/tech questions ka live Web Search se jawab deta hai, aur aapke CV (PDF/DOCX/TXT) se personalized Interview Prep karwata hai.
            </p>
            <button
              type="button"
              className="ai-welcome-cv-btn"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingResume || sending}
            >
              <Paperclip size={16} />
              {uploadingResume ? 'Analyzing CV...' : resume ? 'Update Attached CV' : 'Attach CV (PDF / DOCX / TXT)'}
            </button>
            <div className="ai-starter-chips">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  className="ai-starter-chip"
                  onClick={() => onSendPrompt(prompt)}
                  disabled={sending}
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === 'user';
            const showThinkingDots = !isUser && msg.isStreaming && !msg.content;
            const friendlyEngine = msg.engine ? ENGINE_LABELS[msg.engine] || msg.engine : null;

            return (
              <div key={msg.id} className={`message-row ${isUser ? 'outgoing' : 'incoming'}`}>
                <div className={`message-bubble ${isUser ? 'outgoing' : 'incoming ai-bubble'}`}>
                  {!isUser && (
                    <div className="ai-bubble-top">
                      <span className="ai-sender-name">
                        <Bot size={13} /> MiniAI
                      </span>
                      {msg.content && (
                        <button
                          type="button"
                          className="ai-copy-btn"
                          onClick={() => handleCopyReply(msg.content)}
                          title="Copy answer"
                        >
                          <Copy size={13} /> Copy
                        </button>
                      )}
                    </div>
                  )}

                  {showThinkingDots ? (
                    <div className="typing-dots" aria-label="Thinking">
                      <span />
                      <span />
                      <span />
                    </div>
                  ) : (
                    <div className="ai-message-body">
                      {isUser ? msg.content : renderFormattedContent(msg.content, msg.isStreaming)}
                    </div>
                  )}

                  <div className="message-meta">
                    {!isUser && friendlyEngine && (
                      <span className="ai-meta-tag">
                        {friendlyEngine}
                        {msg.confidence > 0 && msg.engine === 'local-ml'
                          ? ` · ${Math.round(msg.confidence * 100)}%`
                          : ''}
                      </span>
                    )}
                    <span className="message-time">{formatTime(msg.createdAt)}</span>
                  </div>
                </div>
              </div>
            );
          })
        )}

        <div ref={endRef} />
      </div>

      {error && messages.length > 0 && (
        <div className="ai-inline-error">
          <AlertCircle size={14} /> {error}
        </div>
      )}

      <form className="chat-composer" onSubmit={handleSubmit}>
        <button
          type="button"
          className={`icon-btn ai-attach-btn ${resume ? 'has-cv' : ''}`}
          onClick={() => fileInputRef.current?.click()}
          disabled={uploadingResume || sending}
          title={resume ? `Attached: ${resume.fileName} (click to replace)` : 'Attach CV (PDF, DOCX, TXT)'}
          aria-label="Attach CV"
        >
          <Paperclip size={19} />
        </button>

        <textarea
          ref={textareaRef}
          rows={1}
          placeholder={
            resume
              ? 'Ask about anything or interview prep from your CV...'
              : 'Ask MiniAI anything or attach your CV (Enter to send)...'
          }
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSubmit();
            }
          }}
        />
        {sending ? (
          <button
            type="button"
            className="send-btn stop"
            onClick={onStopGenerating}
            title="Stop generating"
            aria-label="Stop generating"
          >
            <Square size={16} fill="currentColor" />
          </button>
        ) : (
          <button
            type="submit"
            className="send-btn"
            disabled={!text.trim()}
            aria-label="Ask MiniAI"
          >
            <Send size={20} />
          </button>
        )}
      </form>
    </main>
  );
}
