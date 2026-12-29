"use client";

import Link from "next/link";
import {
  Body1,
  Breadcrumb,
  BreadcrumbDivider,
  BreadcrumbItem,
  Button,
  Switch,
  Title1,
  createFocusOutlineStyle,
  makeStyles,
  mergeClasses,
  shorthands,
  tokens,
} from "@fluentui/react-components";

import { useLocale } from "../locale-provider";
import { translate, type MessageKey } from "../messages";

const useStyles = makeStyles({
  root: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalL,
  },
  titleRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: tokens.spacingHorizontalL,
    flexWrap: "wrap",
  },
  actions: {
    display: "flex",
    alignItems: "center",
    gap: tokens.spacingHorizontalS,
    flexWrap: "wrap",
  },
  actionLink: {
    position: "relative",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    boxSizing: "border-box",
    height: "32px",
    minWidth: "96px",
    paddingLeft: tokens.spacingHorizontalM,
    paddingRight: tokens.spacingHorizontalM,
    borderRadius: tokens.borderRadiusMedium,
    fontFamily: tokens.fontFamilyBase,
    fontSize: tokens.fontSizeBase300,
    fontWeight: tokens.fontWeightSemibold,
    lineHeight: tokens.lineHeightBase300,
    textDecorationLine: "none",
    cursor: "pointer",
    ...createFocusOutlineStyle(),
  },
  primaryActionLink: {
    backgroundColor: tokens.colorBrandBackground,
    color: tokens.colorNeutralForegroundOnBrand,
    ...shorthands.border("1px", "solid", "transparent"),
    ":hover": {
      backgroundColor: tokens.colorBrandBackgroundHover,
      color: tokens.colorNeutralForegroundOnBrand,
    },
    ":hover:active": {
      backgroundColor: tokens.colorBrandBackgroundPressed,
      color: tokens.colorNeutralForegroundOnBrand,
    },
    ":active": {
      backgroundColor: tokens.colorBrandBackgroundPressed,
      color: tokens.colorNeutralForegroundOnBrand,
    },
  },
  secondaryActionLink: {
    backgroundColor: tokens.colorNeutralBackground1,
    color: tokens.colorNeutralForeground1,
    ...shorthands.border("1px", "solid", tokens.colorNeutralStroke1),
    ":hover": {
      backgroundColor: tokens.colorNeutralBackground1Hover,
      ...shorthands.borderColor(tokens.colorNeutralStroke1Hover),
      color: tokens.colorNeutralForeground1Hover,
    },
    ":hover:active": {
      backgroundColor: tokens.colorNeutralBackground1Pressed,
      ...shorthands.borderColor(tokens.colorNeutralStroke1Pressed),
      color: tokens.colorNeutralForeground1Pressed,
    },
    ":active": {
      backgroundColor: tokens.colorNeutralBackground1Pressed,
      ...shorthands.borderColor(tokens.colorNeutralStroke1Pressed),
      color: tokens.colorNeutralForeground1Pressed,
    },
  },
  switchRow: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    flexWrap: "wrap",
  },
  switchLabel: {
    fontSize: tokens.fontSizeBase200,
    color: tokens.colorNeutralForeground2,
    whiteSpace: "nowrap",
  },
  note: {
    maxWidth: "760px",
    color: tokens.colorNeutralForeground2,
  },
  timeRangeRow: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    paddingTop: "4px",
    ...shorthands.borderTop("1px", "solid", tokens.colorNeutralStroke2),
  },
  timeRangeLabel: {
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightSemibold,
    letterSpacing: "0.08em",
    textTransform: "uppercase",
    color: tokens.colorNeutralForeground3,
  },
  timeRangePills: {
    display: "flex",
    flexWrap: "wrap",
    gap: "8px",
  },
  breadcrumbText: {
    color: tokens.colorNeutralForeground2,
    fontSize: tokens.fontSizeBase300,
    textDecorationLine: "none",
    backgroundColor: "transparent",
    ...shorthands.border("0"),
    padding: 0,
  },
  breadcrumbCurrent: {
    color: tokens.colorNeutralForeground1,
    fontSize: tokens.fontSizeBase300,
  },
});

export function DashboardPilotHeader({
  activeCurrencyLabel,
  displayCurrency,
  locale,
  onDisplayCurrencyChange,
  onTimeRangeChange,
  timeRange,
  timeRangeLabelKey,
  timeRangeOptions,
}: Readonly<{
  activeCurrencyLabel: string;
  displayCurrency: "USD" | "TWD";
  locale: ReturnType<typeof useLocale>["locale"];
  onDisplayCurrencyChange: (currency: "USD" | "TWD") => void;
  onTimeRangeChange: (range: string) => void;
  timeRange: string;
  timeRangeLabelKey: (range: string) => MessageKey;
  timeRangeOptions: readonly string[];
}>) {
  const styles = useStyles();
  const { setLocale } = useLocale();

  return (
    <div className={styles.root}>
      <Breadcrumb data-testid="dashboard-breadcrumb">
        <BreadcrumbItem>
          <Link className={styles.breadcrumbText} href="/">
            {translate(locale, "appTitle")}
          </Link>
        </BreadcrumbItem>
        <BreadcrumbDivider />
        <BreadcrumbItem>
          <span className={styles.breadcrumbCurrent}>
            {translate(locale, "navDashboard")}
          </span>
        </BreadcrumbItem>
      </Breadcrumb>

      <div className={styles.titleRow} data-testid="dashboard-title-row">
        <Title1>{translate(locale, "spendingOverviewTitle")}</Title1>
        <div className={styles.actions}>
          <Link
            className={mergeClasses(styles.actionLink, styles.primaryActionLink)}
            href="/data-entry"
          >
            {translate(locale, "addSpending")}
          </Link>
          <Link
            className={mergeClasses(
              styles.actionLink,
              styles.secondaryActionLink
            )}
            href="/batch-review"
          >
            {translate(locale, "batchImport")}
          </Link>
          <div className={styles.switchRow}>
            <Body1 className={styles.switchLabel}>
              {translate(locale, "currencyUsd")}
            </Body1>
            <Switch
              aria-label={translate(locale, "currencyLabel")}
              checked={displayCurrency === "TWD"}
              onChange={(_, data) =>
                onDisplayCurrencyChange(data.checked ? "TWD" : "USD")
              }
            />
            <Body1 className={styles.switchLabel}>
              {translate(locale, "currencyTwd")}
            </Body1>
          </div>
          <div className={styles.switchRow}>
            <Body1 className={styles.switchLabel}>
              {translate(locale, "languageEnglish")}
            </Body1>
            <Switch
              aria-label={translate(locale, "languageLabel")}
              checked={locale === "zh-Hant"}
              onChange={(_, data) =>
                setLocale(data.checked ? "zh-Hant" : "en")
              }
            />
            <Body1 className={styles.switchLabel}>
              {translate(locale, "languageTraditionalChinese")}
            </Body1>
          </div>
        </div>
      </div>

      <Body1 className={styles.note}>
        {translate(locale, "dashboardConvertedTotalsNoteTemplate", {
          currency: activeCurrencyLabel,
        })}
      </Body1>

      <div className={styles.timeRangeRow}>
        <div className={styles.timeRangeLabel}>
          {translate(locale, "timeRangeLabel")}
        </div>
        <div className={styles.timeRangePills}>
          {timeRangeOptions.map((rangeValue) => (
            <Button
              appearance={timeRange === rangeValue ? "primary" : "secondary"}
              key={rangeValue}
              onClick={() => onTimeRangeChange(rangeValue)}
              size="small"
            >
              {translate(locale, timeRangeLabelKey(rangeValue))}
            </Button>
          ))}
        </div>
      </div>
    </div>
  );
}
