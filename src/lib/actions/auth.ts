"use server";

import { redirect } from "next/navigation";
import { createSession, destroySession, getAdminEmail } from "@/lib/auth";
import { verifyPassword } from "@/lib/password";
import type { ActionResult } from "@/lib/types";
import { fieldErrorsFromZod, firstZodError, loginSchema } from "@/lib/validation";

export async function loginAction(input: { email: string; password: string }): Promise<ActionResult> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: firstZodError(parsed.error),
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }

  const adminEmail = getAdminEmail();
  const storedHash = process.env.ADMIN_PASSWORD_HASH ?? "";
  const emailMatches = Boolean(adminEmail) && parsed.data.email.trim().toLowerCase() === adminEmail;
  const passwordMatches =
    emailMatches && Boolean(storedHash) && verifyPassword(parsed.data.password, storedHash);

  if (!emailMatches || !passwordMatches) {
    return { ok: false, error: "Incorrect email or password." };
  }

  await createSession(adminEmail);
  return { ok: true };
}

export async function logoutAction(): Promise<void> {
  await destroySession();
  redirect("/login");
}
