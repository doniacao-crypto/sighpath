"use client";

import { useEffect, useState } from "react";

import { inbox, type InboxRow } from "../lib/client/api";

/**
 * The bell beside Home: messages an admin or mod sent to this account.
 *
 * It counts unread messages. Opening it lists the messages; the server marks them read when
 * they are fetched.
 */
export function Notifications() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<InboxRow[]>([]);
  const [unread, setUnread] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    const result = await inbox();
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError(null);
    setUnread(
      result.messages.filter((message) => message.read_at === null).length
    );
    setMessages(result.messages);
  };

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const toggle = async () => {
    const next = !open;
    setOpen(next);
    if (next) {
      const result = await inbox();
      if (result.ok) {
        setMessages(result.messages);
        setUnread(0);
      }
    }
  };

  return (
    <div className="sp-notify">
      <button
        type="button"
        className="sp-button"
        aria-label={
          unread > 0 ? `Notifications, ${unread} unread` : "Notifications"
        }
        onClick={() => void toggle()}
      >
        🔔{unread > 0 ? ` ${unread}` : ""}
      </button>
      {open && (
        <div className="sp-card sp-notify-panel">
          <h2 className="sp-subtitle">Messages</h2>
          {error !== null && (
            <p className="sp-notice sp-notice--error">{error}</p>
          )}
          {error === null && messages.length === 0 && (
            <p className="sp-empty">No messages.</p>
          )}
          <ul>
            {messages.map((message) => (
              <li className="sp-history-item" key={message.id}>
                <div>
                  <div className="sp-history-pattern">
                    From {message.sender}
                  </div>
                  <div className="sp-history-meta">
                    {new Date(message.created_at).toLocaleString()}
                  </div>
                  <p>{message.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
