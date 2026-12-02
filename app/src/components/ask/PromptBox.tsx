import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { MicIcon, PlusIcon, SendArrowIcon, VoiceBarsIcon } from './glyphs';
import { PromptIconButton } from './PromptIconButton';
import { BlurSwap } from '../swap/BlurSwap';
import './PromptBox.css';

export type PromptBoxProps = {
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
};

/**
 * The prompt box on the ask screen: a white box with a thin border and a
 * soft shadow. While you're typing in it, the border darkens and the shadow
 * deepens a little. Below the text: "+" on the left (and `tools` beside it), dictation and voice
 * mode on the right, each naming itself on hover. Once there's text, the
 * voice-mode button turns into a send arrow.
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

  const canSend = text.trim().length > 0;

  const send = () => {
    const value = text.trim();
    if (!value || !onSubmit) return;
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
        <PromptIconButton label="Dictation" icon={<MicIcon />} onClick={onDictate} />
        <PromptIconButton
          label={canSend ? submitLabel : 'Use voice mode'}
          icon={
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={canSend ? 'send' : 'voice'}
                className="sd-prompt__voice-icon"
                initial={{ opacity: 0, scale: 0.7 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.7 }}
                transition={{ duration: 0.16, ease: 'easeOut' }}
              >
                {canSend ? submitIcon : <VoiceBarsIcon />}
              </motion.span>
            </AnimatePresence>
          }
          onClick={canSend ? send : onVoiceMode}
          variant="solid"
          className="sd-prompt__voice"
        />
      </div>
    </div>
  );
}
