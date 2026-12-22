import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
type Appearance = "light" | "dark" | "system";
const ThemeContext = createContext<{
  appearance: Appearance;
  setAppearance: (value: Appearance) => void;
} | null>(null);
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [appearance, setAppearance] = useState<Appearance>(() => {
    try {
      const value = sessionStorage.getItem("briefready-appearance");
      if (value === "light" || value === "dark" || value === "system")
        return value;
    } catch {
      /* Storage is optional. */
    }
    return "dark";
  });
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const theme =
        appearance === "system"
          ? media.matches
            ? "dark"
            : "light"
          : appearance;
      document.documentElement.dataset.theme = theme;
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute("content", theme === "dark" ? "#101B24" : "#F6F4EF");
    };
    apply();
    try {
      sessionStorage.setItem("briefready-appearance", appearance);
    } catch {
      /* Works without storage. */
    }
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [appearance]);
  return (
    <ThemeContext.Provider value={{ appearance, setAppearance }}>
      {children}
    </ThemeContext.Provider>
  );
}
// Kept beside its provider to keep this small shared API together.
// eslint-disable-next-line react-refresh/only-export-components
export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("ThemeProvider is required");
  return context;
}
