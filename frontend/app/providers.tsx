"use client";

import type { ReactNode } from "react";
import {
  FluentProvider,
  makeStyles,
  webDarkTheme,
  webLightTheme,
  type Theme,
} from "@fluentui/react-components";

import { AppearanceProvider, useAppearance } from "./appearance-provider";
import { AuthProvider } from "./auth-provider";
import { LocaleProvider } from "./locale-provider";


const classicTheme: Theme = {
  ...webLightTheme,
  colorBrandBackground: "#323130",
  colorBrandBackgroundHover: "#201f1e",
  colorBrandBackgroundPressed: "#11100f",
  colorBrandForegroundOnLight: "#323130",
  colorNeutralBackground1: "#f3f2f1",
  colorNeutralBackground2: "#ffffff",
  colorNeutralForeground1: "#201f1e",
  colorNeutralForeground2: "#3b3a39",
  colorNeutralForeground3: "#605e5c",
  colorNeutralStroke1: "#c8c6c4",
};

const useAppearanceStyles = makeStyles({
  classic: {
    "--pst-surface-raised": "#ffffff",
    "--pst-text-primary": "#201f1e",
    "--pst-text-secondary": "#605e5c",
    "--pst-text-muted": "#8a8886",
    "--pst-stroke": "#c8c6c4",
    "--pst-stroke-subtle": "#edebe9",
    "--pst-danger-text": "#d13438",
    "--pst-header-bg":
      "linear-gradient(180deg, rgba(255,255,255,0.96), rgba(247,250,255,0.98))",
    "--pst-header-highlight": "rgba(255,255,255,0.82)",
    "--pst-amount": "#323130",
    "--pst-pie-track": "#edebe9",
    "--pst-card-shadow":
      "0 1px 2px rgba(0, 0, 0, 0.05), 0 10px 28px rgba(0, 0, 0, 0.06)",
    "--pst-metric-shadow": "0 1px 0 rgba(0, 0, 0, 0.03)",
    "--pst-pie-hole-ring": "0 0 0 1px rgba(0, 0, 0, 0.04)",
    "--pst-preformatted-bg": "rgba(15, 23, 42, 0.04)",
    "--pst-bar": "var(--colorBrandBackground)",
    "--pst-bar-selected": "var(--colorPaletteMarigoldBackground2)",
  },
  preview: {
    "--pst-surface-raised": "var(--colorNeutralBackground1)",
    "--pst-text-primary": "var(--colorNeutralForeground1)",
    "--pst-text-secondary": "var(--colorNeutralForeground3)",
    "--pst-text-muted": "var(--colorNeutralForeground3)",
    "--pst-stroke": "var(--colorNeutralStroke1)",
    "--pst-stroke-subtle": "var(--colorNeutralStroke2)",
    "--pst-danger-text": "var(--colorPaletteRedForeground1)",
    "--pst-header-bg": "var(--colorNeutralBackground1)",
    "--pst-header-highlight": "var(--colorNeutralBackground2)",
    "--pst-amount": "var(--colorNeutralForeground1)",
    "--pst-pie-track": "var(--colorNeutralStroke2)",
    "--pst-card-shadow": "none",
    "--pst-metric-shadow": "none",
    "--pst-pie-hole-ring": "0 0 0 1px var(--colorNeutralStroke2)",
    "--pst-preformatted-bg": "var(--colorNeutralBackground2)",
    "--pst-bar": "var(--colorCompoundBrandBackground)",
    "--pst-bar-selected": "var(--colorPaletteDarkOrangeForeground1)",
  },
});

function ThemedProviders({ children }: { children: ReactNode }) {
  const styles = useAppearanceStyles();
  const { appearance } = useAppearance();
  const theme =
    appearance === "fluent-dark"
      ? webDarkTheme
      : appearance === "fluent-light"
        ? webLightTheme
        : classicTheme;
  const className =
    appearance === "classic" ? styles.classic : styles.preview;

  return (
    <FluentProvider
      theme={theme}
      className={className}
      style={{ minHeight: "100dvh" }}
    >
      <LocaleProvider>
        <AuthProvider>{children}</AuthProvider>
      </LocaleProvider>
    </FluentProvider>
  );
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <AppearanceProvider>
      <ThemedProviders>{children}</ThemedProviders>
    </AppearanceProvider>
  );
}
