import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { AuthForm } from "@/components/AuthForm";
import { Logo } from "@/components/Logo";

export const dynamic = "force-dynamic";

export default async function Setup() {
  const any = await db.one("select 1 as x from users limit 1");
  if (any) redirect("/login");
  return (
    <main className="mx-auto max-w-md min-h-dvh px-6 safe-t flex flex-col justify-center">
      <Logo size={96} wordmark />
      <h1 className="display text-[56px] mt-6">Start your arc.</h1>
      <p className="text-muted mt-3 mb-8">Your season program is already loaded: Prologue starts Monday Nov 30. Create the passcode that protects your data.</p>
      <AuthForm mode="setup" needsCode={!!process.env.ARC_SETUP_CODE} />
    </main>
  );
}
