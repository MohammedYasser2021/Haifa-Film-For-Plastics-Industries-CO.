import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

// Light is the default.  The choice is remembered on this device ("theme" = "light" | "dark").
const KEY = "theme";
const read = () => { try { return localStorage.getItem(KEY) === "dark" ? "dark" : "light"; } catch { return "light"; } };
const paint = (theme) => {
  const el = document.documentElement;
  el.classList.toggle("dark", theme === "dark");
  el.style.colorScheme = theme;   // native date pickers, scrollbars and <select> lists follow the theme
};

paint(read());   // before the first render, so there is no white flash

const Ctx = createContext({ theme: "light", setTheme: () => {}, toggle: () => {} });
export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(read);
  const setTheme = useCallback((v) => { try { localStorage.setItem(KEY, v); } catch { /* private mode */ } setThemeState(v); }, []);
  const toggle = useCallback(() => setTheme(theme === "dark" ? "light" : "dark"), [theme, setTheme]);
  useEffect(() => paint(theme), [theme]);
  return <Ctx.Provider value={{ theme, setTheme, toggle }}>{children}</Ctx.Provider>;
}
export const useTheme = () => useContext(Ctx);
