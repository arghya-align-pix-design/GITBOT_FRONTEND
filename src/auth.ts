import NextAuth from "next-auth";
import GitHub from "next-auth/providers/github";
import { SignJWT, jwtVerify, type JWTPayload } from "jose";

/**
 * Encode the secret for HS256 signing/verification.
 * Must match the backend's encoding of NEXTAUTH_SECRET.
 */
function getSecretKey(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is not set");
  return new TextEncoder().encode(secret);
}

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8000";

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    GitHub({
      clientId: process.env.AUTH_GITHUB_ID,
      clientSecret: process.env.AUTH_GITHUB_SECRET,
      authorization: {
        params: {
          // Request repo scope so the OAuth token can manage webhooks
          scope: "read:user user:email repo",
        },
      },
    }),
  ],

  session: {
    strategy: "jwt",
    maxAge: 3 * 24 * 60 * 60, // 30 days
  },

  /**
   * Override JWT encode/decode to produce a standard JWS (HS256) token
   * instead of the default JWE. This allows the backend to verify
   * the token with a simple jwtVerify() call using the shared secret.
   */
  jwt: {
    encode: async ({ token }) => {
      if (!token) return "";
      const secretKey = getSecretKey();
      return await new SignJWT(token as unknown as JWTPayload)
        .setProtectedHeader({ alg: "HS256" })
        .setIssuedAt()
        .setExpirationTime("30d")
        .sign(secretKey);
    },
    decode: async ({ token }) => {
      if (!token) return null;
      try {
        const secretKey = getSecretKey();
        const { payload } = await jwtVerify(token, secretKey, {
          algorithms: ["HS256"],
        });
        return payload as ReturnType<typeof jwtVerify> extends Promise<{ payload: infer P }> ? P : never;
      } catch {
        return null;
      }
    },
  },

  callbacks: {
    /**
     * JWT callback — runs on every token creation/update.
     * On initial sign-in, `account` and `profile` are available.
     */
    async jwt({ token, account, profile }) {
      if (account && profile) {
        // Initial sign-in — capture GitHub data
        token.accessToken = account.access_token ?? undefined;
        token.githubLogin = (profile as { login?: string }).login ?? undefined;
        token.githubId = String((profile as { id?: number }).id ?? "");

        // Sync user to our backend database
        try {
          // We need to create a temporary JWT to authenticate with the backend
          const tempJwt = await new SignJWT({
            sub: token.sub,
            name: token.name,
            email: token.email,
            picture: token.picture,
            githubLogin: token.githubLogin,
          } as unknown as JWTPayload)
            .setProtectedHeader({ alg: "HS256" })
            .setIssuedAt()
            .setExpirationTime("5m")
            .sign(getSecretKey());

          await fetch(`${BACKEND_URL}/api/users/upsert`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${tempJwt}`,
            },
            body: JSON.stringify({
              githubId: token.githubId,
              githubLogin: token.githubLogin,
              accessToken: token.accessToken,
            }),
          });
        } catch (error) {
          console.error("Failed to upsert user to backend:", error);
        }
      }

      return token;
    },

    /**
     * Session callback — controls what the client sees.
     * We expose githubLogin and backendToken (the raw JWT string).
     */
    async session({ session, token }) {
      if (session.user) {
        session.user.githubLogin = token.githubLogin;
      }

      const secretKey = getSecretKey();
      session.backendToken = await new SignJWT({
        sub: token.sub,
        name: token.name,
        email: token.email,
        picture: token.picture,
        githubLogin: token.githubLogin,
      } as unknown as JWTPayload)
        .setProtectedHeader({ alg: "HS256" })
        .setIssuedAt()
        .setExpirationTime("30d")
        .sign(secretKey);

      return session;
    },
  },

  pages: {
    signIn: "/",
  },
});
