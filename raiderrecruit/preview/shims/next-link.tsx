import { forwardRef, type AnchorHTMLAttributes, type ReactNode } from "react";
import { navigate, toHash } from "../router";

type Props = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  href: string | { pathname?: string };
  replace?: boolean;
  scroll?: boolean;
  prefetch?: boolean | null;
  children?: ReactNode;
};

const Link = forwardRef<HTMLAnchorElement, Props>(function Link({ href, replace, scroll, prefetch: _p, onClick, children, ...rest }, ref) {
  const url = typeof href === "string" ? href : href.pathname ?? "/";
  return (
    <a
      ref={ref}
      href={toHash(url)}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        navigate(url, { replace, scroll });
      }}
      {...rest}
    >
      {children}
    </a>
  );
});

export default Link;
