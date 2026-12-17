import './SentPrompt.css';

export type SentPromptProps = {
  /** What the person asked. Line breaks they typed are kept. */
  text: string;
};

/** The prompt the person sent: a light grey bubble at the right of the chat column. */
export function SentPrompt({ text }: SentPromptProps) {
  return (
    <div className="sd-sent-prompt">
      <p className="sd-sent-prompt__bubble">{text}</p>
    </div>
  );
}
