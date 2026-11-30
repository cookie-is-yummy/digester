import { useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { MicIcon, PlusIcon, VoiceBarsIcon } from './glyphs';
import { PromptIconButton } from './PromptIconButton';
import './PromptBox.css';

export type PromptBoxProps = {
  placeholder?: string;
  /** Enter sends (Shift+Enter for a new line). Receives the trimmed text. */
  onSubmit?: (text: string) => void;
  onAdd?: () => void;
  onDictate?: () => void;
  onVoiceMode?: () => void;
};

/**
 * The prompt box on the ask screen: a white box with a thin border and a
 * soft shadow. While you're typing in it, the border darkens and the shadow
 * deepens a little. Below the text: "+" on the left, dictation and voice
 * mode on the right, each naming itself on hover.
 */
export function PromptBox({ placeholder = 'Type @ for connectors', onSubmit, onAdd, onDictate, onVoiceMode }: PromptBoxProps) {
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState('');

  // Grow with the text, up to the max height set in CSS.
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [text]);

  // Clicking anywhere on the box (not on a button) puts the cursor in the text.
  const focusInput = (e: MouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget || (e.target as HTMLElement).classList.contains('sd-prompt__toolbar')) {
      e.preventDefault();
      inputRef.current?.focus();
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      const value = text.trim();
      if (value && onSubmit) {
        onSubmit(value);
        setText('');
      }
    }
  };

  return (
    <div className="sd-prompt" onMouseDown={focusInput}>
      <textarea
        ref={inputRef}
        className="sd-prompt__input"
        rows={1}
        value={text}
        placeholder={placeholder}
        aria-label="Message"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKeyDown}
      />
      <div className="sd-prompt__toolbar">
        <PromptIconButton label="Add files, plugins, and more" icon={<PlusIcon />} onClick={onAdd} className="sd-prompt__add" />
        <div className="sd-prompt__spacer" />
        <PromptIconButton label="Dictation" icon={<MicIcon />} onClick={onDictate} />
        <PromptIconButton label="Use voice mode" icon={<VoiceBarsIcon />} onClick={onVoiceMode} variant="solid" className="sd-prompt__voice" />
      </div>
    </div>
  );
}
