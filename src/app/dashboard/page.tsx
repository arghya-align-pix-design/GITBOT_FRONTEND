import { auth } from "@/auth";
import { redirect } from "next/navigation";
import DashboardClient from "./DashboardClient";

export default async function DashboardPage() {
  const session = await auth();

  // If no session, redirect to sign-in
  if (!session?.user) {
    redirect("/");
  }

  const backendToken = session.backendToken ?? "";
  const userName = session.user.name ?? "User";
  const userImage = session.user.image ?? "";
  const githubLogin = session.user.githubLogin ?? "";

  return (
    <DashboardClient
      backendToken={backendToken}
      userName={userName}
      userImage={userImage}
      githubLogin={githubLogin}
    />
  );
}
