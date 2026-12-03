import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { MicIcon, PlusIcon, SendArrowIcon, StopSquareIcon, VoiceBarsIcon } from './glyphs';
import { PromptIconButton } from './PromptIconButton';
import { BlurSwap } from '../swap/BlurSwap';
import './PromptBox.css';

export type PromptBoxProps = {
  /**
   * While an answer is being written: the send button turns into a red stop
   * square that calls this (A-013 F1). Enter still sends, replacing it.
   */
  onStop?: () => void;
  placeholder?: string;
  /** Enter sends (Shift+Enter for a new line). Receives the trimmed text. */
  onSubmit?: (text: string) => void;
  onAdd?: () => void;
  onDictate?: () => void;
  onVoiceMode?: () => void;
  /** What the send button shows once there's text, and its name. Defaults to the send arrow and "Send". */
  submitIcon?: ReactNode;
  submitLabel?: string;
  /** Beside "+": a control that sets what the box starts (the Chat · Scroll session toggle). */
  tools?: ReactNode;
  /**
   * The most characters the backend takes for what this box sends (8,000 for
   * a chat message, 2,000 for a search). Near it a count shows; over it, the
   * box won't send and says so.
   */
  maxLength?: number;
};

/** The count shows once this share of the limit is used. */
const COUNT_FROM = 0.9;

/**
 * The prompt box on the ask screen: a white box with a thin border and a
 * soft shadow. While you're typing in it, the border darkens and the shadow
 * deepens a little. Below the text: "+" on the left (and `tools` beside it), dictation and voice
 * mode on the right, each naming itself on hover. Once there's text, the
 * voice-mode button turns into a send arrow; while an answer is written, a
 * red stop square.
 */
export function PromptBox({
  placeholder = 'Type @ for connectors',
  onSubmit,
  onAdd,
  onDictate,
  onVoiceMode,
  submitIcon = <SendArrowIcon />,
  submitLabel = 'Send',
  tools,
  maxLength,
  onStop,
}: PromptBoxProps) {
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState('');

  // Grow with the text, up to the max height set in CSS. Only once it can't
  // grow any more does it scroll, and only then does the scrollbar show.
  const fit = () => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
    el.toggleAttribute('data-scrolling', el.scrollHeight > el.clientHeight + 1);
  };
  useLayoutEffect(fit, [text]);
  useEffect(() => {
    window.addEventListener('resize', fit); // the max height is a share of the window
    return () => window.removeEventListener('resize', fit);
  }, []);

  // Clicking anywhere on the box (not on a button) puts the cursor in the text.
  const focusInput = (e: MouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget || (e.target as HTMLElement).classList.contains('sd-prompt__toolbar')) {
      e.preventDefault();
      inputRef.current?.focus();
    }
  };

  const length = text.trim().length;
  const hasText = length > 0;
  const over = maxLength !== undefined && length > maxLength;
  const showCount = maxLength !== undefined && length >= maxLength * COUNT_FROM;

  const send = () => {
    const value = text.trim();
    if (!value || !onSubmit || over) return;
    onSubmit(value);
    setText('');
    inputRef.current?.focus();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    }
  };

  return (
    <div className="sd-prompt" onMouseDown={focusInput}>
      <div className="sd-prompt__field">
        <textarea
          ref={inputRef}
          className="sd-prompt__input sd-scroll"
          rows={1}
          value={text}
          placeholder={placeholder}
          aria-label="Message"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
        />
        {/* The placeholder as seen: drawn over the empty box so a new one (Chat → Scroll session) blurs in over the old. The textarea's own stays for screen readers. */}
        {!text && (
          <BlurSwap swapKey={placeholder} as="span" className="sd-prompt__placeholder">
            {placeholder}
          </BlurSwap>
        )}
      </div>
      <div className="sd-prompt__toolbar">
        <PromptIconButton label="Add files, plugins, and more" icon={<PlusIcon />} onClick={onAdd} className="sd-prompt__add" />
        {tools && <div className="sd-prompt__tools">{tools}</div>}
        <div className="sd-prompt__spacer" />
        {showCount && maxLength !== undefined && (
          <span className="sd-prompt__count" data-over={over || undefined} role={over ? 'alert' : undefined}>
            {over ? `Too long to send: ${length.toLocaleString()} of ${maxLength.toLocaleString()} characters` : `${length.toLocaleString()} / ${maxLength.toLocaleString()}`}
          </span>
        )}
        <PromptIconButton label="Dictation" icon={<MicIcon />} onClick={onDictate} />
        <PromptIconButton
          label={onStop ? 'Stop answering' : over ? 'Too long to send' : hasText ? submitLabel : 'Use voice mode'}
          disabled={!onStop && over}
          icon={
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={onStop ? 'stop' : hasText ? 'send' : 'voice'}
                className="sd-prompt__voice-icon"
                initial={{ opacity: 0, scale: 0.7 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.7 }}
                transition={{ duration: 0.16, ease: 'easeOut' }}
              >
                {onStop ? <StopSquareIcon /> : hasText ? submitIcon : <VoiceBarsIcon />}
              </motion.span>
            </AnimatePresence>
          }
          onClick={onStop ?? (hasText ? send : onVoiceMode)}
          variant="solid"
          className={`sd-prompt__voice${onStop ? ' sd-prompt__voice--stop' : ''}`}
        />
      </div>
    </div>
  );
}
