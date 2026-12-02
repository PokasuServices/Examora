"use client";

import * as React from "react";
import type { AuthenticatedUser } from "@examora/types";
import { ApiError, apiRequest, type ApiRequestOptions, type ExamoraApp } from "./api-client";

/**
 * The page-load session restore, shared while it is in flight. React runs
 * effects twice in development (Strict Mode): two /auth/refresh calls with the
 * same cookie would race, the second would find its token already rotated and
 * fail, and the page would show you signed out. Sharing one request makes both
 * runs get the same answer.
 */
const bootstrapRefresh = new Map<string, Promise<{ accessToken: string }>>();

/** The server didn't answer (restarting, offline, a proxy error): worth retrying, not a sign-out. */
const isUnreachable = (err: unknown): boolean => !(err instanceof ApiError) || err.status >= 500;

async function refreshWithRetry(
  baseUrl: string,
  app?: ExamoraApp,
): Promise<{ accessToken: string }> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await apiRequest<{ accessToken: string }>("/auth/refresh", {
        baseUrl,
        app,
        method: "POST",
      });
    } catch (err) {
      if (!isUnreachable(err) || attempt >= 3) throw err;
      await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt));
    }
  }
}

function refreshOnce(baseUrl: string, app?: ExamoraApp): Promise<{ accessToken: string }> {
  let pending = bootstrapRefresh.get(baseUrl);
  if (!pending) {
    pending = refreshWithRetry(baseUrl, app);
    bootstrapRefresh.set(baseUrl, pending);
    const forget = () => {
      // Keep it a moment so the second Strict Mode run still finds it.
      setTimeout(() => bootstrapRefresh.delete(baseUrl), 1000);
    };
    pending.then(forget, forget);
  }
  return pending;
}

export interface RegisterPayload {
  email: string;
  password: string;
  firstName?: string;
  lastName?: string;
  consentVersion: string;
  acceptTerms: boolean;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";

export interface AuthContextValue {
  status: AuthStatus;
  user: AuthenticatedUser | null;
  accessToken: string | null;
  /** Signs in and resolves with the signed-in person. */
  login: (payload: LoginPayload) => Promise<AuthenticatedUser>;
  register: (payload: RegisterPayload) => Promise<void>;
  logout: () => Promise<void>;
  refetchUser: () => Promise<void>;
  /**
   * A new access token from the refresh cookie, then the user again. For
   * when what the token says has changed, e.g. a parent's centre after they
   * add a child at another one (ADR-0035).
   */
  refreshSession: () => Promise<void>;
  completeOAuthCallback: (accessToken: string) => Promise<void>;
  /**
   * Why the session ended on its own, e.g. the institute's licence was
   * suspended. Sign-in pages show it; cleared on the next sign-in.
   */
  signedOutReason: string | null;
  /** Authenticated request helper, pre-bound to the current base URL + access token. */
  request: <T>(
    path: string,
    options?: Omit<ApiRequestOptions, "baseUrl" | "accessToken">,
  ) => Promise<T>;
}

/** 403 codes that mean the whole institute is shut off, not just this request. */
const LICENCE_BLOCK_CODES = new Set([
  "LICENCE_SUSPENDED",
  "LICENCE_EXPIRED",
  "LICENCE_NOT_STARTED",
]);

export const isLicenceBlock = (err: unknown): err is ApiError =>
  err instanceof ApiError && err.status === 403 && LICENCE_BLOCK_CODES.has(err.code ?? "");

const AuthContext = React.createContext<AuthContextValue | undefined>(undefined);

/**
 * Session bootstrap: on mount, silently exchanges the HttpOnly refresh
 * cookie for a fresh access token (ADR-0006) so a page reload doesn't force
 * a re-login. Shared by apps/web and apps/admin — see ADR-0011.
 */
export function AuthProvider({
  baseUrl,
  app,
  children,
}: {
  baseUrl: string;
  /**
   * Which app this is (sent as X-Examora-App). Since 1.1 both apps share one
   * session (ADR-0038): the staff workspace is /staff on the site's address.
   */
  app?: ExamoraApp;
  children: React.ReactNode;
}): React.ReactElement {
  const [status, setStatus] = React.useState<AuthStatus>("loading");
  const [user, setUser] = React.useState<AuthenticatedUser | null>(null);
  const [accessToken, setAccessToken] = React.useState<string | null>(null);
  const [signedOutReason, setSignedOutReason] = React.useState<string | null>(null);

  const fetchMe = React.useCallback(
    async (token: string) => {
      const me = await apiRequest<AuthenticatedUser>("/auth/me", {
        baseUrl,
        app,
        method: "GET",
        accessToken: token,
      });
      setUser(me);
    },
    [baseUrl, app],
  );

  React.useEffect(() => {
    let cancelled = false;

    async function bootstrap(): Promise<void> {
      try {
        const result = await refreshOnce(baseUrl, app);
        if (cancelled) return;
        setAccessToken(result.accessToken);
        await fetchMe(result.accessToken);
        if (!cancelled) setStatus("authenticated");
      } catch (err) {
        if (cancelled) return;
        if (isLicenceBlock(err)) setSignedOutReason(err.message);
        setAccessToken(null);
        setUser(null);
        setStatus("unauthenticated");
      }
    }

    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, [baseUrl, app, fetchMe]);

  const login = React.useCallback(
    async (payload: LoginPayload) => {
      const result = await apiRequest<{ accessToken: string; user: AuthenticatedUser }>(
        "/auth/login",
        { baseUrl, app, method: "POST", body: payload },
      );
      setAccessToken(result.accessToken);
      setUser(result.user);
      setSignedOutReason(null);
      setStatus("authenticated");
      return result.user;
    },
    [baseUrl, app],
  );

  const register = React.useCallback(
    async (payload: RegisterPayload) => {
      const result = await apiRequest<{ accessToken: string; user: AuthenticatedUser }>(
        "/auth/register",
        { baseUrl, app, method: "POST", body: payload },
      );
      setAccessToken(result.accessToken);
      setUser(result.user);
      setStatus("authenticated");
    },
    [baseUrl, app],
  );

  const logout = React.useCallback(async () => {
    try {
      await apiRequest("/auth/logout", { baseUrl, app, method: "POST", accessToken });
    } finally {
      setAccessToken(null);
      setUser(null);
      setStatus("unauthenticated");
    }
  }, [baseUrl, app, accessToken]);

  const refetchUser = React.useCallback(async () => {
    if (!accessToken) return;
    await fetchMe(accessToken);
  }, [accessToken, fetchMe]);

  /** Completes the Google OAuth redirect (the refresh cookie is already set by the callback). */
  const completeOAuthCallback = React.useCallback(
    async (token: string) => {
      setAccessToken(token);
      await fetchMe(token);
      setStatus("authenticated");
    },
    [fetchMe],
  );

  // Latest token for retries, and one shared in-flight refresh so parallel
  // 401s don't each rotate the refresh cookie.
  const tokenRef = React.useRef<string | null>(accessToken);
  tokenRef.current = accessToken;
  const refreshingRef = React.useRef<Promise<string | null> | null>(null);

  const refreshAccessToken = React.useCallback((): Promise<string | null> => {
    if (!refreshingRef.current) {
      // Shares the page-load refresh too: a request that went out before the
      // session was restored must not rotate the cookie a second time.
      refreshingRef.current = refreshOnce(baseUrl, app)
        .then((result) => {
          tokenRef.current = result.accessToken;
          setAccessToken(result.accessToken);
          return result.accessToken;
        })
        .catch((err: unknown) => {
          // Still unreachable after retries: keep the session; this request
          // fails and the page offers to try again.
          if (isUnreachable(err)) return null;
          if (isLicenceBlock(err)) setSignedOutReason(err.message);
          tokenRef.current = null;
          setAccessToken(null);
          setUser(null);
          setStatus("unauthenticated");
          return null;
        })
        .finally(() => {
          refreshingRef.current = null;
        });
    }
    return refreshingRef.current;
  }, [baseUrl, app]);

  /**
   * Access tokens are short-lived (15 min), so a tab left open expires. On a
   * 401 we refresh once from the HttpOnly cookie and retry the request.
   */
  const requestFn = React.useCallback(
    async <T,>(
      path: string,
      options: Omit<ApiRequestOptions, "baseUrl" | "accessToken" | "app"> = {},
    ): Promise<T> => {
      const sentToken = tokenRef.current ?? accessToken;
      try {
        return await apiRequest<T>(path, { ...options, baseUrl, app, accessToken: sentToken });
      } catch (err) {
        // The institute's licence was suspended or ended mid-session: end it
        // here too (the API refuses everything else) and say why.
        if (isLicenceBlock(err)) {
          tokenRef.current = null;
          setAccessToken(null);
          setUser(null);
          setSignedOutReason(err.message);
          setStatus("unauthenticated");
          void apiRequest("/auth/logout", {
            baseUrl,
            app,
            method: "POST",
            accessToken: sentToken,
          }).catch(() => undefined);
          throw err;
        }
        if (!(err instanceof ApiError) || err.status !== 401 || path.startsWith("/auth/")) {
          throw err;
        }
        // Another request may already have refreshed while this one was in flight.
        const fresh =
          tokenRef.current && tokenRef.current !== sentToken
            ? tokenRef.current
            : await refreshAccessToken();
        if (!fresh) throw err;
        return apiRequest<T>(path, { ...options, baseUrl, app, accessToken: fresh });
      }
    },
    [baseUrl, app, accessToken, refreshAccessToken],
  );

  const refreshSession = React.useCallback(async () => {
    const fresh = await refreshAccessToken();
    if (fresh) await fetchMe(fresh);
  }, [refreshAccessToken, fetchMe]);

  const value = React.useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      accessToken,
      login,
      register,
      logout,
      refetchUser,
      refreshSession,
      completeOAuthCallback,
      signedOutReason,
      request: requestFn,
    }),
    [
      status,
      user,
      accessToken,
      login,
      register,
      logout,
      refetchUser,
      refreshSession,
      completeOAuthCallback,
      signedOutReason,
      requestFn,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = React.useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
