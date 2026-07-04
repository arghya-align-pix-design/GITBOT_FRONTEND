"use client";

import { useState, useEffect, useCallback } from "react";

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8000";

interface Rule {
  id: string;
  repositoryId: string;
  eventType: string;
  matchField: string;
  matchValue: string;
  labelToAdd: string | null;
  slackNotify: boolean;
  createdAt: string;
}

interface RulePanelProps {
  repositoryId: string;
  repoFullName: string;
  backendToken: string;
  onClose: () => void;
}

const EVENT_TYPES = ["issues", "pull_request", "push"];
const MATCH_FIELDS = ["title", "body", "author"];

export default function RulePanel({
  repositoryId,
  repoFullName,
  backendToken,
  onClose,
}: RulePanelProps) {
  const [rules, setRules] = useState<Rule[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Form state
  const [eventType, setEventType] = useState("issues");
  const [matchField, setMatchField] = useState("title");
  const [matchValue, setMatchValue] = useState("");
  const [labelToAdd, setLabelToAdd] = useState("");
  const [slackNotify, setSlackNotify] = useState(true);

  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${backendToken}`,
  };

  const fetchRules = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(
        `${BACKEND_URL}/api/rules?repositoryId=${repositoryId}`,
        { headers }
      );
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = (await response.json()) as Rule[];
      setRules(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch rules");
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repositoryId, backendToken]);

  useEffect(() => {
    void fetchRules();
  }, [fetchRules]);

  // Adjust match field when event type changes to push to avoid invalid body field
  useEffect(() => {
    if (eventType === "push" && matchField === "body") {
      setMatchField("title");
    }
  }, [eventType, matchField]);

  const getMatchFields = () => {
    if (eventType === "push") {
      return [
        { value: "title", label: "commit message" },
        { value: "author", label: "author" },
      ];
    }
    return [
      { value: "title", label: "title" },
      { value: "body", label: "body" },
      { value: "author", label: "author" },
    ];
  };


  const createRule = async () => {
    if (!matchValue.trim()) {
      setError("Match value is required");
      setTimeout(() => setError(null), 3000);
      return;
    }

    setCreating(true);
    setError(null);

    try {
      const response = await fetch(`${BACKEND_URL}/api/rules`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          repositoryId,
          eventType,
          matchField,
          matchValue: matchValue.trim(),
          labelToAdd: labelToAdd.trim() || null,
          slackNotify,
        }),
      });

      if (!response.ok) {
        const errData = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error ?? `HTTP ${response.status}`);
      }

      setSuccess("Rule created!");
      setMatchValue("");
      setLabelToAdd("");
      setTimeout(() => setSuccess(null), 3000);
      await fetchRules();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create rule");
      setTimeout(() => setError(null), 5000);
    } finally {
      setCreating(false);
    }
  };

  const deleteRule = async (ruleId: string) => {
    setDeletingId(ruleId);
    try {
      const response = await fetch(`${BACKEND_URL}/api/rules/${ruleId}`, {
        method: "DELETE",
        headers,
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      await fetchRules();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete rule");
      setTimeout(() => setError(null), 5000);
    } finally {
      setDeletingId(null);
    }
  };

  const selectStyle: React.CSSProperties = {
    width: "100%",
    padding: "10px 12px",
    borderRadius: "10px",
    border: "1px solid var(--border-subtle)",
    background: "var(--bg-secondary)",
    color: "var(--text-primary)",
    fontSize: "0.85rem",
    outline: "none",
    cursor: "pointer",
  };

  const inputStyle: React.CSSProperties = {
    width: "100%",
    padding: "10px 12px",
    borderRadius: "10px",
    border: "1px solid var(--border-subtle)",
    background: "var(--bg-secondary)",
    color: "var(--text-primary)",
    fontSize: "0.85rem",
    outline: "none",
  };


  const labelStyle: React.CSSProperties = {
    fontSize: "0.78rem",
    fontWeight: 600,
    color: "var(--text-secondary)",
    marginBottom: "6px",
    display: "block",
  };

  return (
    <div
      className="animate-fade-in-up"
      style={{
        marginTop: "16px",
        padding: "24px",
        borderRadius: "14px",
        background: "rgba(99, 102, 241, 0.04)",
        border: "1px solid rgba(99, 102, 241, 0.12)",
      }}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: "20px",
        }}
      >
        <div>
          <h3 style={{ fontSize: "1rem", fontWeight: 700, marginBottom: "2px" }}>
            Automation Rules
          </h3>
          <p style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
            {repoFullName}
          </p>
        </div>
        <button
          onClick={onClose}
          style={{
            width: "28px",
            height: "28px",
            borderRadius: "8px",
            border: "1px solid var(--border-subtle)",
            background: "transparent",
            color: "var(--text-muted)",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: "1rem",
            transition: "all 0.2s",
          }}
          title="Close"
        >
          ✕
        </button>
      </div>

      {/* Alerts */}
      {error && (
        <div
          style={{
            padding: "10px 14px",
            background: "rgba(244, 63, 94, 0.1)",
            border: "1px solid rgba(244, 63, 94, 0.2)",
            borderRadius: "10px",
            color: "var(--accent-rose)",
            fontSize: "0.82rem",
            marginBottom: "16px",
          }}
        >
          {error}
        </div>
      )}
      {success && (
        <div
          style={{
            padding: "10px 14px",
            background: "rgba(16, 185, 129, 0.1)",
            border: "1px solid rgba(16, 185, 129, 0.2)",
            borderRadius: "10px",
            color: "var(--accent-emerald)",
            fontSize: "0.82rem",
            marginBottom: "16px",
          }}
        >
          {success}
        </div>
      )}

      {/* ── Create Rule Form ─────────────────────────── */}
      <div
        style={{
          padding: "18px",
          borderRadius: "12px",
          background: "rgba(255, 255, 255, 0.02)",
          border: "1px solid var(--border-subtle)",
          marginBottom: "20px",
        }}
      >
        <p style={{ fontSize: "0.85rem", fontWeight: 600, marginBottom: "14px", color: "var(--text-primary)" }}>
          New Rule
        </p>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", marginBottom: "12px" }}>
          {/* Event Type */}
          <div>
            <label style={labelStyle}>When event is</label>
            <select
              value={eventType}
              onChange={(e) => setEventType(e.target.value)}
              style={selectStyle}
            >
              {EVENT_TYPES.map((et) => (
                <option key={et} value={et} style={{ background: "var(--bg-secondary)", color: "var(--text-primary)" }}>
                  {et.replace("_", " ")}
                </option>
              ))}
            </select>
          </div>

          {/* Match Field */}
          <div>
            <label style={labelStyle}>And field</label>
            <select
              value={matchField}
              onChange={(e) => setMatchField(e.target.value)}
              style={selectStyle}
            >
              {getMatchFields().map((f) => (
                <option key={f.value} value={f.value} style={{ background: "var(--bg-secondary)", color: "var(--text-primary)" }}>
                  {f.label}
                </option>
              ))}
            </select>


          </div>
        </div>

        <div style={{ marginBottom: "12px" }}>
          <label style={labelStyle}>Contains (case-insensitive)</label>
          <input
            type="text"
            placeholder='e.g. "bug", "urgent", "wip"'
            value={matchValue}
            onChange={(e) => setMatchValue(e.target.value)}
            style={inputStyle}
          />
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: "12px", alignItems: "end" }}>
          <div>
            <label style={labelStyle}>Add label (optional)</label>
            <input
              type="text"
              placeholder='e.g. "high-priority"'
              value={labelToAdd}
              onChange={(e) => setLabelToAdd(e.target.value)}
              style={inputStyle}
            />
          </div>

          {/* Slack toggle */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              padding: "10px 0",
            }}
          >
            <button
              type="button"
              onClick={() => setSlackNotify(!slackNotify)}
              style={{
                width: "40px",
                height: "22px",
                borderRadius: "11px",
                border: "none",
                background: slackNotify ? "var(--accent-indigo)" : "rgba(255,255,255,0.1)",
                position: "relative",
                cursor: "pointer",
                transition: "background 0.2s",
                flexShrink: 0,
              }}
            >
              <div
                style={{
                  width: "16px",
                  height: "16px",
                  borderRadius: "50%",
                  background: "white",
                  position: "absolute",
                  top: "3px",
                  left: slackNotify ? "21px" : "3px",
                  transition: "left 0.2s",
                }}
              />
            </button>
            <span style={{ fontSize: "0.78rem", color: "var(--text-secondary)", whiteSpace: "nowrap" }}>
              Slack
            </span>
          </div>
        </div>

        <button
          onClick={createRule}
          disabled={creating}
          className="glow-button"
          style={{
            width: "100%",
            marginTop: "14px",
            padding: "10px",
            fontSize: "0.85rem",
          }}
        >
          {creating ? "Creating…" : "Create Rule"}
        </button>
      </div>

      {/* ── Existing Rules ───────────────────────────── */}
      <div>
        <p style={{ fontSize: "0.85rem", fontWeight: 600, marginBottom: "10px", color: "var(--text-primary)" }}>
          Active Rules ({rules.length})
        </p>

        {loading ? (
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {[1, 2].map((i) => (
              <div key={i} className="skeleton" style={{ height: "56px" }} />
            ))}
          </div>
        ) : rules.length === 0 ? (
          <p style={{ fontSize: "0.82rem", color: "var(--text-muted)", padding: "12px 0" }}>
            No rules configured yet. Create one above.
          </p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {rules.map((rule) => (
              <div
                key={rule.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "12px 14px",
                  borderRadius: "10px",
                  background: "rgba(255, 255, 255, 0.02)",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                    <span
                      style={{
                        fontSize: "0.7rem",
                        padding: "2px 8px",
                        borderRadius: "6px",
                        background: "rgba(99, 102, 241, 0.15)",
                        color: "var(--accent-indigo)",
                        fontWeight: 600,
                      }}
                    >
                      {rule.eventType.replace("_", " ")}
                    </span>
                    <span style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>
                      {(rule.eventType === "push" && rule.matchField === "title") ? "commit message" : rule.matchField} contains &quot;{rule.matchValue}&quot;
                    </span>

                  </div>
                  <div style={{ display: "flex", gap: "8px", marginTop: "4px", flexWrap: "wrap" }}>
                    {rule.labelToAdd && (
                      <span style={{ fontSize: "0.7rem", color: "var(--accent-amber)" }}>
                        🏷 {rule.labelToAdd}
                      </span>
                    )}
                    {rule.slackNotify && (
                      <span style={{ fontSize: "0.7rem", color: "var(--accent-violet)" }}>
                        🔔 Slack
                      </span>
                    )}
                  </div>
                </div>

                <button
                  onClick={() => deleteRule(rule.id)}
                  disabled={deletingId === rule.id}
                  style={{
                    width: "30px",
                    height: "30px",
                    borderRadius: "8px",
                    border: "1px solid rgba(244, 63, 94, 0.2)",
                    background: "rgba(244, 63, 94, 0.06)",
                    color: "var(--accent-rose)",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                    marginLeft: "10px",
                    transition: "all 0.2s",
                    opacity: deletingId === rule.id ? 0.4 : 1,
                  }}
                  title="Delete rule"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <polyline points="3 6 5 6 21 6" />
                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                  </svg>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
