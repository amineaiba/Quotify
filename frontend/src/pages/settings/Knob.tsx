/** The look of an on/off switch; the button around it carries the role. */
export function Knob({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition-colors motion-reduce:transition-none ${on ? "justify-end bg-accent" : "justify-start bg-line-strong"}`}
    >
      <span className="size-5 rounded-full bg-surface" />
    </span>
  );
}
