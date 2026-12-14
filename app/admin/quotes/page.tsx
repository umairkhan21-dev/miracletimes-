"use client";

import { AdminShell } from "@/components/admin/AdminShell";
import { ApiError } from "@/lib/api";
import {
  createAdminQuote,
  deleteAdminQuote,
  fetchAdminQuotes,
  updateAdminQuote,
} from "@/lib/admin/api";
import type { AdminQuote } from "@/lib/admin/types";
import { FormEvent, useEffect, useState } from "react";

const emptyForm = {
  textHi: "",
  textEn: "",
};

function formatWhen(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

export default function AdminQuotesPage() {
  const [quotes, setQuotes] = useState<AdminQuote[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      setQuotes(await fetchAdminQuotes());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to load quotes.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  function startEdit(quote: AdminQuote) {
    setEditingId(quote.id);
    setForm({
      textHi: quote.textHi,
      textEn: quote.textEn,
    });
    setMessage(null);
    setError(null);
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const textHi = form.textHi.trim();
    const textEn = form.textEn.trim();
    if (!textHi || !textEn) {
      setError("Hindi and English quote text are required.");
      return;
    }

    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      if (editingId) {
        await updateAdminQuote(editingId, { textHi, textEn });
        setMessage("Quote updated.");
      } else {
        await createAdminQuote({ textHi, textEn });
        setMessage("Quote published. It will disappear after 24 hours.");
      }
      setForm(emptyForm);
      setEditingId(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Save failed.");
    } finally {
      setSaving(false);
    }
  }

  async function onDelete(id: number) {
    if (!window.confirm("Delete this quote?")) return;
    setError(null);
    setMessage(null);
    try {
      await deleteAdminQuote(id);
      setMessage("Quote deleted.");
      if (editingId === id) {
        setEditingId(null);
        setForm(emptyForm);
      }
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Delete failed.");
    }
  }

  return (
    <AdminShell
      title="Quotes"
      subtitle="Thought of the Day — each quote stays live for 24 hours"
    >
      {error ? <div className="admin-alert error">{error}</div> : null}
      {message ? <div className="admin-alert success">{message}</div> : null}

      <form
        className="admin-card admin-card-pad admin-form-grid two"
        onSubmit={onSubmit}
      >
        <div>
          <label className="admin-label">Hindi quote</label>
          <textarea
            className="admin-textarea"
            value={form.textHi}
            onChange={(event) =>
              setForm((current) => ({ ...current, textHi: event.target.value }))
            }
            rows={3}
            maxLength={500}
            required
          />
        </div>
        <div>
          <label className="admin-label">English quote</label>
          <textarea
            className="admin-textarea"
            value={form.textEn}
            onChange={(event) =>
              setForm((current) => ({ ...current, textEn: event.target.value }))
            }
            rows={3}
            maxLength={500}
            required
          />
        </div>
        <p className="admin-muted" style={{ gridColumn: "1 / -1", margin: 0 }}>
          New quotes go live immediately and expire automatically after 24 hours.
          If several overlap, the newest one is shown on the site.
        </p>
        <div className="admin-actions">
          <button
            className="admin-btn admin-btn-primary"
            type="submit"
            disabled={saving}
          >
            {editingId ? "Update quote" : "Publish quote"}
          </button>
          {editingId ? (
            <button
              type="button"
              className="admin-btn"
              onClick={() => {
                setEditingId(null);
                setForm(emptyForm);
              }}
            >
              Cancel edit
            </button>
          ) : null}
        </div>
      </form>

      <div className="admin-card" style={{ marginTop: 18 }}>
        {loading ? (
          <div className="admin-empty">Loading quotes…</div>
        ) : quotes.length === 0 ? (
          <div className="admin-empty">No quotes yet. Publish one above.</div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Quote</th>
                  <th>Status</th>
                  <th>Starts</th>
                  <th>Expires</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {quotes.map((quote) => (
                  <tr key={quote.id}>
                    <td>
                      <div>{quote.textHi}</div>
                      <div className="admin-muted">{quote.textEn}</div>
                    </td>
                    <td>
                      <span className={`admin-badge ${quote.status}`}>
                        {quote.status}
                      </span>
                    </td>
                    <td>{formatWhen(quote.startsAt)}</td>
                    <td>{formatWhen(quote.expiresAt)}</td>
                    <td>
                      <div className="admin-actions">
                        <button
                          type="button"
                          className="admin-btn"
                          onClick={() => startEdit(quote)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="admin-btn admin-btn-danger"
                          onClick={() => void onDelete(quote.id)}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AdminShell>
  );
}
