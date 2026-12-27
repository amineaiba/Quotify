/** A client's message. Text between two `*` gets a pen underline. */
export function Bubble({ children }: { children: string }) {
  return (
    <blockquote
      dir="auto"
      className="landing-bubble w-fit origin-top rounded-2xl rounded-ss-sm bg-surface px-4 py-3 text-[17px] leading-relaxed"
    >
      {children.split("*").map((part, i) =>
        i % 2 ? (
          <span key={i} className="landing-mark pb-0.5 font-medium whitespace-nowrap">
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </blockquote>
  );
}
