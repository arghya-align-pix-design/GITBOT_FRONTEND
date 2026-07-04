import type { DefaultSession, Account, Profile } from "next-auth";
import type { JWT as DefaultJWT } from "next-auth/jwt";

declare module "next-auth" {
  interface Session extends DefaultSession {
    user: {
      githubLogin?: string;
    } & DefaultSession["user"];
    backendToken?: string;
  }
}

declare module "next-auth/jwt" {
  interface JWT extends DefaultJWT {
    githubLogin?: string;
    accessToken?: string;
    githubId?: string;
  }
}
