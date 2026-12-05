import type { Metadata } from "next";
import { AuthExperience } from "@/components/auth-experience";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; message?: string; next?: string; resend?: string }> }) {
  const { error, message, next, resend } = await searchParams;
  return <AuthExperience initialTab="signin" error={error} message={message} next={next} showResend={resend === "1"}/>;
}
