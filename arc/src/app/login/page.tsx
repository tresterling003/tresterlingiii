import { AuthForm } from "@/components/AuthForm";
import { Logo } from "@/components/Logo";

export default function Login() {
  return (
    <main className="mx-auto max-w-md min-h-dvh px-6 safe-t flex flex-col justify-center">
      <Logo size={88} />
      <h1 className="display text-[56px] mt-6">Back to work.</h1>
      <p className="text-muted mt-3 mb-8">Enter your passcode.</p>
      <AuthForm mode="login" />
    </main>
  );
}
