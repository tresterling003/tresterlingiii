import { AuthForm } from "@/components/AuthForm";
import { Logo } from "@/components/Logo";

export const dynamic = "force-dynamic";

export default function Signup() {
  return (
    <main className="mx-auto max-w-md min-h-dvh px-6 safe-t pb-10 flex flex-col justify-center">
      <Logo size={96} wordmark />
      <h1 className="display text-[56px] mt-6">Start your arc.</h1>
      <p className="text-muted mt-3 mb-8">Make your account, answer a few questions like a coach would ask, then pick your program. It&apos;s built around you.</p>
      <AuthForm mode="signup" needsCode={!!process.env.ARC_SETUP_CODE} />
    </main>
  );
}
