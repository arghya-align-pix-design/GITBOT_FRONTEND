"use client";

import { useEffect, useState } from "react";

interface BotActionDetail {
  id: string;
  actionType: string;
  status: string;
  detail: string | null;
  createdAt: string;
}

interface ActivityItem {
  id: string;
  deliveryId: string;
  repoFullName: string;
  repoName: string;
  eventType: string;
  action: string | null;
  author: string;
  summary: string;
  url: string;
  receivedAt: string;
  processed: boolean;
  botActions: BotActionDetail[];
}

interface ActivityFeedProps {
  backendToken: string;
  refreshTrigger: number;
}

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8000";

export default function ActivityFeed({ backendToken, refreshTrigger }: ActivityFeedProps) {
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchActivity = async () => {
    try {
      const response = await fetch(`${BACKEND_URL}/api/activity?limit=25`, {
        headers: {
          Authorization: `Bearer ${backendToken}`,
        },
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = (await response.json()) as ActivityItem[];
      setActivities(data);
      setError(null);
    } catch (err) {
      console.error("Failed to fetch activity logs:", err);
      setError("Failed to load activity logs.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchActivity();

    // Poll every 15 seconds
    const interval = setInterval(() => {
      void fetchActivity();
    }, 15000);

    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backendToken, refreshTrigger]);

  const getEventIcon = (eventType: string) => {
    switch (eventType) {
      case "issues":
        return "🐛";
      case "pull_request":
        return "🔀";
      case "push":
        return "📤";
      case "issue_comment":
        return "💬";
      case "pull_request_review":
      case "pull_request_review_comment":
        return "👀";
      case "ping":
        return "🔌";
      case "slack_ping":
        return "📢";
      default:
        return "⚡";
    }
  };

  const getEventColor = (eventType: string) => {
    switch (eventType) {
      case "issues":
        return "rgba(244, 63, 94, 0.15)"; // Soft red
      case "pull_request":
        return "rgba(16, 185, 129, 0.15)"; // Soft green
      case "push":
        return "rgba(99, 102, 241, 0.15)"; // Soft indigo
      case "issue_comment":
      case "pull_request_review":
      case "pull_request_review_comment":
        return "rgba(139, 92, 246, 0.15)"; // Soft purple
      case "ping":
        return "rgba(245, 158, 11, 0.15)"; // Soft amber
      case "slack_ping":
        return "rgba(99, 102, 241, 0.15)"; // Soft indigo
      default:
        return "rgba(245, 158, 11, 0.15)"; // Soft amber
    }
  };

  const getEventTextTheme = (eventType: string) => {
    switch (eventType) {
      case "issues":
        return "var(--accent-rose)";
      case "pull_request":
        return "var(--accent-emerald)";
      case "push":
        return "var(--accent-indigo)";
      case "issue_comment":
      case "pull_request_review":
      case "pull_request_review_comment":
        return "var(--accent-violet)";
      case "ping":
        return "var(--accent-amber)";
      case "slack_ping":
        return "var(--accent-indigo)";
      default:
        return "var(--accent-amber)";
    }
  };


  const formatRelativeTime = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffSec = Math.floor(diffMs / 1000);
    const diffMin = Math.floor(diffSec / 60);
    const diffHour = Math.floor(diffMin / 60);
    const diffDay = Math.floor(diffHour / 24);

    if (diffSec < 60) return "Just now";
    if (diffMin < 60) return `${diffMin}m ago`;
    if (diffHour < 24) return `${diffHour}h ago`;
    if (diffDay === 1) return "Yesterday";
    return date.toLocaleDateString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  };

  return (
    <div className="glass-card" style={{ padding: "24px", marginTop: "24px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
        <div>
          <h2 style={{ fontSize: "1.2rem", fontWeight: 700 }}>Activity Stream & Webhook Logs</h2>
          <p style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }}>Real-time logs of webhook events from connected repositories</p>
        </div>
        <button
          onClick={() => {
            setLoading(true);
            void fetchActivity();
          }}
          disabled={loading}
          style={{
            padding: "6px 12px",
            fontSize: "0.8rem",
            background: "rgba(255,255,255,0.03)",
            border: "1px solid var(--border-subtle)",
            borderRadius: "8px",
            color: "var(--text-primary)",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: "6px",
            transition: "all 0.2s",
          }}
        >
          {loading ? "Refreshing..." : "↻ Refresh"}
        </button>
      </div>

      {error && (
        <div
          style={{
            padding: "12px",
            background: "rgba(244, 63, 94, 0.08)",
            border: "1px solid rgba(244, 63, 94, 0.2)",
            color: "var(--accent-rose)",
            borderRadius: "8px",
            fontSize: "0.85rem",
            marginBottom: "16px",
          }}
        >
          {error}
        </div>
      )}

      {loading && activities.length === 0 ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          {[1, 2, 3].map((i) => (
            <div key={i} className="skeleton" style={{ height: "72px", width: "100%" }} />
          ))}
        </div>
      ) : activities.length === 0 ? (
        <div style={{ textAlign: "center", padding: "40px 0", color: "var(--text-muted)", fontSize: "0.9rem" }}>
          No webhook events received yet. Connect a repo and perform an action (e.g. open an issue or push code) to trigger logs.
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          {activities.map((activity) => (
            <div
              key={activity.id}
              style={{
                display: "flex",
                gap: "16px",
                padding: "16px",
                borderRadius: "12px",
                background: "rgba(255,255,255,0.01)",
                border: "1px solid var(--border-subtle)",
                transition: "transform 0.2s, background 0.2s",
              }}
            >
              {/* Event Badge */}
              <div
                style={{
                  width: "42px",
                  height: "42px",
                  borderRadius: "10px",
                  background: getEventColor(activity.eventType),
                  color: getEventTextTheme(activity.eventType),
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "1.2rem",
                  flexShrink: 0,
                  boxShadow: `0 0 15px ${getEventColor(activity.eventType)}`,
                }}
              >
                {getEventIcon(activity.eventType)}
              </div>

              {/* Event Details */}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "8px", marginBottom: "4px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                    <span style={{ fontSize: "0.85rem", fontWeight: 700, color: "var(--text-primary)" }}>
                      {activity.repoFullName}
                    </span>
                    <span
                      style={{
                        fontSize: "0.68rem",
                        padding: "2px 6px",
                        borderRadius: "6px",
                        background: getEventColor(activity.eventType),
                        color: getEventTextTheme(activity.eventType),
                        fontWeight: 600,
                        textTransform: "uppercase",
                      }}
                    >
                      {activity.eventType.replace("_", " ")}
                    </span>
                  </div>
                  <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                    {formatRelativeTime(activity.receivedAt)}
                  </span>
                </div>

                <p style={{ fontSize: "0.85rem", color: "var(--text-secondary)", lineHeight: 1.4 }}>
                  <strong style={{ color: "var(--text-primary)" }}>@{activity.author}</strong> {activity.summary}
                </p>

                {/* Bot Actions Summary */}
                {activity.botActions && activity.botActions.length > 0 && (
                  <div style={{ display: "flex", gap: "8px", marginTop: "10px", flexWrap: "wrap" }}>
                    {activity.botActions.map((action) => (
                      <span
                        key={action.id}
                        style={{
                          fontSize: "0.7rem",
                          padding: "3px 8px",
                          borderRadius: "6px",
                          background: action.status === "success" ? "rgba(16, 185, 129, 0.1)" : "rgba(244, 63, 94, 0.1)",
                          border: `1px solid ${action.status === "success" ? "rgba(16, 185, 129, 0.2)" : "rgba(244, 63, 94, 0.2)"}`,
                          color: action.status === "success" ? "var(--accent-emerald)" : "var(--accent-rose)",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "4px",
                        }}
                        title={action.detail ?? ""}
                      >
                        {action.actionType === "slack_notify" ? "🔔 Slack Sent" : `🏷 Label: ${action.detail?.split('"')[1] ?? "added"}`}
                        {action.status === "success" ? "✓" : "✗"}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* GitHub Link */}
              {activity.url && (
                <a
                  href={activity.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    alignSelf: "center",
                    padding: "8px",
                    borderRadius: "8px",
                    background: "rgba(255,255,255,0.03)",
                    border: "1px solid var(--border-subtle)",
                    color: "var(--text-secondary)",
                    textDecoration: "none",
                    fontSize: "0.8rem",
                    transition: "all 0.2s",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = "var(--border-glow)";
                    e.currentTarget.style.color = "var(--text-primary)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = "var(--border-subtle)";
                    e.currentTarget.style.color = "var(--text-secondary)";
                  }}
                >
                  ↗
                </a>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
