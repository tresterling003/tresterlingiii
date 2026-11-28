/**
 * Runs synchronously in <head> before first paint: applies the saved theme and
 * sidebar state so neither flashes. Plain module (not "use client") so the
 * string can be inlined by the server-rendered root layout.
 */
export const THEME_KEY = "raiderrecruit.theme";
export const SIDEBAR_KEY = "raiderrecruit.sidebar";

export const BOOT_SCRIPT = `(function(){try{var d=document.documentElement;var p=localStorage.getItem("${THEME_KEY}")||"system";var dark=p==="dark"||(p==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);d.setAttribute("data-theme",dark?"dark":"light");if(localStorage.getItem("${SIDEBAR_KEY}")==="collapsed")d.setAttribute("data-sidebar","collapsed")}catch(e){}})()`;
