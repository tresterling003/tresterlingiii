import { useMemo } from "react";
import { navigate, useLocation } from "../router";

export function usePathname(): string {
  return useLocation().path;
}

export function useSearchParams(): URLSearchParams {
  const { search } = useLocation();
  return useMemo(() => new URLSearchParams(search), [search]);
}

export function useRouter() {
  return useMemo(
    () => ({
      push: (href: string, o?: { scroll?: boolean }) => navigate(href, { scroll: o?.scroll }),
      replace: (href: string, o?: { scroll?: boolean }) => navigate(href, { replace: true, scroll: o?.scroll }),
      back: () => history.back(),
      forward: () => history.forward(),
      refresh: () => {},
      prefetch: () => {},
    }),
    [],
  );
}

export function notFound(): never {
  throw new Error("Not found");
}

export function redirect(href: string): never {
  navigate(href, { replace: true });
  throw new Error("Redirecting");
}
