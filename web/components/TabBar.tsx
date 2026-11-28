"use client";

export interface TabBarProps {
  /** The tabs, in the order they are shown. */
  tabs: { id: string; label: string }[];
  /** The open tab. */
  active: string;
  onSelect(id: string): void;
}

/**
 * The tabs next to the title.
 *
 * They open the views that belong to the operator rather than to the measurement: the
 * patients, and the history of the runs.
 */
export function TabBar({ tabs, active, onSelect }: TabBarProps) {
  return (
    <nav className="sp-tabs" aria-label="Sections">
      {tabs.map((tab) => {
        const open = tab.id === active;
        return (
          <button
            key={tab.id}
            type="button"
            className={`sp-tab${open ? " sp-tab--active" : ""}`}
            aria-current={open ? "page" : undefined}
            onClick={() => onSelect(tab.id)}
          >
            {tab.label}
          </button>
        );
      })}
    </nav>
  );
}
