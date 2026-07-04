"use client";

import { useState, useEffect, useCallback } from "react";
import { signOut } from "next-auth/react";
import RulePanel from "./RulePanel";
import ActivityFeed from "./ActivityFeed";

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8000";

interface GitHubRepo {
  name: string;
  full_name: string;
  private: boolean;
  description: string | null;
  connected: boolean;
}

interface ConnectedRepo {
  id: string;
  repoName: string;
  repoFullName: string;
  webhookId: string | null;
  createdAt: string;
}

interface RecentEvent {
  id: string;
  repoName: string;
  eventType: string;
  author: string;
  summary: string;
  receivedAt: string;
}

interface DashboardClientProps {
  backendToken: string;
  userName: string;
  userImage: string;
  githubLogin: string;
}

export default function DashboardClient({
  backendToken,
  userName,
  userImage,
  githubLogin,
}: DashboardClientProps) {
  const [repos, setRepos] = useState<GitHubRepo[]>([]);
  const [connectedRepos, setConnectedRepos] = useState<ConnectedRepo[]>([]);
  const [loadingRepos, setLoadingRepos] = useState(true);
  const [loadingConnected, setLoadingConnected] = useState(true);
  const [connectingRepo, setConnectingRepo] = useState<string | null>(null);
  const [disconnectingRepoId, setDisconnectingRepoId] = useState<string | null>(null);
  const [testingPingId, setTestingPingId] = useState<string | null>(null);
  const [testingSlackId, setTestingSlackId] = useState<string | null>(null);

  
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [selectedRepoId, setSelectedRepoId] = useState<string | null>(null);
  
  // Theme state
  const [theme, setTheme] = useState("dark");
  
  // Activity refresh trigger
  const [activityRefreshTrigger, setActivityRefreshTrigger] = useState(0);

  // Notification bell state
  const [recentEvents, setRecentEvents] = useState<RecentEvent[]>([]);
  const [lastSeenTime, setLastSeenTime] = useState<number>(0);
  const [hasUnread, setHasUnread] = useState(false);

  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${backendToken}`,
  };

  const fetchRepos = useCallback(async () => {
    setLoadingRepos(true);
    try {
      const response = await fetch(`${BACKEND_URL}/api/repos/list`, { headers });
      if (!response.ok) {
        const errData = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error ?? `HTTP ${response.status}`);
      }
      const data = (await response.json()) as GitHubRepo[];
      setRepos(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to fetch repos";
      setError(message);
    } finally {
      setLoadingRepos(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backendToken]);

  const fetchConnectedRepos = useCallback(async () => {
    setLoadingConnected(true);
    try {
      const response = await fetch(`${BACKEND_URL}/api/repos/connected`, { headers });
      if (!response.ok) {
        const errData = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error ?? `HTTP ${response.status}`);
      }
      const data = (await response.json()) as ConnectedRepo[];
      setConnectedRepos(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to fetch connected repos";
      setError(message);
    } finally {
      setLoadingConnected(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backendToken]);

  const fetchRecentEvents = useCallback(async () => {
    try {
      const response = await fetch(`${BACKEND_URL}/api/activity?limit=3`, { headers });
      if (response.ok) {
        const data = (await response.json()) as RecentEvent[];
        setRecentEvents(data);

        // Check if there are any events newer than the last seen time
        if (data.length > 0) {
          const newestTime = new Date(data[0].receivedAt).getTime();
          if (newestTime > lastSeenTime) {
            setHasUnread(true);
          }
        }
      }
    } catch (err) {
      console.warn("Failed to fetch recent events for notifications:", err);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backendToken, lastSeenTime]);

  // Handle mounting and initial theme/lastSeenTime retrieval
  useEffect(() => {
    const savedTheme = localStorage.getItem("theme") ?? "dark";
    setTheme(savedTheme);

    const savedLastSeen = parseInt(localStorage.getItem("lastSeenTime") ?? "0", 10);
    setLastSeenTime(savedLastSeen);

    void fetchRepos();
    void fetchConnectedRepos();
  }, [fetchRepos, fetchConnectedRepos]);

  // Load and poll recent events
  useEffect(() => {
    void fetchRecentEvents();

    const interval = setInterval(() => {
      void fetchRecentEvents();
    }, 15000);

    return () => clearInterval(interval);
  }, [fetchRecentEvents]);

  // Update theme helper
  const toggleTheme = () => {
    const nextTheme = theme === "dark" ? "light" : "dark";
    setTheme(nextTheme);
    localStorage.setItem("theme", nextTheme);
  };

  // Mark all notifications as read
  const handleMarkAsRead = () => {
    if (recentEvents.length > 0) {
      const newestTime = new Date(recentEvents[0].receivedAt).getTime();
      setLastSeenTime(newestTime);
      localStorage.setItem("lastSeenTime", String(newestTime));
      setHasUnread(false);
    }
  };

  const connectRepo = async (repoFullName: string) => {
    setConnectingRepo(repoFullName);
    setError(null);
    setSuccessMessage(null);

    try {
      const response = await fetch(`${BACKEND_URL}/api/repos/connect`, {
        method: "POST",
        headers,
        body: JSON.stringify({ repoFullName }),
      });

      if (!response.ok) {
        const errData = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error ?? `HTTP ${response.status}`);
      }

      setSuccessMessage(`Successfully connected ${repoFullName}!`);
      setActivityRefreshTrigger((t) => t + 1);

      // Refresh lists
      await Promise.all([fetchRepos(), fetchConnectedRepos()]);
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to connect repo";
      setError(message);
      setTimeout(() => setError(null), 5000);
    } finally {
      setConnectingRepo(null);
    }
  };

  const disconnectRepo = async (id: string, fullName: string) => {
    if (!confirm(`Are you sure you want to disconnect ${fullName}? This will also delete its registered webhooks and automation rules.`)) {
      return;
    }
    
    setDisconnectingRepoId(id);
    setError(null);
    setSuccessMessage(null);

    try {
      const response = await fetch(`${BACKEND_URL}/api/repos/${id}`, {
        method: "DELETE",
        headers,
      });

      if (!response.ok) {
        const errData = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error ?? `HTTP ${response.status}`);
      }

      setSuccessMessage(`Successfully disconnected ${fullName}!`);
      setActivityRefreshTrigger((t) => t + 1);
      
      if (selectedRepoId === id) {
        setSelectedRepoId(null);
      }

      await Promise.all([fetchRepos(), fetchConnectedRepos()]);
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to disconnect repository";
      setError(message);
      setTimeout(() => setError(null), 5000);
    } finally {
      setDisconnectingRepoId(null);
    }
  };

  const testWebhookPing = async (id: string, fullName: string) => {
    setTestingPingId(id);
    setError(null);
    setSuccessMessage(null);

    try {
      const response = await fetch(`${BACKEND_URL}/api/repos/${id}/ping`, {
        method: "POST",
        headers,
      });

      if (!response.ok) {
        const errData = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error ?? `HTTP ${response.status}`);
      }

      setSuccessMessage(`Sanity webhook ping test triggered for ${fullName}!`);
      setActivityRefreshTrigger((t) => t + 1);
      setTimeout(() => setSuccessMessage(null), 4000);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to trigger ping test";
      setError(message);
      setTimeout(() => setError(null), 5000);
    } finally {
      setTestingPingId(null);
    }
  };

  const testSlackPing = async (id: string, fullName: string) => {
    setTestingSlackId(id);
    setError(null);
    setSuccessMessage(null);

    try {
      const response = await fetch(`${BACKEND_URL}/api/repos/${id}/slack-ping`, {
        method: "POST",
        headers,
      });

      if (!response.ok) {
        const errData = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error ?? `HTTP ${response.status}`);
      }

      setSuccessMessage(`Sanity Slack notification ping sent for ${fullName}! Check your Slack channel.`);
      setActivityRefreshTrigger((t) => t + 1);
      setTimeout(() => setSuccessMessage(null), 4000);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to trigger Slack ping test";
      setError(message);
      setTimeout(() => setError(null), 5000);
    } finally {
      setTestingSlackId(null);
    }
  };


  return (
    <div className={theme} style={{ minHeight: "100vh", background: "var(--bg-primary)", backgroundImage: "var(--gradient-bg)", color: "var(--text-primary)", transition: "background-color 0.3s ease, color 0.3s ease" }}>
      {/* ── Header ──────────────────────────────────────── */}
      <header
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "16px 32px",
          borderBottom: "1px solid var(--border-subtle)",
          backdropFilter: "blur(12px)",
          position: "sticky",
          top: 0,
          zIndex: 10,
          background: theme === "dark" ? "rgba(10, 10, 15, 0.8)" : "rgba(245, 245, 250, 0.8)",
          transition: "background-color 0.3s ease, border-color 0.3s ease"
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <div
            style={{
              width: "36px",
              height: "36px",
              borderRadius: "10px",
              background: "var(--gradient-primary)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22" />
            </svg>
          </div>
          <h1 style={{ fontSize: "1.25rem", fontWeight: 700, letterSpacing: "-0.01em" }}>
            <span className="gradient-text">GITBOT</span>
          </h1>
        </div>

        {/* Header Controls */}
        <div style={{ display: "flex", alignItems: "center", gap: "20px" }}>
          
          {/* Light/Dark Toggle */}
          <button
            onClick={toggleTheme}
            style={{
              background: "rgba(255,255,255,0.03)",
              border: "1px solid var(--border-subtle)",
              borderRadius: "10px",
              width: "36px",
              height: "36px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              fontSize: "1.1rem",
              color: "var(--text-primary)",
              transition: "all 0.2s",
            }}
            title={theme === "dark" ? "Switch to Light Theme" : "Switch to Dark Theme"}
          >
            {theme === "dark" ? "☀️" : "🌙"}
          </button>

          {/* Notification Bell Dropdown */}
          <div className="notification-bell-container" onMouseEnter={handleMarkAsRead}>
            <button
              style={{
                background: "rgba(255,255,255,0.03)",
                border: "1px solid var(--border-subtle)",
                borderRadius: "10px",
                width: "36px",
                height: "36px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
                position: "relative",
                color: "var(--text-primary)",
                transition: "all 0.2s",
              }}
              title="Recent notifications"
            >
              🔔
              {hasUnread && <div className="notification-badge" />}
            </button>

            {/* Hover dropdown list (3 items) */}
            <div className="notification-dropdown">
              <div style={{ padding: "12px 16px", borderBottom: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: "0.8rem", fontWeight: 700 }}>Recent Activities</span>
                {hasUnread && (
                  <button
                    onClick={handleMarkAsRead}
                    style={{ background: "transparent", border: "none", color: "var(--accent-indigo)", fontSize: "0.72rem", cursor: "pointer", fontWeight: 600 }}
                  >
                    Mark read
                  </button>
                )}
              </div>
              <div style={{ maxHeight: "280px", overflowY: "auto" }}>
                {recentEvents.length === 0 ? (
                  <div style={{ padding: "20px", textAlign: "center", fontSize: "0.78rem", color: "var(--text-muted)" }}>
                    No notifications yet.
                  </div>
                ) : (
                  recentEvents.map((event) => {
                    const isNew = new Date(event.receivedAt).getTime() > lastSeenTime;
                    return (
                      <div
                        key={event.id}
                        style={{
                          padding: "12px 16px",
                          borderBottom: "1px solid var(--border-subtle)",
                          // Unread highlighted in shades of blue/purple, seen dull
                          background: isNew ? "rgba(99, 102, 241, 0.08)" : "rgba(255, 255, 255, 0.01)",
                          display: "flex",
                          flexDirection: "column",
                          gap: "4px",
                          transition: "background 0.2s",
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <span style={{ fontSize: "0.72rem", fontWeight: 700, color: "var(--text-primary)" }}>{event.repoName}</span>
                          <span style={{ fontSize: "0.62rem", color: "var(--text-muted)" }}>
                            {new Date(event.receivedAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
                          </span>
                        </div>
                        <p style={{ fontSize: "0.75rem", color: "var(--text-secondary)", lineHeight: 1.3 }}>
                          <strong style={{ color: "var(--text-primary)" }}>@{event.author}</strong> {event.summary}
                        </p>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* User Profile + Logout */}
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <div style={{ textAlign: "right" }}>
              <p style={{ fontSize: "0.85rem", fontWeight: 600, color: "var(--text-primary)" }}>{userName}</p>
              <p style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>@{githubLogin}</p>
            </div>
            {userImage && (
              <img
                src={userImage}
                alt={userName}
                style={{
                  width: "36px",
                  height: "36px",
                  borderRadius: "50%",
                  border: "2px solid var(--border-subtle)",
                }}
              />
            )}
            <button
              onClick={() => void signOut({ callbackUrl: "/" })}
              style={{
                padding: "6px 12px",
                fontSize: "0.75rem",
                fontWeight: 600,
                background: "rgba(244, 63, 94, 0.08)",
                border: "1px solid rgba(244, 63, 94, 0.2)",
                borderRadius: "8px",
                color: "var(--accent-rose)",
                cursor: "pointer",
                transition: "all 0.2s",
              }}
              title="Sign out of GITBOT"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      {/* ── Alerts ──────────────────────────────────────── */}
      {error && (
        <div
          style={{
            margin: "20px 32px 0",
            padding: "14px 20px",
            background: "rgba(244, 63, 94, 0.1)",
            border: "1px solid rgba(244, 63, 94, 0.3)",
            borderRadius: "12px",
            color: "var(--accent-rose)",
            fontSize: "0.9rem",
            display: "flex",
            alignItems: "center",
            gap: "10px",
          }}
          className="animate-fade-in-up"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="10" />
            <line x1="15" y1="9" x2="9" y2="15" />
            <line x1="9" y1="9" x2="15" y2="15" />
          </svg>
          {error}
        </div>
      )}

      {successMessage && (
        <div
          style={{
            margin: "20px 32px 0",
            padding: "14px 20px",
            background: "rgba(16, 185, 129, 0.1)",
            border: "1px solid rgba(16, 185, 129, 0.3)",
            borderRadius: "12px",
            color: "var(--accent-emerald)",
            fontSize: "0.9rem",
            display: "flex",
            alignItems: "center",
            gap: "10px",
          }}
          className="animate-fade-in-up"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polyline points="20 6 9 17 4 12" />
          </svg>
          {successMessage}
        </div>
      )}

      {/* ── Main Content ────────────────────────────────── */}
      <main
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: "24px",
          padding: "32px",
          maxWidth: "1400px",
          margin: "0 auto",
        }}
      >
        {/* ── Left Panel: Available Repos ──────────────── */}
        <section className="glass-card" style={{ padding: "28px", overflow: "hidden" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "20px" }}>
            <div
              style={{
                width: "32px",
                height: "32px",
                borderRadius: "8px",
                background: "rgba(99, 102, 241, 0.15)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--accent-indigo)" strokeWidth="2">
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
            </div>
            <h2 style={{ fontSize: "1.1rem", fontWeight: 700 }}>Connect a Repository</h2>
          </div>

          {loadingRepos ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="skeleton" style={{ height: "72px", width: "100%" }} />
              ))}
            </div>
          ) : repos.length === 0 ? (
            <div
              style={{
                padding: "40px 20px",
                textAlign: "center",
                color: "var(--text-muted)",
              }}
            >
              <p>No repositories found.</p>
              <p style={{ fontSize: "0.85rem", marginTop: "8px" }}>Make sure your GitHub token has the correct permissions.</p>
            </div>
          ) : (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "8px",
                maxHeight: "calc(100vh - 280px)",
                overflowY: "auto",
                paddingRight: "4px",
              }}
            >
              {repos.map((repo) => (
                <div
                  key={repo.full_name}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "14px 16px",
                    borderRadius: "12px",
                    background: "rgba(255, 255, 255, 0.02)",
                    border: "1px solid var(--border-subtle)",
                    transition: "all 0.2s",
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <p style={{ fontWeight: 600, fontSize: "0.9rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {repo.full_name}
                      </p>
                      {repo.private && (
                        <span
                          style={{
                            fontSize: "0.65rem",
                            padding: "2px 8px",
                            borderRadius: "6px",
                            background: "rgba(245, 158, 11, 0.15)",
                            color: "var(--accent-amber)",
                            fontWeight: 600,
                            flexShrink: 0,
                          }}
                        >
                          Private
                        </span>
                      )}
                    </div>
                    {repo.description && (
                      <p
                        style={{
                          color: "var(--text-muted)",
                          fontSize: "0.8rem",
                          marginTop: "4px",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {repo.description}
                      </p>
                    )}
                  </div>

                  {repo.connected ? (
                    <span
                      style={{
                        fontSize: "0.8rem",
                        padding: "6px 14px",
                        borderRadius: "8px",
                        background: "rgba(16, 185, 129, 0.1)",
                        color: "var(--accent-emerald)",
                        fontWeight: 600,
                        flexShrink: 0,
                        marginLeft: "12px",
                      }}
                    >
                      ✓ Connected
                    </span>
                  ) : (
                    <button
                      onClick={() => connectRepo(repo.full_name)}
                      disabled={connectingRepo === repo.full_name}
                      className="glow-button"
                      style={{
                        padding: "6px 18px",
                        fontSize: "0.8rem",
                        flexShrink: 0,
                        marginLeft: "12px",
                      }}
                    >
                      {connectingRepo === repo.full_name ? (
                        <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ animation: "spin 1s linear infinite" }}>
                            <circle cx="12" cy="12" r="10" strokeDasharray="60" strokeDashoffset="20" />
                          </svg>
                          Connecting…
                        </span>
                      ) : (
                        "Connect"
                      )}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* ── Right Panel: Connected Repos + Rules ─────────── */}
        <section className="glass-card" style={{ padding: "28px", overflow: "hidden" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "20px" }}>
            <div
              style={{
                width: "32px",
                height: "32px",
                borderRadius: "8px",
                background: "rgba(16, 185, 129, 0.15)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--accent-emerald)" strokeWidth="2">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </div>
            <h2 style={{ fontSize: "1.1rem", fontWeight: 700 }}>Connected Repositories</h2>
            <span
              style={{
                fontSize: "0.75rem",
                padding: "2px 10px",
                borderRadius: "10px",
                background: "rgba(99, 102, 241, 0.15)",
                color: "var(--accent-indigo)",
                fontWeight: 600,
              }}
            >
              {connectedRepos.length}
            </span>
          </div>

          {loadingConnected ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              {[1, 2, 3].map((i) => (
                <div key={i} className="skeleton" style={{ height: "72px", width: "100%" }} />
              ))}
            </div>
          ) : connectedRepos.length === 0 ? (
            <div
              style={{
                padding: "60px 20px",
                textAlign: "center",
                color: "var(--text-muted)",
              }}
            >
              <div
                style={{
                  width: "56px",
                  height: "56px",
                  margin: "0 auto 16px",
                  borderRadius: "14px",
                  background: "rgba(255, 255, 255, 0.03)",
                  border: "1px dashed var(--border-subtle)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="1.5">
                  <rect x="3" y="3" width="18" height="18" rx="4" />
                  <line x1="12" y1="8" x2="12" y2="16" />
                  <line x1="8" y1="12" x2="16" y2="12" />
                </svg>
              </div>
              <p style={{ fontWeight: 500 }}>No repositories connected yet</p>
              <p style={{ fontSize: "0.85rem", marginTop: "6px" }}>
                Select a repository from the left panel to get started.
              </p>
            </div>
          ) : (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "8px",
                maxHeight: "calc(100vh - 280px)",
                overflowY: "auto",
                paddingRight: "4px",
              }}
            >
              {connectedRepos.map((repo, index) => (
                <div key={repo.id}>
                  <div
                    className="animate-fade-in-up"
                    style={{
                      padding: "16px",
                      borderRadius: "12px",
                      background: selectedRepoId === repo.id
                        ? "rgba(99, 102, 241, 0.08)"
                        : "rgba(16, 185, 129, 0.04)",
                      border: selectedRepoId === repo.id
                        ? "1px solid rgba(99, 102, 241, 0.25)"
                        : "1px solid rgba(16, 185, 129, 0.12)",
                      animationDelay: `${index * 0.05}s`,
                      cursor: "pointer",
                      transition: "all 0.2s",
                    }}
                    onClick={() =>
                      setSelectedRepoId(selectedRepoId === repo.id ? null : repo.id)
                    }
                  >
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                      <div>
                        <p style={{ fontWeight: 600, fontSize: "0.9rem" }}>{repo.repoFullName}</p>
                        <p style={{ color: "var(--text-muted)", fontSize: "0.78rem", marginTop: "4px" }}>
                          Connected {new Date(repo.createdAt).toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })}
                        </p>
                      </div>
                      
                      {/* Connection Actions (Ping sanity test & Disconnect) */}
                      <div style={{ display: "flex", alignItems: "center", gap: "12px" }} onClick={(e) => e.stopPropagation()}>
                        
                        {/* Ping Test Button */}
                        <button
                          onClick={() => testWebhookPing(repo.id, repo.repoFullName)}
                          disabled={testingPingId === repo.id}
                          style={{
                            padding: "4px 8px",
                            fontSize: "0.7rem",
                            fontWeight: 600,
                            borderRadius: "6px",
                            background: "rgba(245, 158, 11, 0.08)",
                            border: "1px solid rgba(245, 158, 11, 0.2)",
                            color: "var(--accent-amber)",
                            cursor: "pointer",
                            transition: "all 0.2s",
                          }}
                          title="Send test webhook ping from GitHub"
                        >
                          {testingPingId === repo.id ? "Testing..." : "⚡ Ping Test"}
                        </button>

                        {/* Slack Test Button */}
                        <button
                          onClick={() => testSlackPing(repo.id, repo.repoFullName)}
                          disabled={testingSlackId === repo.id}
                          style={{
                            padding: "4px 8px",
                            fontSize: "0.7rem",
                            fontWeight: 600,
                            borderRadius: "6px",
                            background: "rgba(99, 102, 241, 0.08)",
                            border: "1px solid rgba(99, 102, 241, 0.2)",
                            color: "var(--accent-indigo)",
                            cursor: "pointer",
                            transition: "all 0.2s",
                          }}
                          title="Send test notification ping directly to Slack"
                        >
                          {testingSlackId === repo.id ? "Testing..." : "💬 Slack Test"}
                        </button>


                        {/* Disconnect Button */}
                        <button
                          onClick={() => disconnectRepo(repo.id, repo.repoFullName)}
                          disabled={disconnectingRepoId === repo.id}
                          style={{
                            padding: "4px 8px",
                            fontSize: "0.7rem",
                            fontWeight: 600,
                            borderRadius: "6px",
                            background: "rgba(244, 63, 94, 0.08)",
                            border: "1px solid rgba(244, 63, 94, 0.2)",
                            color: "var(--accent-rose)",
                            cursor: "pointer",
                            transition: "all 0.2s",
                          }}
                          title="Disconnect repository"
                        >
                          {disconnectingRepoId === repo.id ? "Disconnecting..." : "✕ Disconnect"}
                        </button>

                        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                          <div
                            style={{
                              width: "8px",
                              height: "8px",
                              borderRadius: "50%",
                              background: "var(--accent-emerald)",
                              boxShadow: "0 0 8px rgba(16, 185, 129, 0.5)",
                            }}
                          />
                          <span style={{ fontSize: "0.78rem", color: "var(--accent-emerald)", fontWeight: 500 }}>
                            Active
                          </span>
                        </div>
                        {/* Rules toggle indicator */}
                        <svg
                          width="16"
                          height="16"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="var(--text-muted)"
                          strokeWidth="2"
                          style={{
                            transform: selectedRepoId === repo.id ? "rotate(180deg)" : "rotate(0deg)",
                            transition: "transform 0.2s",
                          }}
                          onClick={() =>
                            setSelectedRepoId(selectedRepoId === repo.id ? null : repo.id)
                          }
                        >
                          <polyline points="6 9 12 15 18 9" />
                        </svg>
                      </div>
                    </div>

                    {/* Event badges */}
                    <div
                      style={{
                        display: "flex",
                        gap: "6px",
                        marginTop: "10px",
                        flexWrap: "wrap",
                      }}
                    >
                      {["issues", "pull_request", "push"].map((event) => (
                        <span
                          key={event}
                          style={{
                            fontSize: "0.7rem",
                            padding: "3px 10px",
                            borderRadius: "6px",
                            background: "rgba(255, 255, 255, 0.04)",
                            color: "var(--text-secondary)",
                            fontWeight: 500,
                          }}
                        >
                          {event}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Rule Panel — shown when this repo is selected */}
                  {selectedRepoId === repo.id && (
                    <RulePanel
                      repositoryId={repo.id}
                      repoFullName={repo.repoFullName}
                      backendToken={backendToken}
                      onClose={() => setSelectedRepoId(null)}
                    />
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      {/* Activity Timeline Feed at the bottom */}
      <div style={{ maxWidth: "1400px", margin: "0 auto", padding: "0 32px 40px" }}>
        <ActivityFeed backendToken={backendToken} refreshTrigger={activityRefreshTrigger} />
      </div>

      {/* Inline keyframes for spinner */}
      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }

        @media (max-width: 768px) {
          main {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>
    </div>
  );
}
