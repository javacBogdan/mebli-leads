import type { ReactNode } from "react";
import { ArrowUpRight, Check, LoaderCircle, X } from "lucide-react";
import { useApp } from "../app/context";
export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <a href="#/orders" className="brand" aria-label="Mebli">
      <span className="brand-mark">
        <i />
        <i />
        <i />
      </span>
      {!compact && (
        <span>
          mebli<span className="brand-dot">.</span>
        </span>
      )}
    </a>
  );
}
export function Language() {
  const { lang, setLang } = useApp();
  return (
    <div className="language" aria-label="Language">
      {(["uk", "ru"] as const).map((l) => (
        <button
          key={l}
          className={lang === l ? "selected" : ""}
          onClick={() => setLang(l)}
        >
          {l === "uk" ? "УКР" : "РУС"}
        </button>
      ))}
    </div>
  );
}
export function Spinner() {
  return (
    <div className="loading">
      <LoaderCircle size={24} className="spin" />
    </div>
  );
}
export function Empty({
  title,
  text,
  action,
}: {
  title: string;
  text: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <div className="empty-art">
        <span />
        <span />
        <span />
      </div>
      <h3>{title}</h3>
      <p>{text}</p>
      {action}
    </div>
  );
}
export function Modal({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={"modal " + (wide ? "modal-wide" : "")}
      >
        <div className="modal-heading">
          <h2>{title}</h2>
          <button className="icon-button" aria-label="Close" onClick={onClose}>
            <X size={20} />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}
export function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}
export function CheckField({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="check-field">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>{label}</span>
    </label>
  );
}
export const statusOrder = [
  "new",
  "clarification",
  "calculation",
  "proposal",
  "sent",
  "approved",
  "declined",
];
const statuses: Record<string, [string, string]> = {
  new: ["Нова заявка", "Новая заявка"],
  clarification: ["Уточнення", "Уточнение"],
  calculation: ["У розрахунку", "В расчёте"],
  proposal: ["КП готово", "КП готово"],
  sent: ["КП надіслано", "КП отправлено"],
  approved: ["Погоджено", "Согласовано"],
  declined: ["Відмова", "Отказ"],
};
export function useStatus() {
  const { lang } = useApp();
  return (s: string) => statuses[s]?.[lang === "uk" ? 0 : 1] ?? s;
}
export function Status({ value }: { value: string }) {
  const label = useStatus();
  return (
    <span className={"status status-" + value}>
      <span />
      {label(value)}
    </span>
  );
}
export function Saved({ children }: { children: ReactNode }) {
  return (
    <span className="saved">
      <Check size={14} />
      {children}
    </span>
  );
}
export function ExternalLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="text-link">
      {children}
      <ArrowUpRight size={14} />
    </a>
  );
}
