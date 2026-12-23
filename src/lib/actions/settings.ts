"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth";
import { updateSettings } from "@/lib/settings";
import type { ActionResult, SettingsInput } from "@/lib/types";
import { fieldErrorsFromZod, firstZodError, settingsSchema } from "@/lib/validation";

export async function updateSettingsAction(input: SettingsInput): Promise<ActionResult> {
  if (!(await getSession())) {
    return { ok: false, error: "Your session has expired. Sign in again." };
  }
  const parsed = settingsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: firstZodError(parsed.error),
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }
  try {
    updateSettings(parsed.data);
    revalidatePath("/settings");
    revalidatePath("/invoices");
    revalidatePath("/customers");
    revalidatePath("/services");
    return { ok: true, message: "Settings saved." };
  } catch (error) {
    console.error(error);
    return { ok: false, error: "Could not save settings. Please try again." };
  }
}
